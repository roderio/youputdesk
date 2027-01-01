import { describe, expect, it } from 'vitest'
import { accept, can, deny, disconnect, expire, join, kick, leave, newRoom, requestJoin, setEveryoneControls, setMode, setRole, upgradeRoom } from '../src/shared/room/members'
import { MAX_MEMBERS, type Result, type Room } from '../src/shared/room/types'

const T = 1_000_000
const host = { id: 'h', name: 'Host' }

const ok = (r: Result): Room => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
  return r.room
}

/** A public room with the host plus these members, joined in order. */
function withMembers(ids: string[]): Room {
  let r = ok(setMode(newRoom('r1', host, T), 'h', 'public'))
  ids.forEach((id, i) => (r = ok(join(r, { id, name: id.toUpperCase() }, T + i + 1))))
  return r
}

const roles = (r: Room) => Object.fromEntries(r.members.map((m) => [m.id, m.role]))

describe('joining', () => {
  it('starts in accepted mode with the creator as host', () => {
    const r = newRoom('r1', host, T)
    expect(r.mode).toBe('accepted')
    expect(r.everyoneControls).toBe(false)
    expect(r.members).toMatchObject([{ id: 'h', name: 'Host', role: 'host', connected: true }])
  })

  it('asks for approval in accepted mode, and admits on accept', () => {
    const r = newRoom('r1', host, T)
    expect(join(r, { id: 's', name: 'Sam' }, T)).toEqual({ ok: false, error: 'needs-approval' })
    const asked = requestJoin(r, { id: 's', name: 'Sam' }, T)
    expect(asked.requests).toEqual([{ id: 's', name: 'Sam', at: T }])
    const admitted = ok(accept(asked, 'h', 's', T + 5))
    expect(admitted.members.map((m) => m.id)).toEqual(['h', 's'])
    expect(admitted.requests).toEqual([])
  })

  it('keeps one request per person', () => {
    const r = requestJoin(requestJoin(newRoom('r1', host, T), { id: 's', name: 'Sam' }, T), { id: 's', name: 'Sammy' }, T + 1)
    expect(r.requests).toEqual([{ id: 's', name: 'Sammy', at: T + 1 }])
  })

  it('drops a denied request', () => {
    const r = requestJoin(newRoom('r1', host, T), { id: 's', name: 'Sam' }, T)
    expect(ok(deny(r, 'h', 's')).requests).toEqual([])
  })

  it('lets anyone straight in when the room is public', () => {
    const r = ok(setMode(newRoom('r1', host, T, 'key-1234567890abcdef'), 'h', 'public'))
    expect(ok(join(r, { id: 's', name: 'Sam' }, T)).members.map((m) => m.id)).toEqual(['h', 's'])
  })

  it('lets people with the invite key straight into an invite-only room, and makes the rest ask', () => {
    const r = ok(setMode(newRoom('r1', host, T, 'key-1234567890abcdef'), 'h', 'invite'))
    expect(ok(join(r, { id: 's', name: 'Sam' }, T, 'key-1234567890abcdef')).members.map((m) => m.id)).toEqual(['h', 's'])
    // An old Discord status link carries no key.
    expect(join(r, { id: 'x', name: 'Stranger' }, T)).toEqual({ ok: false, error: 'needs-approval' })
    expect(join(r, { id: 'x', name: 'Stranger' }, T, 'wrong-key-000000000')).toEqual({ ok: false, error: 'needs-approval' })
  })

  it('never treats an empty key as the invite key', () => {
    const r = ok(setMode(newRoom('r1', host, T, ''), 'h', 'invite'))
    expect(join(r, { id: 'x', name: 'Stranger' }, T, '')).toEqual({ ok: false, error: 'needs-approval' })
  })

  it(`refuses the member after the ${MAX_MEMBERS}th`, () => {
    const r = withMembers(Array.from({ length: MAX_MEMBERS - 1 }, (_, i) => `m${i}`))
    expect(r.members).toHaveLength(MAX_MEMBERS)
    expect(join(r, { id: 'late', name: 'Late' }, T + 100)).toEqual({ ok: false, error: 'full' })
  })

  it('refuses to accept a request into a full room', () => {
    const full = ok(setMode(withMembers(Array.from({ length: MAX_MEMBERS - 1 }, (_, i) => `m${i}`)), 'h', 'accepted'))
    const asked = requestJoin(full, { id: 'late', name: 'Late' }, T)
    expect(accept(asked, 'h', 'late', T)).toEqual({ ok: false, error: 'full' })
  })

  it('refuses someone who was kicked', () => {
    const r = ok(kick(withMembers(['s']), 'h', 's'))
    expect(join(r, { id: 's', name: 'Sam' }, T + 50)).toEqual({ ok: false, error: 'banned' })
  })

  it('reconnects the same person in place instead of adding them twice', () => {
    const r = ok(setRole(withMembers(['s']), 'h', 's', 'officer'))
    const back = ok(join(disconnect(r, 's', T + 10), { id: 's', name: 'Sam again' }, T + 20))
    expect(back.members).toHaveLength(2)
    expect(back.members[1]).toMatchObject({ id: 's', name: 'Sam again', role: 'officer', connected: true, disconnectedAt: null })
  })

  it('lets a member back in without approval, even in accepted mode', () => {
    const r = ok(setMode(withMembers(['s']), 'h', 'accepted'))
    expect(ok(join(disconnect(r, 's', T + 10), { id: 's', name: 'S' }, T + 20)).members).toHaveLength(2)
  })
})

describe('roles', () => {
  it('only the host makes officers', () => {
    const r = withMembers(['s', 'a'])
    expect(setRole(r, 's', 'a', 'officer')).toEqual({ ok: false, error: 'not-allowed' })
    expect(roles(ok(setRole(r, 'h', 'a', 'officer')))).toEqual({ h: 'host', s: 'member', a: 'officer' })
  })

  it('the host can take the officer role back', () => {
    const r = ok(setRole(withMembers(['s']), 'h', 's', 'officer'))
    expect(roles(ok(setRole(r, 'h', 's', 'member'))).s).toBe('member')
  })

  it("can't change the host's own role", () => {
    expect(setRole(withMembers(['s']), 'h', 'h', 'member')).toEqual({ ok: false, error: 'not-allowed' })
  })

  it('officers kick and accept; members cannot', () => {
    const r = ok(setRole(withMembers(['o', 'm']), 'h', 'o', 'officer'))
    expect(can(r, 'o', 'kick')).toBe(true)
    expect(can(r, 'o', 'accept')).toBe(true)
    expect(can(r, 'o', 'removeAny')).toBe(true)
    expect(can(r, 'o', 'settings')).toBe(false)
    expect(can(r, 'm', 'kick')).toBe(false)
    expect(can(r, 'm', 'accept')).toBe(false)
    expect(can(r, 'm', 'removeAny')).toBe(false)
    expect(ok(kick(r, 'o', 'm')).members.map((m) => m.id)).toEqual(['h', 'o'])
    expect(kick(r, 'm', 'o')).toEqual({ ok: false, error: 'not-allowed' })
  })

  it('only the host controls playback, until everyone can control', () => {
    const r = ok(setRole(withMembers(['o', 'm']), 'h', 'o', 'officer'))
    expect([can(r, 'h', 'control'), can(r, 'o', 'control'), can(r, 'm', 'control')]).toEqual([true, false, false])
    const open = ok(setEveryoneControls(r, 'h', true))
    expect([can(open, 'o', 'control'), can(open, 'm', 'control'), can(open, 'm', 'removeAny')]).toEqual([true, true, true])
  })

  it('only the host changes room settings', () => {
    const r = ok(setRole(withMembers(['o']), 'h', 'o', 'officer'))
    expect(setMode(r, 'o', 'public')).toEqual({ ok: false, error: 'not-allowed' })
    expect(setEveryoneControls(r, 'o', true)).toEqual({ ok: false, error: 'not-allowed' })
  })

  it('nobody kicks the host, and an officer cannot kick another officer', () => {
    const r = ok(setRole(ok(setRole(withMembers(['o', 'p']), 'h', 'o', 'officer')), 'h', 'p', 'officer'))
    expect(kick(r, 'o', 'h')).toEqual({ ok: false, error: 'not-allowed' })
    expect(kick(r, 'o', 'p')).toEqual({ ok: false, error: 'not-allowed' })
    expect(ok(kick(r, 'h', 'p')).members.map((m) => m.id)).toEqual(['h', 'o'])
  })

  it('answers no for someone who is not in the room', () => {
    expect(can(withMembers([]), 'stranger', 'control')).toBe(false)
    expect(kick(withMembers([]), 'h', 'stranger')).toEqual({ ok: false, error: 'unknown-member' })
  })
})

describe('presence', () => {
  it('keeps a dropped member for 30 seconds', () => {
    const r = disconnect(withMembers(['s']), 's', T)
    expect(r.members[1]).toMatchObject({ connected: false, disconnectedAt: T })
    expect(expire(r, T + 29_999).members).toHaveLength(2)
    expect(expire(r, T + 30_000).members.map((m) => m.id)).toEqual(['h'])
  })

  it('gives the host role back to a host who returns within 30 seconds', () => {
    const r = disconnect(withMembers(['s']), 'h', T + 100)
    const back = ok(join(expire(r, T + 10_000), host, T + 10_000))
    expect(roles(back)).toEqual({ h: 'host', s: 'member' })
  })

  it('hands host to the longest-present officer when the host leaves', () => {
    const r = ok(setRole(ok(setRole(withMembers(['a', 'b', 'c']), 'h', 'c', 'officer')), 'h', 'b', 'officer'))
    expect(roles(leave(r, 'h', T + 100))).toEqual({ a: 'member', b: 'host', c: 'officer' })
  })

  it('hands host to the longest-present member when there are no officers', () => {
    expect(roles(leave(withMembers(['a', 'b']), 'h', T + 100))).toEqual({ a: 'host', b: 'member' })
  })

  it('skips members who are reconnecting when handing host on', () => {
    const r = disconnect(withMembers(['a', 'b']), 'a', T + 50)
    expect(roles(leave(r, 'h', T + 100))).toMatchObject({ b: 'host' })
  })

  it('hands host on when a dropped host does not come back in time', () => {
    const r = disconnect(withMembers(['a']), 'h', T)
    expect(roles(expire(r, T + 30_000))).toEqual({ a: 'host' })
  })

  it('leaves an empty room when the last member goes', () => {
    expect(leave(newRoom('r1', host, T), 'h', T).members).toEqual([])
  })
})

describe('skip and upgrading', () => {
  it('officers can skip, members only with everyone controls', () => {
    const room = ok(setRole(withMembers(['o', 'm']), 'h', 'o', 'officer'))
    expect(can(room, 'o', 'skip')).toBe(true)
    expect(can(room, 'm', 'skip')).toBe(false)
    expect(can({ ...room, everyoneControls: true }, 'm', 'skip')).toBe(true)
  })
  it('upgradeRoom fills the new fields of an old room', () => {
    const old = JSON.parse(JSON.stringify(withMembers(['m'])))
    delete old.repeat; delete old.played; delete old.recent; delete old.voting; delete old.votes
    for (const m of old.members) delete m.solo
    const up = upgradeRoom(old)
    expect([up.repeat, up.played, up.recent, up.voting, up.votes]).toEqual(['off', [], [], true, { skip: [], continue: {} }])
    expect(up.members.every((m) => m.solo === false)).toBe(true)
  })
})
