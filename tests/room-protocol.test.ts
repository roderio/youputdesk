import { describe, expect, it } from 'vitest'
import { join, newRoom, requestJoin, setMode, setRole, kick } from '../src/shared/room/members'
import { parseClientMessage, serverMessage, viewFor, PROTOCOL_VERSION, MAX_MESSAGE_BYTES, isFinalRefusal } from '../src/shared/room/protocol'
import type { Result, Room } from '../src/shared/room/types'

const item = { videoId: 'dQw4w9WgXcQ', title: 'A song', artist: 'Someone', duration: 212 }
const j = (o: unknown) => JSON.stringify(o)

describe('parseClientMessage', () => {
  it('accepts every message the app sends', () => {
    const valid = [
      { t: 'hello', v: 1, clientId: 'c-1', name: 'Sam', create: true },
      { t: 'hello', v: 1, clientId: 'c-1', name: 'Sam' },
      { t: 'hello', v: 1, clientId: 'c-1', name: 'Sam', key: 'k3y-0123456789abcdef' },
      { t: 'leave' }, { t: 'adEnd' }, { t: 'ping' },
      { t: 'accept', id: 'x' }, { t: 'deny', id: 'x' }, { t: 'kick', id: 'x' }, { t: 'continueWithout', id: 'x' },
      { t: 'setRole', id: 'x', role: 'officer' }, { t: 'setRole', id: 'x', role: 'member' },
      { t: 'setMode', mode: 'invite' }, { t: 'setMode', mode: 'accepted' }, { t: 'setMode', mode: 'public' },
      { t: 'setEveryoneControls', on: true },
      { t: 'add', item }, { t: 'playNow', item }, { t: 'remove', uid: 'u1' }, { t: 'move', uid: 'u1', to: 2 },
      { t: 'play', seq: 3 }, { t: 'pause', seq: 3 }, { t: 'skip', seq: 3 }, { t: 'ended', seq: 3 },
      { t: 'loaded', seq: 3 }, { t: 'cantPlay', seq: 3 }, { t: 'seek', seq: 3, position: 61.5 },
      { t: 'adStart', timeLeft: 15, skippable: false, skippableIn: 5 }, { t: 'adStart', timeLeft: 15, skippable: true, skippableIn: null },
    ]
    for (const m of valid) expect(parseClientMessage(j(m)), m.t).toEqual(m)
  })

  it('accepts the queue, repeat, vote and solo messages', () => {
    const valid = [
      { t: 'addMany', items: [item] }, { t: 'addMany', items: [item, item], allowDuplicates: true },
      { t: 'shuffle' }, { t: 'setRepeat', mode: 'off' }, { t: 'setRepeat', mode: 'queue' }, { t: 'setRepeat', mode: 'one' },
      { t: 'voteSkip', seq: 3, on: true }, { t: 'voteContinue', id: 'x', on: false },
      { t: 'setVoting', on: true }, { t: 'setSolo', on: false },
    ]
    for (const m of valid) expect(parseClientMessage(j(m)), m.t).toEqual(m)
  })

  it('rejects bad queue, repeat and vote messages', () => {
    const bad = [
      { t: 'addMany', items: [] }, { t: 'addMany', items: Array(51).fill(item) }, { t: 'addMany', items: [item, { ...item, videoId: 'x' }] },
      { t: 'addMany', items: [item], allowDuplicates: 'yes' }, { t: 'addMany' },
      { t: 'setRepeat', mode: 'all' }, { t: 'voteSkip', seq: 3 }, { t: 'voteSkip', seq: -1, on: true },
      { t: 'voteContinue', id: '', on: true }, { t: 'setVoting', on: 1 }, { t: 'setSolo' },
    ]
    for (const m of bad) expect(parseClientMessage(j(m)), j(m)).toBeNull()
  })

  it('takes 50 items with the longest titles and artists', () => {
    const big = { ...item, title: 'T'.repeat(200), artist: 'A'.repeat(200) }
    const raw = j({ t: 'addMany', items: Array(50).fill(big) })
    expect(raw.length).toBeLessThanOrEqual(MAX_MESSAGE_BYTES)
    expect(parseClientMessage(raw)).not.toBeNull()
  })

  it('trims names and drops fields it does not know', () => {
    expect(parseClientMessage(j({ t: 'hello', v: 1, clientId: 'c', name: '  Sam  ', admin: true }))).toEqual({ t: 'hello', v: 1, clientId: 'c', name: 'Sam' })
  })

  // A broken or outdated app must not be able to hurt a room.
  it('rejects anything malformed', () => {
    const bad = [
      'not json', '[]', 'null', j({}), j({ t: 'nope' }),
      j({ t: 'hello', v: 1, clientId: 'c', name: '' }),
      j({ t: 'hello', v: 1, clientId: 'c', name: 'x'.repeat(33) }),
      j({ t: 'hello', v: '1', clientId: 'c', name: 'Sam' }),
      j({ t: 'hello', v: 1, clientId: 'c'.repeat(65), name: 'Sam' }),
      j({ t: 'hello', v: 1, clientId: 'c', name: 'Sam', key: 'bad key!' }),
      j({ t: 'hello', v: 1, clientId: 'c', name: 'Sam', key: 7 }),
      j({ t: 'add', item: { ...item, videoId: 'short' } }),
      j({ t: 'add', item: { ...item, videoId: '<script>abc' } }),
      j({ t: 'add', item: { ...item, title: 'x'.repeat(201) } }),
      j({ t: 'add', item: { ...item, duration: -1 } }),
      j({ t: 'add', item: { ...item, duration: 50_000 } }),
      j({ t: 'seek', seq: 1, position: -3 }),
      j({ t: 'seek', seq: 1.5, position: 3 }),
      j({ t: 'skip' }),
      j({ t: 'setRole', id: 'x', role: 'host' }),
      j({ t: 'setMode', mode: 'secret' }),
      j({ t: 'setEveryoneControls', on: 'yes' }),
      j({ t: 'move', uid: 'u', to: -1 }),
      j({ t: 'adStart', timeLeft: 15, skippable: 'no', skippableIn: null }),
      j({ t: 'leave', pad: 'x'.repeat(MAX_MESSAGE_BYTES) }),
    ]
    for (const raw of bad) expect(parseClientMessage(raw), raw.slice(0, 60)).toBeNull()
  })
})

describe('viewFor', () => {
  const ok = (r: Result): Room => {
    if (!r.ok) throw new Error(r.error)
    return r.room
  }
  let room = ok(setMode(newRoom('r1', { id: 'h', name: 'H' }, 0), 'h', 'public'))
  room = ok(join(room, { id: 'o', name: 'O' }, 1))
  room = ok(join(room, { id: 'm', name: 'M' }, 2))
  room = ok(join(room, { id: 'k', name: 'K' }, 3))
  room = ok(kick(ok(setRole(room, 'h', 'o', 'officer')), 'h', 'k'))
  room = requestJoin(ok(setMode(room, 'h', 'accepted')), { id: 'r', name: 'R' }, 4)

  it('never shows who was kicked', () => {
    for (const id of ['h', 'o', 'm']) expect(viewFor(room, id)).not.toHaveProperty('banned')
  })

  it('sends how many songs were played, not the list', () => {
    expect(viewFor(room, 'h')).not.toHaveProperty('played')
    expect(viewFor(room, 'h').playedCount).toBe(room.played.length)
  })

  it('shows everyone the same last songs', () => {
    const item = { uid: 'u1', videoId: 'vid1xxxxxxx', title: 'Song 1', artist: 'Band', duration: 200, addedBy: 'h' }
    for (const id of ['h', 'o', 'm']) expect(viewFor({ ...room, recent: [item] }, id).recent).toEqual([item])
  })

  it('shows join requests to the host and officers only', () => {
    expect(viewFor(room, 'h').requests).toEqual([{ id: 'r', name: 'R', at: 4 }])
    expect(viewFor(room, 'o').requests).toHaveLength(1)
    expect(viewFor(room, 'm').requests).toBeNull()
  })
})

describe('serverMessage', () => {
  it('is JSON the app can read back', () => {
    expect(JSON.parse(serverMessage({ t: 'pong', serverNow: 5 }))).toEqual({ t: 'pong', serverNow: 5 })
    expect(PROTOCOL_VERSION).toBe(1)
  })
})

describe('isFinalRefusal', () => {
  it('ends the attempt when the hello on this connection is refused, even after an earlier welcome', () => {
    // A reconnect (new connection, no welcome on it yet) told the room has ended, or that they were removed.
    for (const e of ['room-not-found', 'banned', 'full', 'version', 'not-allowed']) expect(isFinalRefusal(e, false)).toBe(true)
  })

  it('treats a refused command on a welcomed connection as just that', () => {
    expect(isFinalRefusal('not-allowed', true)).toBe(false)
    expect(isFinalRefusal('stale', true)).toBe(false)
  })

  it('keeps trying through errors that are not refusals', () => {
    expect(isFinalRefusal('bad-input', false)).toBe(false)
    expect(isFinalRefusal('stale', false)).toBe(false)
  })
})
