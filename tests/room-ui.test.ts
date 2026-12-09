import { describe, expect, it } from 'vitest'
import type { PlayerState } from '../src/shared/ipc'
import { join, newRoom, setEveryoneControls, setMode, setRole } from '../src/shared/room/members'
import { add } from '../src/shared/room/playback'
import { viewFor, type RoomView } from '../src/shared/room/protocol'
import type { Result, Room } from '../src/shared/room/types'
import { canAddCurrent, memberActions, rowActions } from '../src/shared/room/ui'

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
