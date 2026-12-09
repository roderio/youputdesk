import { describe, expect, it } from 'vitest'
import type { PlayerState } from '../src/shared/ipc'
import { disconnect, join, newRoom, setEveryoneControls, setMode, setRole, setVoting } from '../src/shared/room/members'
import { add, playNow, setSolo } from '../src/shared/room/playback'
import { viewFor, type RoomView } from '../src/shared/room/protocol'
import type { Result, Room } from '../src/shared/room/types'
import { canAddCurrent, continueVote, fillerId, memberActions, rowActions, skipVote } from '../src/shared/room/ui'

const ok = (r: Result): Room => {
  if (!r.ok) throw new Error(r.error)
  return r.room
}
const song = (n: number) => ({ videoId: `vid${n}`.padEnd(11, 'x'), title: `Song ${n}`, artist: 'Band', duration: 200 })

/** Host h, officer o, member m; songs: playing u1, queued u2 (by m), u3 (by o), u4 (by h). */
function room(everyoneControls = false): Room {
  let r = ok(setMode(newRoom('r', { id: 'h', name: 'H' }, 0), 'h', 'public'))
  r = ok(join(ok(join(r, { id: 'o', name: 'O' }, 1)), { id: 'm', name: 'M' }, 2))
  r = ok(setRole(r, 'h', 'o', 'officer'))
  r = ok(add(r, 'h', song(1), 'u1', 0))
  r = ok(add(ok(add(ok(add(r, 'm', song(2), 'u2', 0)), 'o', song(3), 'u3', 0)), 'h', song(4), 'u4', 0))
  return ok(setEveryoneControls(r, 'h', everyoneControls))
}
const v = (r: Room, you: string): RoomView => viewFor(r, you)
const q = (r: Room, uid: string) => r.queue.find((x) => x.uid === uid)!

describe('rowActions', () => {
  it('lets a member remove only what they added, and not reorder', () => {
    const r = room()
    expect(rowActions(v(r, 'm'), 'm', q(r, 'u2'))).toEqual(['remove'])
    expect(rowActions(v(r, 'm'), 'm', q(r, 'u3'))).toEqual([])
  })
  it('lets an officer remove anything, but not reorder', () => {
    const r = room()
    expect(rowActions(v(r, 'o'), 'o', q(r, 'u2'))).toEqual(['remove'])
  })
  it('lets the host remove and reorder, without moving past either end', () => {
    const r = room()
    expect(rowActions(v(r, 'h'), 'h', q(r, 'u2'))).toEqual(['remove', 'moveDown'])
    expect(rowActions(v(r, 'h'), 'h', q(r, 'u3'))).toEqual(['remove', 'moveUp', 'moveDown'])
    expect(rowActions(v(r, 'h'), 'h', q(r, 'u4'))).toEqual(['remove', 'moveUp'])
  })
  it('lets everyone remove and reorder when everyone controls', () => {
    const r = room(true)
    expect(rowActions(v(r, 'm'), 'm', q(r, 'u3'))).toEqual(['remove', 'moveUp', 'moveDown'])
  })
})

describe('memberActions', () => {
  it('gives the host role changes and kick for everyone else, but nothing on their own row', () => {
    const r = room()
    expect(memberActions(v(r, 'h'), 'h', 'm')).toEqual(['makeOfficer', 'kick'])
    expect(memberActions(v(r, 'h'), 'h', 'o')).toEqual(['removeOfficer', 'kick'])
    expect(memberActions(v(r, 'h'), 'h', 'h')).toEqual([])
  })
  it('lets an officer kick plain members only', () => {
    const r = room()
    expect(memberActions(v(r, 'o'), 'o', 'm')).toEqual(['kick'])
    expect(memberActions(v(r, 'o'), 'o', 'h')).toEqual([])
    expect(memberActions(v(r, 'o'), 'o', 'o')).toEqual([])
  })
  it('gives plain members nothing, even when everyone controls', () => {
    expect(memberActions(v(room(true), 'm'), 'm', 'o')).toEqual([])
  })
})

describe('canAddCurrent', () => {
  const player = (p: Partial<PlayerState>): PlayerState => ({
    videoId: 'dQw4w9WgXcQ', title: 'A song', artist: 'Someone', album: '', artwork: '', duration: 212, position: 3, playing: true,
    volume: 50, liked: 'none', shuffle: false, repeat: 'none', ad: false, ...p,
  })
  it('adds a normal song', () => expect(canAddCurrent(player({}))).toEqual({ ok: true }))
  it('needs something playing', () => expect(canAddCurrent(null)).toMatchObject({ ok: false }))
  it('waits out an ad', () => expect(canAddCurrent(player({ ad: true }))).toMatchObject({ ok: false }))
  it('refuses live streams and anything without a length', () => {
    expect(canAddCurrent(player({ duration: 0 }))).toEqual({ ok: false, reason: "Live streams can't be added to a room" })
  })
  it('refuses something that is not a YouTube video', () => expect(canAddCurrent(player({ videoId: 'abc' }))).toMatchObject({ ok: false }))
})

describe('skipVote', () => {
  /** Host h, officer o, members m1..m3, song playing. */
  function voting(): Room {
    let r = ok(setMode(newRoom('r', { id: 'h', name: 'H' }, 0), 'h', 'public'))
    for (const id of ['o', 'm1', 'm2', 'm3']) r = ok(join(r, { id, name: id }, 1))
    r = ok(setRole(r, 'h', 'o', 'officer'))
    return ok(playNow(r, 'h', song(1), 'u1', 0))
  }

  it('is null for the host and officers', () => {
    const r = voting()
    expect(skipVote(v(r, 'h'), 'h')).toBeNull()
    expect(skipVote(v(r, 'o'), 'o')).toBeNull()
  })

  it('counts and needs at least 2', () => {
    const r = voting()
    expect(skipVote(v(r, 'm1'), 'm1')).toEqual({ count: 0, needed: 2, voted: false })
    const voted = { ...r, votes: { ...r.votes, skip: ['m1', 'gone'] } }
    // 'gone' isn't a voter, so it doesn't count.
    expect(skipVote(v(voted, 'm1'), 'm1')).toEqual({ count: 1, needed: 2, voted: true })
    expect(skipVote(v(voted, 'm2'), 'm2')).toEqual({ count: 1, needed: 2, voted: false })
  })

  it('is null when voting is off, or you are on your own', () => {
    const r = voting()
    expect(skipVote(v(ok(setVoting(r, 'h', false)), 'm1'), 'm1')).toBeNull()
    expect(skipVote(v(ok(setSolo(r, 'm1', true, 0)), 'm1'), 'm1')).toBeNull()
  })

  it('is null when everyone controls, and with nothing playing', () => {
    const r = voting()
    expect(skipVote(v(ok(setEveryoneControls(r, 'h', true)), 'm1'), 'm1')).toBeNull()
    expect(skipVote(v({ ...r, playback: { ...r.playback, item: null } }, 'm1'), 'm1')).toBeNull()
  })
})

describe('a vote nobody can win', () => {
  /** Host h and one member m, song playing. */
  function pair(): Room {
    let r = ok(setMode(newRoom('r', { id: 'h', name: 'H' }, 0), 'h', 'public'))
    r = ok(join(r, { id: 'm', name: 'M' }, 1))
    return ok(playNow(r, 'h', song(1), 'u1', 0))
  }

  it('shows a lone member no skip button', () => {
    expect(skipVote(v(pair(), 'm'), 'm')).toBeNull()
  })

  it('shows a lone voter no go-on button', () => {
    const r = ok(setMode(newRoom('r', { id: 'h', name: 'H' }, 0), 'h', 'public'))
    const two = ok(join(ok(join(r, { id: 'a', name: 'A' }, 1)), { id: 'b', name: 'B' }, 2))
    const stuck = { ...two, members: two.members.map((m) => (m.id === 'b' ? { ...m, connected: false, disconnectedAt: 5 } : m)) }
    expect(continueVote(v(stuck, 'a'), 'a', 'b')).toBeNull()
  })
})

describe('fillerId', () => {
  /** Host h, then a (joined at 1) and b (joined at 2). */
  function three(): Room {
    let r = ok(setMode(newRoom('r', { id: 'h', name: 'H' }, 0), 'h', 'public'))
    r = ok(join(r, { id: 'a', name: 'A' }, 1))
    return ok(join(r, { id: 'b', name: 'B' }, 2))
  }

  it('is the host while they follow the room', () => {
    expect(fillerId(v(three(), 'a'))).toBe('h')
  })

  it('fillerId skips a solo host', () => {
    const r = ok(setSolo(three(), 'h', true, 0))
    expect(fillerId(v(r, 'b'))).toBe('a')
    // The longest-present member who's in sync and connected.
    expect(fillerId(v(ok(setSolo(r, 'a', true, 0)), 'b'))).toBe('b')
    expect(fillerId(v(disconnect(r, 'a', 5), 'b'))).toBe('b')
    // A host who dropped doesn't keep the room going either.
    expect(fillerId(v(disconnect(three(), 'h', 5), 'b'))).toBe('a')
  })

  it('fillerId is null when everyone is solo', () => {
    let r = three()
    for (const id of ['h', 'a', 'b']) r = ok(setSolo(r, id, true, 0))
    expect(fillerId(v(r, 'a'))).toBeNull()
  })
})
