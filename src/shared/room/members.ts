/** Who's in a room and what each person may do. Pure functions: each returns a new room and never changes the old one. */
import { fail, GRACE_MS, MAX_MEMBERS, okResult, type JoinMode, type Member, type Result, type Room } from './types'

export type Permission = 'control' | 'removeAny' | 'kick' | 'accept' | 'settings' | 'continueWithout' | 'skip'

interface Who {
  id: string
  name: string
}

const member = (who: Who, role: Member['role'], now: number): Member => ({
  id: who.id,
  name: who.name,
  role,
  joinedAt: now,
  connected: true,
  disconnectedAt: null,
  ad: null,
  loaded: false,
  cantPlay: false,
  continuedWithout: false,
  solo: false,
})

export const findMember = (room: Pick<Room, 'members'>, id: string): Member | undefined => room.members.find((m) => m.id === id)

export function newRoom(id: string, host: Who, now: number, inviteKey = ''): Room {
  return {
    id,
    mode: 'accepted',
    inviteKey,
    everyoneControls: false,
    members: [member(host, 'host', now)],
    requests: [],
    banned: [],
    queue: [],
    playback: { item: null, seq: 0, playing: false, position: 0, at: now, loadHoldUntil: null, held: false },
    repeat: 'off',
    played: [],
    recent: [],
    voting: true,
    votes: { skip: [], continue: {} },
  }
}

/** Fills in what a room saved before these fields existed lacks, so old rooms keep working. */
export function upgradeRoom(room: Room): Room {
  return {
    ...room,
    repeat: room.repeat ?? 'off',
    played: room.played ?? [],
    recent: room.recent ?? [],
    voting: room.voting ?? true,
    votes: room.votes ?? { skip: [], continue: {} },
    members: room.members.map((m) => (m.solo === undefined ? { ...m, solo: false } : m)),
  }
}

/** Works on a room or on a member's view of it. */
export function can(room: Pick<Room, 'members' | 'everyoneControls'>, id: string, action: Permission): boolean {
  const m = findMember(room, id)
  if (!m) return false
  if (m.role === 'host') return true
  switch (action) {
    case 'control':
      return room.everyoneControls
    case 'removeAny':
    case 'skip':
      return m.role === 'officer' || room.everyoneControls
    case 'kick':
    case 'accept':
    case 'continueWithout':
      return m.role === 'officer'
    case 'settings':
      return false
  }
}

const patch = (room: Room, id: string, change: Partial<Member>): Room => ({
  ...room,
  members: room.members.map((m) => (m.id === id ? { ...m, ...change } : m)),
})

/**
 * Comes in, or comes back. A returning member keeps their place and role. In an invite-only room only a link with the
 * invite key gets straight in: an old Discord status link (made before the switch) asks instead.
 */
export function join(room: Room, who: Who, now: number, key?: string): Result {
  if (room.banned.includes(who.id)) return fail('banned')
  if (findMember(room, who.id)) return okResult(patch(room, who.id, { name: who.name, connected: true, disconnectedAt: null }))
  if (room.members.length >= MAX_MEMBERS) return fail('full')
  if (room.mode === 'accepted') return fail('needs-approval')
  if (room.mode === 'invite' && !(key && key === room.inviteKey)) return fail('needs-approval')
  return okResult({ ...room, members: [...room.members, member(who, 'member', now)] })
}

/** Ask to be let in (accepted mode). One request per person; asking again refreshes it. */
export function requestJoin(room: Room, who: Who, now: number): Room {
  return { ...room, requests: [...room.requests.filter((r) => r.id !== who.id), { id: who.id, name: who.name, at: now }] }
}

export function accept(room: Room, by: string, requestId: string, now: number): Result {
  if (!can(room, by, 'accept')) return fail('not-allowed')
  const req = room.requests.find((r) => r.id === requestId)
  if (!req) return fail('unknown-member')
  if (room.members.length >= MAX_MEMBERS) return fail('full')
  return okResult({
    ...room,
    requests: room.requests.filter((r) => r.id !== requestId),
    members: [...room.members, member(req, 'member', now)],
  })
}

export function deny(room: Room, by: string, requestId: string): Result {
  if (!can(room, by, 'accept')) return fail('not-allowed')
  if (!room.requests.some((r) => r.id === requestId)) return fail('unknown-member')
  return okResult({ ...room, requests: room.requests.filter((r) => r.id !== requestId) })
}

/** Removes a member for good: they can't rejoin. Only the host can kick an officer, and nobody kicks the host. */
export function kick(room: Room, by: string, target: string): Result {
  if (!can(room, by, 'kick')) return fail('not-allowed')
  const t = findMember(room, target)
  if (!t) return fail('unknown-member')
  const kicker = findMember(room, by)!
  if (t.role === 'host' || t.id === by || (t.role === 'officer' && kicker.role !== 'host')) return fail('not-allowed')
  return okResult({
    ...room,
    members: room.members.filter((m) => m.id !== target),
    requests: room.requests.filter((r) => r.id !== target),
    banned: [...room.banned, target],
  })
}

export function setRole(room: Room, by: string, target: string, role: 'officer' | 'member'): Result {
  if (!can(room, by, 'settings')) return fail('not-allowed')
  const t = findMember(room, target)
  if (!t) return fail('unknown-member')
  if (t.role === 'host') return fail('not-allowed')
  return okResult(patch(room, target, { role }))
}

export function setMode(room: Room, by: string, mode: JoinMode): Result {
  if (!can(room, by, 'settings')) return fail('not-allowed')
  return okResult({ ...room, mode })
}

export function setEveryoneControls(room: Room, by: string, on: boolean): Result {
  if (!can(room, by, 'settings')) return fail('not-allowed')
  return okResult({ ...room, everyoneControls: on })
}

/** Let members vote to skip or to go on without someone. Turning it off drops the votes already cast. */
export function setVoting(room: Room, by: string, on: boolean): Result {
  if (!can(room, by, 'settings')) return fail('not-allowed')
  return okResult({ ...room, voting: on, votes: on ? room.votes : { skip: [], continue: {} } })
}

/** Without a host, the longest-present connected officer takes over, otherwise the longest-present connected member. */
function ensureHost(room: Room): Room {
  if (room.members.length === 0 || room.members.some((m) => m.role === 'host')) return room
  const next =
    room.members.find((m) => m.connected && m.role === 'officer') ??
    room.members.find((m) => m.connected) ??
    room.members[0]
  return patch(room, next.id, { role: 'host' })
}

export function leave(room: Room, id: string, _now: number): Room {
  return ensureHost({ ...room, members: room.members.filter((m) => m.id !== id) })
}

/** The connection dropped. They stay, shown as reconnecting, for GRACE_MS. */
export function disconnect(room: Room, id: string, now: number): Room {
  return findMember(room, id) ? patch(room, id, { connected: false, disconnectedAt: now }) : room
}

/** Removes members who didn't come back in time. */
export function expire(room: Room, now: number): Room {
  const gone = (m: Member) => m.disconnectedAt !== null && now - m.disconnectedAt >= GRACE_MS
  if (!room.members.some(gone)) return room
  return ensureHost({ ...room, members: room.members.filter((m) => !gone(m)) })
}
