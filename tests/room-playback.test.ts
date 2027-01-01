import { describe, expect, it } from 'vitest'
import { join, newRoom, setEveryoneControls, setMode, setRole, disconnect } from '../src/shared/room/members'
import {
  add, addMany, adEnd, adStart, cantPlay, continueWithout, ended, isHeld, loaded, move, pause, play, playNow, positionAt, remove, seek, setRepeat, shuffle, skip, tick, waitingOn,
} from '../src/shared/room/playback'
import { LOAD_HOLD_MS, MAX_ADD, MAX_QUEUE, type AddResult, type Result, type Room } from '../src/shared/room/types'

const T = 1_000_000
const song = (n: number, duration = 200) => ({ videoId: `vid${n}`.padEnd(11, 'x'), title: `Song ${n}`, artist: 'Band', duration })

const ok = (r: Result): Room => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
  return r.room
}

/** Host h, members s and a, a public room. */
function base(): Room {
  let r = ok(setMode(newRoom('r1', { id: 'h', name: 'H' }, T), 'h', 'public'))
  r = ok(join(r, { id: 's', name: 'Sam' }, T + 1))
  return ok(join(r, { id: 'a', name: 'Alex' }, T + 2))
}

/** Song 1 playing at `position` seconds at time T, everyone loaded, songs 2 and 3 queued. */
function playingAt(position: number): Room {
  let r = ok(playNow(base(), 'h', song(1), 'u1', T))
  for (const id of ['h', 's', 'a']) r = ok(loaded(r, id, r.playback.seq, T))
  r = ok(seek(r, 'h', r.playback.seq, position, T))
  r = ok(add(r, 's', song(2), 'u2', T))
  return ok(add(r, 'a', song(3), 'u3', T))
}

describe('the queue', () => {
  it('adds songs to the end, with who added them', () => {
    const r = ok(add(playingAt(0), 's', song(4), 'u4', T))
    expect(r.queue.at(-1)).toEqual({ ...song(4), uid: 'u4', addedBy: 's' })
  })

  it("refuses a live stream or a song without a length", () => {
    expect(add(base(), 's', song(1, 0), 'u1', T)).toEqual({ ok: false, error: 'bad-input' })
    expect(add(base(), 's', song(1, NaN), 'u1', T)).toEqual({ ok: false, error: 'bad-input' })
  })

  it('starts the first song added to a silent room', () => {
    const r = ok(add(base(), 's', song(1), 'u1', T))
    expect(r.playback.item?.uid).toBe('u1')
    expect(r.queue).toEqual([])
  })

  it('lets a member remove only their own songs, unless everyone controls', () => {
    const r = playingAt(0)
    expect(remove(r, 's', 'u3')).toEqual({ ok: false, error: 'not-allowed' })
    expect(ok(remove(r, 's', 'u2')).queue.map((q) => q.uid)).toEqual(['u3'])
    const open = ok(setEveryoneControls(r, 'h', true))
    expect(ok(remove(open, 's', 'u3')).queue.map((q) => q.uid)).toEqual(['u2'])
  })

  it('lets officers remove any song', () => {
    const r = ok(setRole(playingAt(0), 'h', 's', 'officer'))
    expect(ok(remove(r, 's', 'u3')).queue.map((q) => q.uid)).toEqual(['u2'])
  })

  it('reorders only with control', () => {
    const r = playingAt(0)
    expect(move(r, 's', 'u3', 0)).toEqual({ ok: false, error: 'not-allowed' })
    expect(ok(move(r, 'h', 'u3', 0)).queue.map((q) => q.uid)).toEqual(['u3', 'u2'])
    expect(ok(move(r, 'h', 'u2', 99)).queue.map((q) => q.uid)).toEqual(['u3', 'u2'])
  })
})

describe('playback control', () => {
  it('lets only the host control playback until everyone-controls is on', () => {
    const r = playingAt(10)
    const seq = r.playback.seq
    expect(pause(r, 's', seq, T)).toEqual({ ok: false, error: 'not-allowed' })
    expect(skip(r, 's', seq, T)).toEqual({ ok: false, error: 'not-allowed' })
    const open = ok(setEveryoneControls(r, 'h', true))
    expect(ok(pause(open, 's', seq, T + 1000)).playback).toMatchObject({ playing: false, position: 11 })
  })

  it('pauses where it is and plays on from there', () => {
    const r = playingAt(10)
    const paused = ok(pause(r, 'h', r.playback.seq, T + 4000))
    expect(positionAt(paused.playback, T + 60_000)).toBe(14)
    const resumed = ok(play(paused, 'h', r.playback.seq, T + 60_000))
    expect(positionAt(resumed.playback, T + 62_000)).toBe(16)
  })

  it('never reports a position past the end of the song', () => {
    expect(positionAt(playingAt(190).playback, T + 60_000)).toBe(200)
  })

  it('skips once when two people press Skip for the same song', () => {
    const r = ok(setEveryoneControls(playingAt(10), 'h', true))
    const seq = r.playback.seq
    const once = ok(skip(r, 'h', seq, T))
    expect(once.playback.item?.uid).toBe('u2')
    expect(skip(once, 's', seq, T + 10)).toEqual({ ok: false, error: 'stale' })
  })

  it('starts the new song at 0:00 and bumps the song number', () => {
    const r = playingAt(10)
    const next = ok(skip(r, 'h', r.playback.seq, T + 500))
    expect(next.playback).toMatchObject({ seq: r.playback.seq + 1, position: 0, playing: true, loadHoldUntil: T + 500 + LOAD_HOLD_MS })
    expect(next.members.every((m) => !m.loaded && !m.cantPlay && !m.continuedWithout)).toBe(true)
  })

  it('plays a song right away for someone with control, leaving the queue alone', () => {
    const r = ok(playNow(playingAt(10), 'h', song(9), 'u9', T))
    expect(r.playback.item).toMatchObject({ uid: 'u9', addedBy: 'h' })
    expect(r.queue.map((q) => q.uid)).toEqual(['u2', 'u3'])
  })

  it('advances to the next queued song when the current one ends, once per song', () => {
    const r = playingAt(199)
    const seq = r.playback.seq
    const next = ok(ended(r, 's', seq, T))
    expect(next.playback.item?.uid).toBe('u2')
    expect(ended(next, 'a', seq, T + 50)).toEqual({ ok: false, error: 'stale' })
  })

  it("ignores an end report while the room's song still has a way to go", () => {
    const r = playingAt(10)
    expect(ended(r, 's', r.playback.seq, T)).toEqual({ ok: false, error: 'stale' })
    // A few seconds early is just clocks and loading.
    expect(ok(ended(playingAt(196), 's', r.playback.seq, T)).playback.item?.uid).toBe('u2')
  })

  it('goes quiet when the queue runs out', () => {
    let r = playingAt(199)
    r = ok(remove(ok(remove(r, 'h', 'u2')), 'h', 'u3'))
    expect(ok(ended(r, 'h', r.playback.seq, T)).playback).toMatchObject({ item: null, playing: false })
  })
})

describe('starting a song together', () => {
  it('holds the new song until everyone has loaded it', () => {
    let r = ok(skip(playingAt(10), 'h', playingAt(10).playback.seq, T))
    const seq = r.playback.seq
    expect(isHeld(r, T + 100)).toBe(true)
    r = ok(loaded(ok(loaded(r, 'h', seq, T + 200)), 's', seq, T + 300))
    expect(isHeld(r, T + 400)).toBe(true)
    r = ok(loaded(r, 'a', seq, T + 1500))
    expect(isHeld(r, T + 1500)).toBe(false)
    expect(r.playback).toMatchObject({ position: 0, at: T + 1500, loadHoldUntil: null })
  })

  it('starts after 5 seconds even if someone is still loading', () => {
    const r = ok(skip(playingAt(10), 'h', playingAt(10).playback.seq, T))
    expect(isHeld(r, T + LOAD_HOLD_MS - 1)).toBe(true)
    const later = tick(r, T + LOAD_HOLD_MS)
    expect(isHeld(later, T + LOAD_HOLD_MS)).toBe(false)
    expect(positionAt(later.playback, T + LOAD_HOLD_MS + 2000)).toBe(2)
  })

  it("doesn't wait for someone who can't play the song", () => {
    let r = ok(skip(playingAt(10), 'h', playingAt(10).playback.seq, T))
    const seq = r.playback.seq
    r = ok(loaded(ok(loaded(r, 'h', seq, T)), 's', seq, T))
    r = ok(cantPlay(r, 'a', seq, T + 100))
    expect(isHeld(r, T + 100)).toBe(false)
  })

  it("doesn't wait for someone who is reconnecting", () => {
    let r = ok(skip(playingAt(10), 'h', playingAt(10).playback.seq, T))
    const seq = r.playback.seq
    r = disconnect(r, 'a', T)
    r = ok(loaded(ok(loaded(r, 'h', seq, T)), 's', seq, T + 10))
    expect(isHeld(r, T + 10)).toBe(false)
  })

  it('ignores a loaded report for an old song', () => {
    const r = playingAt(10)
    expect(loaded(r, 's', r.playback.seq - 1, T)).toEqual({ ok: false, error: 'stale' })
  })
})

describe('waiting for ads', () => {
  const ad = { timeLeft: 15, skippable: false, skippableIn: 5 }

  it('holds everyone while a member is in an ad, and resumes from the same spot', () => {
    const held = ok(adStart(playingAt(30), 's', ad, T))
    expect(isHeld(held, T + 5000)).toBe(true)
    expect(positionAt(held.playback, T + 5000)).toBe(30)
    expect(waitingOn(held, T + 5000).map((m) => m.id)).toEqual(['s'])
    expect(held.members.find((m) => m.id === 's')?.ad).toEqual({ ...ad, reportedAt: T })
    const back = ok(adEnd(held, 's', T + 15_000))
    expect(back.playback).toMatchObject({ position: 30, at: T + 15_000, playing: true })
    expect(positionAt(back.playback, T + 17_000)).toBe(32)
  })

  it('waits for every ad, not just the first to finish', () => {
    let r = ok(adStart(ok(adStart(playingAt(30), 's', ad, T)), 'a', ad, T + 1000))
    r = ok(adEnd(r, 's', T + 15_000))
    expect(isHeld(r, T + 15_000)).toBe(true)
    expect(waitingOn(r, T + 15_000).map((m) => m.id)).toEqual(['a'])
    r = ok(adEnd(r, 'a', T + 16_000))
    expect(isHeld(r, T + 16_000)).toBe(false)
  })

  it('lets the host continue without someone, who is then ignored until the next song', () => {
    let r = ok(adStart(playingAt(30), 's', ad, T))
    r = ok(continueWithout(r, 'h', 's', T + 3000))
    expect(isHeld(r, T + 3000)).toBe(false)
    expect(positionAt(r.playback, T + 5000)).toBe(32)
    // A new song: Sam counts again.
    r = ok(skip(r, 'h', r.playback.seq, T + 6000))
    expect(r.members.find((m) => m.id === 's')?.continuedWithout).toBe(false)
  })

  it('lets officers continue without someone, but not plain members', () => {
    let r = ok(adStart(ok(setRole(playingAt(30), 'h', 'a', 'officer')), 's', ad, T))
    expect(continueWithout(r, 'a', 's', T)).toMatchObject({ ok: true })
    r = ok(adStart(playingAt(30), 's', ad, T))
    expect(continueWithout(r, 'a', 's', T)).toEqual({ ok: false, error: 'not-allowed' })
  })

  it('lets any member continue without the host', () => {
    const r = ok(adStart(playingAt(30), 'h', ad, T))
    expect(isHeld(ok(continueWithout(r, 's', 'h', T + 1000)), T + 1000)).toBe(false)
  })

  it('lets any member continue when no host or officer is free of ads', () => {
    let r = ok(setRole(playingAt(30), 'h', 'a', 'officer'))
    r = ok(adStart(ok(adStart(r, 'h', ad, T)), 'a', ad, T))
    r = ok(adStart(r, 's', ad, T))
    // Sam may continue without Alex (an officer stuck in an ad) since no host or officer is free.
    expect(continueWithout(r, 's', 'a', T)).toMatchObject({ ok: true })
  })

  it('ignores an ad from a member who has disconnected', () => {
    const r = disconnect(ok(adStart(playingAt(30), 's', ad, T)), 's', T + 1000)
    expect(isHeld(tick(r, T + 1000), T + 1000)).toBe(false)
  })

  it('holds at 0:00 when an ad plays before a new song', () => {
    let r = ok(skip(playingAt(30), 'h', playingAt(30).playback.seq, T))
    const seq = r.playback.seq
    r = ok(adStart(r, 's', ad, T + 100))
    for (const id of ['h', 'a']) r = ok(loaded(r, id, seq, T + 200))
    r = tick(r, T + LOAD_HOLD_MS + 100)
    expect(isHeld(r, T + 10_000)).toBe(true)
    expect(positionAt(r.playback, T + 10_000)).toBe(0)
  })
})

describe('adding many', () => {
  const [a, b, c] = [song(1), song(2), song(3)]
  const good = (r: AddResult) => {
    if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
    return r
  }
  const withSong = () => ok(playNow(base(), 'h', a, 'p1', T))
  const queuedA = () => ok(add(withSong(), 'h', a, 'q1', T))
  const waiting = (n: number): Room => ({
    ...withSong(),
    queue: Array.from({ length: n }, (_, i) => ({ ...song(100 + i), uid: `w${i}`, addedBy: 'h' })),
  })

  it('adds many in one step and reports what happened', () => {
    const r = good(addMany(withSong(), 'h', [a, b, c], ['u1', 'u2', 'u3'], T))
    expect(r.room.queue.map((q) => q.uid)).toEqual(['u1', 'u2', 'u3'])
    expect([r.added, r.skipped, r.full]).toEqual([3, 0, false])
  })
  it('skips songs already waiting, and duplicates within the batch', () => {
    const r = good(addMany(queuedA(), 'h', [a, b, b], ['u1', 'u2', 'u3'], T))
    expect(r.room.queue.map((q) => q.videoId)).toEqual([a.videoId, b.videoId])
    expect([r.added, r.skipped]).toEqual([1, 2])
  })
  it('adds duplicates when asked to', () => {
    expect(good(addMany(queuedA(), 'h', [a], ['u1'], T, true)).added).toBe(1)
  })
  it('the song that is playing can be added again', () => {
    expect(good(addMany(withSong(), 'h', [a], ['u1'], T)).added).toBe(1)
  })
  it('adds as many as fit under the cap and says it was full', () => {
    const items = Array.from({ length: MAX_ADD }, (_, i) => song(i))
    const r = good(addMany(waiting(MAX_QUEUE - 10), 'h', items, items.map((_, i) => `n${i}`), T))
    expect([r.added, r.full, r.room.queue.length]).toEqual([10, true, MAX_QUEUE])
  })
  it('refuses more than the most allowed at once', () => {
    const items = Array.from({ length: MAX_ADD + 1 }, (_, i) => song(i))
    expect(addMany(withSong(), 'h', items, items.map((_, i) => `n${i}`), T)).toEqual({ ok: false, error: 'bad-input' })
  })
  it('refuses an empty batch, a mismatch of uids, and strangers', () => {
    expect(addMany(withSong(), 'h', [], [], T)).toEqual({ ok: false, error: 'bad-input' })
    expect(addMany(withSong(), 'h', [a, b], ['u1'], T)).toEqual({ ok: false, error: 'bad-input' })
    expect(addMany(withSong(), 'zz', [a], ['u1'], T)).toEqual({ ok: false, error: 'unknown-member' })
  })
  it('counts songs without a length as skipped', () => {
    const r = good(addMany(withSong(), 'h', [song(5, 0), b], ['u1', 'u2'], T))
    expect([r.added, r.skipped]).toEqual([1, 1])
  })
  it('a silent room starts the first added song', () => {
    const r = good(addMany(base(), 'h', [a, b, c], ['u1', 'u2', 'u3'], T))
    expect(r.room.playback.item?.uid).toBe('u1')
    expect(r.room.queue.map((q) => q.uid)).toEqual(['u2', 'u3'])
  })
  it('add refuses when the queue is full', () => {
    expect(add(waiting(MAX_QUEUE), 'h', song(999), 'x', T)).toEqual({ ok: false, error: 'queue-full' })
  })
})

describe('shuffle and repeat', () => {
  const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  /** Song 1 playing, songs 2..n queued. */
  function withQueue(n: number): Room {
    let r = ok(playNow(base(), 'h', song(1), 'u1', T))
    for (let i = 2; i <= n; i++) r = ok(add(r, 'h', song(i), `u${i}`, T))
    return r
  }
  /** The load hold runs out, then the song plays to its end. */
  const finish = (r: Room) => {
    const start = r.playback.at + LOAD_HOLD_MS + 1
    const going = tick(r, start)
    return ok(ended(going, 'h', going.playback.seq, start + 1000 * going.playback.item!.duration))
  }

  it('shuffle reorders the queue once, for control only', () => {
    const r = withQueue(6)
    const out = ok(shuffle(r, 'h', seeded(1)))
    expect(out.queue.map((q) => q.uid)).not.toEqual(r.queue.map((q) => q.uid))
    expect(out.queue.map((q) => q.uid).sort()).toEqual(r.queue.map((q) => q.uid).sort())
    expect(r.queue.map((q) => q.uid)).toEqual(['u2', 'u3', 'u4', 'u5', 'u6'])
    expect(shuffle(r, 's', seeded(1))).toEqual({ ok: false, error: 'not-allowed' })
    expect(shuffle(r, 'nobody', seeded(1))).toEqual({ ok: false, error: 'unknown-member' })
  })

  it('repeat queue brings played songs back in order when the queue runs out', () => {
    let r = ok(setRepeat(withQueue(2), 'h', 'queue'))
    r = finish(r)
    expect(r.playback.item?.uid).toBe('u2')
    expect(r.played.map((q) => q.uid)).toEqual(['u1'])
    r = finish(r)
    expect(r.playback.item?.uid).toBe('u1')
    expect(r.queue.map((q) => q.uid)).toEqual(['u2'])
    expect(r.played).toEqual([])
  })

  it('repeat queue with a single song keeps playing it', () => {
    let r = ok(setRepeat(withQueue(1), 'h', 'queue'))
    const seq = r.playback.seq
    r = finish(r)
    expect(r.playback.item?.uid).toBe('u1')
    expect(r.playback.seq).toBe(seq + 1)
    expect(r.queue).toEqual([])
    expect(r.played).toEqual([])
  })

  it('without repeat the room goes silent after the last song', () => {
    const r = finish(withQueue(1))
    expect(r.playback.item).toBeNull()
    expect(r.played.map((q) => q.uid)).toEqual(['u1'])
  })

  it('repeat one restarts the song at its end with a new seq', () => {
    let r = ok(setRepeat(withQueue(2), 'h', 'one'))
    const seq = r.playback.seq
    r = finish(r)
    expect(r.playback.item?.uid).toBe('u1')
    expect(r.playback).toMatchObject({ seq: seq + 1, position: 0 })
    expect(r.queue.map((q) => q.uid)).toEqual(['u2'])
    expect(r.played).toEqual([])
  })

  it('skip under repeat one moves on', () => {
    const r = ok(setRepeat(withQueue(2), 'h', 'one'))
    const out = ok(skip(r, 'h', r.playback.seq, T))
    expect(out.playback.item?.uid).toBe('u2')
    expect(out.played.map((q) => q.uid)).toEqual(['u1'])
  })

  it('played keeps at most 200', () => {
    let r = withQueue(1)
    for (let i = 2; i <= 205; i++) {
      r = { ...r, queue: [{ ...song(i), uid: `u${i}`, addedBy: 'h' }] }
      r = ok(skip(r, 'h', r.playback.seq, T))
    }
    expect(r.played).toHaveLength(200)
    expect(r.played[0].uid).toBe('u5')
    expect(r.played.at(-1)?.uid).toBe('u204')
  })

  it('setRepeat needs control', () => {
    const r = withQueue(2)
    expect(setRepeat(r, 's', 'one')).toEqual({ ok: false, error: 'not-allowed' })
    expect(ok(setRepeat(r, 'h', 'queue')).repeat).toBe('queue')
  })
})

describe('the last 5 songs', () => {
  const uids = (r: Room) => r.recent.map((q) => q.uid)
  /** The load hold runs out, then the song plays to its end. */
  const finish = (r: Room) => {
    const start = r.playback.at + LOAD_HOLD_MS + 1
    const going = tick(r, start)
    return ok(ended(going, 'h', going.playback.seq, start + 1000 * going.playback.item!.duration))
  }

  it('lists songs that finished, were skipped, or were replaced by playing another for everyone', () => {
    let r = playingAt(0)
    expect(r.recent).toEqual([])
    r = finish(r)
    expect(uids(r)).toEqual(['u1'])
    r = ok(skip(r, 'h', r.playback.seq, r.playback.at))
    expect(uids(r)).toEqual(['u1', 'u2'])
    r = ok(playNow(r, 'h', song(9), 'u9', r.playback.at))
    expect(uids(r)).toEqual(['u1', 'u2', 'u3'])
    expect(r.recent.at(-1)).toEqual({ ...song(3), uid: 'u3', addedBy: 'a' })
  })

  it('keeps the newest 5, oldest first', () => {
    let r = ok(playNow(base(), 'h', song(1), 'u1', T))
    for (let i = 2; i <= 8; i++) r = ok(playNow(r, 'h', song(i), `u${i}`, T))
    expect(uids(r)).toEqual(['u3', 'u4', 'u5', 'u6', 'u7'])
  })

  it("doesn't list a song again each time it repeats", () => {
    for (const mode of ['one', 'queue'] as const) {
      let r = ok(setRepeat(ok(playNow(base(), 'h', song(1), 'u1', T)), 'h', mode))
      r = finish(finish(r))
      expect(r.playback.item?.uid).toBe('u1')
      expect(r.recent).toEqual([])
    }
  })

  it('keeps the list when Repeat queue starts the queue over', () => {
    let r = ok(setRepeat(ok(add(ok(playNow(base(), 'h', song(1), 'u1', T)), 'h', song(2), 'u2', T)), 'h', 'queue'))
    r = finish(finish(r))
    expect(r.playback.item?.uid).toBe('u1')
    expect(uids(r)).toEqual(['u1', 'u2'])
  })

  it('lists the last song when the room goes quiet, and nothing for a silent room', () => {
    let r = finish(ok(playNow(base(), 'h', song(1), 'u1', T)))
    expect(r.playback.item).toBeNull()
    expect(uids(r)).toEqual(['u1'])
    r = ok(add(r, 's', song(2), 'u2', T))
    expect(uids(r)).toEqual(['u1'])
  })
})
