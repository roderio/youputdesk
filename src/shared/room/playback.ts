/**
 * The room's music: the queue, what's playing and where, and the two kinds of waiting. A new song waits (up to
 * LOAD_HOLD_MS) for everyone to load it, and the whole room waits while anyone is in an ad. Pure functions.
 */
import { can, findMember } from './members'
import {
  fail, LOAD_HOLD_MS, MAX_ADD, MAX_PLAYED, MAX_QUEUE, MAX_RECENT, okResult,
  type AddResult, type AdInfo, type Member, type NewItem, type Playback, type QueueItem, type Result, type Room,
} from './types'
import type { Permission } from './members'
import { recount } from './votes'

/** Where the song is at relay time `now`, in seconds. Stands still while paused or held. */
export function positionAt(pb: Playback, now: number): number {
  const moving = pb.playing && !pb.held && pb.item !== null
  const pos = pb.position + (moving ? Math.max(0, now - pb.at) / 1000 : 0)
  return pb.item ? Math.min(pos, pb.item.duration) : pos
}

/** Members who count right now: connected, not let go for this song, and following the room rather than on their own. */
export const counted = (m: Member) => m.connected && !m.continuedWithout && !m.solo

/** Members the room is waiting on because of an ad. */
export const waitingOn = (room: Room, _now: number): Member[] => room.members.filter((m) => counted(m) && m.ad !== null)

const stillLoading = (room: Room): Member[] => room.members.filter((m) => counted(m) && !m.loaded && !m.cantPlay)

export function isHeld(room: Room, now: number): boolean {
  if (room.playback.item === null) return false
  if (waitingOn(room, now).length > 0) return true
  const lh = room.playback.loadHoldUntil
  return lh !== null && now < lh && stillLoading(room).length > 0
}

/** Brings `playback.held` and the load hold in line with the members, freezing or restarting the clock as it flips. */
function settle(room: Room, now: number): Room {
  let pb = room.playback
  if (pb.loadHoldUntil !== null && (now >= pb.loadHoldUntil || stillLoading(room).length === 0)) pb = { ...pb, loadHoldUntil: null }
  const held = isHeld({ ...room, playback: pb }, now)
  if (held !== pb.held) pb = held ? { ...pb, position: positionAt(pb, now), at: now, held: true } : { ...pb, at: now, held: false }
  return pb === room.playback ? room : { ...room, playback: pb }
}

/**
 * Starts `item` (or silence) as a new song: everyone loads it afresh and the room waits for them. The song it takes over
 * from goes onto `recent`, unless it's the same one starting again.
 */
function newSong(room: Room, item: QueueItem | null, now: number): Room {
  const playback: Playback = {
    item,
    seq: room.playback.seq + 1,
    playing: item !== null,
    position: 0,
    at: now,
    loadHoldUntil: item ? now + LOAD_HOLD_MS : null,
    held: item !== null,
  }
  const members = room.members.map((m) => ({ ...m, loaded: false, cantPlay: false, continuedWithout: false }))
  // Skip votes were about the song that just ended; votes to go on without someone last as long as their ad.
  const votes = room.votes.skip.length ? { ...room.votes, skip: [] } : room.votes
  const done = room.playback.item
  const recent = done && done.uid !== item?.uid ? [...room.recent, done].slice(-MAX_RECENT) : room.recent
  return settle({ ...room, members, playback, votes, recent }, now)
}

/**
 * Moves on to the next song. The one that just played goes onto `played` (oldest dropped past MAX_PLAYED). With Repeat
 * queue and nothing left waiting, `played` becomes the queue again; its uids are free to reuse as nothing queued has them.
 */
export const nextSong = (room: Room, now: number): Room => {
  let { queue, played } = room
  const done = room.playback.item
  if (done) {
    played = played.length >= MAX_PLAYED ? played.slice(played.length - MAX_PLAYED + 1) : played.slice()
    played.push(done)
  }
  if (queue.length === 0 && room.repeat === 'queue' && played.length > 0) {
    queue = played
    played = []
  }
  const [next, ...rest] = queue
  return newSong({ ...room, queue: rest, played }, next ?? null, now)
}

const validItem = (item: NewItem): boolean => Number.isFinite(item.duration) && item.duration > 0

/** Checks shared by every playback command: a member with the permission, aimed at the song that's playing. */
function controlled(room: Room, by: string, seq: number, run: () => Room, permission: Permission = 'control'): Result {
  if (!findMember(room, by)) return fail('unknown-member')
  if (!can(room, by, permission)) return fail('not-allowed')
  if (seq !== room.playback.seq) return fail('stale')
  return okResult(run())
}

/** Checks for reports about the current song, which any member may send. */
function reported(room: Room, by: string, seq: number, run: () => Room): Result {
  if (!findMember(room, by)) return fail('unknown-member')
  if (seq !== room.playback.seq) return fail('stale')
  return okResult(run())
}

const patchMember = (room: Room, id: string, change: Partial<Member>): Room => ({
  ...room,
  members: room.members.map((m) => (m.id === id ? { ...m, ...change } : m)),
})

export function add(room: Room, by: string, item: NewItem, uid: string, now: number): Result {
  if (!findMember(room, by)) return fail('unknown-member')
  if (!validItem(item)) return fail('bad-input')
  if (room.queue.length >= MAX_QUEUE) return fail('queue-full')
  const queued: QueueItem = { ...item, uid, addedBy: by }
  if (room.playback.item === null) return okResult(newSong(room, queued, now))
  return okResult({ ...room, queue: [...room.queue, queued] })
}

/**
 * Adds a batch in one pass. Songs already waiting (or repeated in the batch) are skipped unless `allowDuplicates`; the
 * playing song may be added again. Stops at MAX_QUEUE waiting and says so. A silent room starts the first one added.
 */
export function addMany(room: Room, by: string, items: NewItem[], uids: string[], now: number, allowDuplicates = false): AddResult {
  if (!findMember(room, by)) return { ok: false, error: 'unknown-member' }
  if (items.length < 1 || items.length > MAX_ADD || uids.length !== items.length) return { ok: false, error: 'bad-input' }
  const seen = new Set(room.queue.map((q) => q.videoId))
  const added: QueueItem[] = []
  let skipped = 0
  let full = false
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (!validItem(item) || (!allowDuplicates && seen.has(item.videoId))) {
      skipped++
      continue
    }
    if (room.queue.length + added.length >= MAX_QUEUE) {
      full = true
      break
    }
    seen.add(item.videoId)
    added.push({ ...item, uid: uids[i], addedBy: by })
  }
  if (added.length === 0) return { ok: true, room, added: 0, skipped, full }
  const silent = room.playback.item === null
  const next = silent ? added[0] : null
  const queue = silent ? room.queue.concat(added.slice(1)) : room.queue.concat(added)
  const grown = { ...room, queue }
  return { ok: true, room: next ? newSong(grown, next, now) : grown, added: added.length, skipped, full }
}

export function remove(room: Room, by: string, uid: string): Result {
  const item = room.queue.find((q) => q.uid === uid)
  if (!findMember(room, by)) return fail('unknown-member')
  if (!item) return fail('bad-input')
  if (item.addedBy !== by && !can(room, by, 'removeAny')) return fail('not-allowed')
  return okResult({ ...room, queue: room.queue.filter((q) => q.uid !== uid) })
}

export function move(room: Room, by: string, uid: string, toIndex: number): Result {
  if (!can(room, by, 'control')) return fail('not-allowed')
  const item = room.queue.find((q) => q.uid === uid)
  if (!item) return fail('bad-input')
  const rest = room.queue.filter((q) => q.uid !== uid)
  const at = Math.max(0, Math.min(rest.length, Math.floor(toIndex)))
  return okResult({ ...room, queue: [...rest.slice(0, at), item, ...rest.slice(at)] })
}

/** Mixes the waiting songs (Fisher-Yates on a copy). `rand` is injected so tests are repeatable. */
export function shuffle(room: Room, by: string, rand: () => number): Result {
  if (!findMember(room, by)) return fail('unknown-member')
  if (!can(room, by, 'control')) return fail('not-allowed')
  const queue = room.queue.slice()
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    const t = queue[i]
    queue[i] = queue[j]
    queue[j] = t
  }
  return okResult({ ...room, queue })
}

export function setRepeat(room: Room, by: string, mode: Room['repeat']): Result {
  if (!findMember(room, by)) return fail('unknown-member')
  if (!can(room, by, 'control')) return fail('not-allowed')
  if (mode !== 'off' && mode !== 'queue' && mode !== 'one') return fail('bad-input')
  return okResult({ ...room, repeat: mode })
}

export const play = (room: Room, by: string, seq: number, now: number): Result =>
  controlled(room, by, seq, () => ({ ...room, playback: { ...room.playback, playing: true, at: now } }))

export const pause = (room: Room, by: string, seq: number, now: number): Result =>
  controlled(room, by, seq, () => ({ ...room, playback: { ...room.playback, playing: false, position: positionAt(room.playback, now), at: now } }))

export const seek = (room: Room, by: string, seq: number, position: number, now: number): Result =>
  controlled(room, by, seq, () => {
    const max = room.playback.item?.duration ?? 0
    return { ...room, playback: { ...room.playback, position: Math.max(0, Math.min(max, position)), at: now } }
  })

export const skip = (room: Room, by: string, seq: number, now: number): Result =>
  controlled(room, by, seq, () => nextSong(room, now), 'skip')

/** Someone with control started a song from the page: it plays for everyone now; the queue stays as it was. */
export function playNow(room: Room, by: string, item: NewItem, uid: string, now: number): Result {
  if (!validItem(item)) return fail('bad-input')
  return controlled(room, by, room.playback.seq, () => newSong(room, { ...item, uid, addedBy: by }, now))
}

/** The song finished for someone. The first report moves the room on; later ones carry an old seq and are stale. */
/** An end report counts this close to the room's own end of the song, s: clocks and loading differ a little. */
export const ENDED_SLACK_S = 5

/** Any member may report the end, but only near where the room says the song ends, so it can't stand in for Skip. */
export function ended(room: Room, by: string, seq: number, now: number): Result {
  const item = room.playback.item
  if (item && positionAt(room.playback, now) < item.duration - ENDED_SLACK_S) return fail('stale')
  return reported(room, by, seq, () => (room.repeat === 'one' && item ? newSong(room, item, now) : nextSong(room, now)))
}

export const loaded = (room: Room, by: string, seq: number, now: number): Result =>
  reported(room, by, seq, () => settle(patchMember(room, by, { loaded: true }), now))

export const cantPlay = (room: Room, by: string, seq: number, now: number): Result =>
  reported(room, by, seq, () => settle(patchMember(room, by, { cantPlay: true }), now))

export function adStart(room: Room, by: string, info: Omit<AdInfo, 'reportedAt'>, now: number): Result {
  if (!findMember(room, by)) return fail('unknown-member')
  return okResult(settle(patchMember(room, by, { ad: { ...info, reportedAt: now } }), now))
}

export function adEnd(room: Room, by: string, now: number): Result {
  if (!findMember(room, by)) return fail('unknown-member')
  return okResult(settle(patchMember(room, by, { ad: null }), now))
}

/**
 * Stop waiting for `target` for the rest of this song. The host and officers may; so may anyone when the person being
 * waited on is the host, or when no host or officer is connected and free of ads to press it.
 */
export function continueWithout(room: Room, by: string, target: string, now: number): Result {
  if (!findMember(room, by) || !findMember(room, target)) return fail('unknown-member')
  if (!mayContinueWithout(room, by, target)) return fail('not-allowed')
  return okResult(letGo(room, target, now))
}

/** What Continue without does, shared with the vote that does the same. */
export const letGo = (room: Room, target: string, now: number): Room =>
  settle(patchMember(room, target, { continuedWithout: true }), now)

/** The rule behind continueWithout, for showing the button only to those it will work for. */
export function mayContinueWithout(room: Pick<Room, 'members' | 'everyoneControls'>, by: string, target: string): boolean {
  const t = findMember(room, target)
  if (!t || !findMember(room, by)) return false
  const someoneInCharge = room.members.some((m) => m.connected && (m.role === 'host' || m.role === 'officer') && m.ad === null)
  return can(room, by, 'continueWithout') || t.role === 'host' || !someoneInCharge
}

/**
 * Listening on your own: the room stops waiting for your ads and loading, and you stop counting in votes. Anyone may,
 * for themselves only.
 */
export function setSolo(room: Room, by: string, on: boolean, now: number): Result {
  if (!findMember(room, by)) return fail('unknown-member')
  return okResult(settle(patchMember(room, by, { solo: on }), now))
}

/**
 * Timers: ends the load hold when it runs out, and catches holds that ended because someone dropped. Also acts on votes
 * that now pass because voters left, dropped or went on their own.
 */
export const tick = (room: Room, now: number): Room => settle(recount(room, now), now)
