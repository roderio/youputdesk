import { describe, expect, it } from 'vitest'
import { join, newRoom, setMode, setRole, setVoting } from '../src/shared/room/members'
import { adStart, loaded, playNow, setSolo } from '../src/shared/room/playback'
import { viewFor } from '../src/shared/room/protocol'
import type { AdInfo, Result, Room } from '../src/shared/room/types'
import { adReport, skipCountdown, waitLines } from '../src/shared/room/wait'

const T = 1_000_000
const song = { videoId: 'vid1xxxxxxx', title: 'Song 1', artist: 'Band', duration: 200 }

const ok = (r: Result): Room => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
  return r.room
}

/** Host h, officer o, members s (Sam) and a (Alex), song 1 playing and loaded by all. */
function room(): Room {
  let r = ok(setMode(newRoom('r1', { id: 'h', name: 'Hana' }, T), 'h', 'public'))
  r = ok(join(r, { id: 'o', name: 'Oli' }, T))
  r = ok(join(r, { id: 's', name: 'Sam' }, T))
  r = ok(join(r, { id: 'a', name: 'Alex' }, T))
  r = ok(setRole(r, 'h', 'o', 'officer'))
  r = ok(playNow(r, 'h', song, 'u1', T))
  for (const id of ['h', 'o', 's', 'a']) r = ok(loaded(r, id, r.playback.seq, T))
  return r
}

const ad = (r: Room, id: string, info: Partial<Omit<AdInfo, 'reportedAt'>> = {}) =>
  ok(adStart(r, id, { timeLeft: 15, skippable: false, skippableIn: 5, ...info }, T))

describe('waitLines', () => {
  it("offers a vote to members who can't continue", () => {
    let r = ad(room(), 's')
    r = ok(join(r, { id: 'b', name: 'Bo' }, T))
    r = ok(loaded(r, 'b', r.playback.seq, T))
    // Alex and Bo may vote. Oli is an officer, so he continues directly.
    expect(waitLines(viewFor(r, 'a'), 'a', T)[0].vote).toEqual({ count: 0, needed: 2, voted: false })
    const voted = { ...r, votes: { ...r.votes, continue: { s: ['a'] } } }
    expect(waitLines(viewFor(voted, 'a'), 'a', T)[0].vote).toEqual({ count: 1, needed: 2, voted: true })
    expect(waitLines(viewFor(voted, 'o'), 'o', T)[0].vote).toBeNull()
    expect(waitLines(viewFor(ok(setVoting(r, 'h', false)), 'a'), 'a', T)[0].vote).toBeNull()
  })

  it('skips members listening on their own', () => {
    const r = ok(setSolo(ad(room(), 's'), 's', true, T))
    expect(waitLines(viewFor(r, 'a'), 'a', T)).toEqual([])
  })

  it('counts the ad down from when it was reported', () => {
    const r = ad(room(), 's')
    expect(waitLines(viewFor(r, 'a'), 'a', T + 2_000).map((l) => l.text)).toEqual(["Waiting for Sam's ad · 0:13 · skippable in 3s"])
  })

  it('stops the countdown at 0:00', () => {
    const r = ad(room(), 's', { timeLeft: 5, skippableIn: null })
    expect(waitLines(viewFor(r, 'a'), 'a', T + 9_000)[0].text).toBe("Waiting for Sam's ad · 0:00 · can't be skipped")
  })

  it('shows minutes for a long ad', () => {
    const r = ad(room(), 's', { timeLeft: 75, skippableIn: null })
    expect(waitLines(viewFor(r, 'a'), 'a', T)[0].text).toBe("Waiting for Sam's ad · 1:15 · can't be skipped")
  })

  it('says whether the ad can be skipped', () => {
    const notYet = ad(room(), 's', { timeLeft: 30, skippableIn: 5 })
    expect(waitLines(viewFor(notYet, 'a'), 'a', T)[0].text).toBe("Waiting for Sam's ad · 0:30 · skippable in 5s")
    expect(waitLines(viewFor(notYet, 'a'), 'a', T + 6_000)[0].text).toBe("Waiting for Sam's ad · 0:24 · skippable now")
    const now = ad(room(), 's', { timeLeft: 12, skippable: true, skippableIn: null })
    expect(waitLines(viewFor(now, 'a'), 'a', T)[0].text).toBe("Waiting for Sam's ad · 0:12 · skippable now")
    const never = ad(room(), 's', { timeLeft: 30, skippableIn: null })
    expect(waitLines(viewFor(never, 'a'), 'a', T)[0].text).toBe("Waiting for Sam's ad · 0:30 · can't be skipped")
  })

  it('has a line for each member in an ad, in member order', () => {
    const r = ad(ad(room(), 's'), 'o', { timeLeft: 20, skippableIn: null })
    expect(waitLines(viewFor(r, 'a'), 'a', T).map((l) => l.id)).toEqual(['o', 's'])
  })

  it("tells you when it's your ad, without a button", () => {
    const r = ad(room(), 's')
    expect(waitLines(viewFor(r, 's'), 's', T)).toEqual([{ id: 's', text: "Everyone's waiting for your ad", canContinue: false, vote: null }])
  })

  it('lets the host and officers continue without someone', () => {
    const r = ad(room(), 's')
    expect(waitLines(viewFor(r, 'h'), 'h', T)[0].canContinue).toBe(true)
    expect(waitLines(viewFor(r, 'o'), 'o', T)[0].canContinue).toBe(true)
    expect(waitLines(viewFor(r, 'a'), 'a', T)[0].canContinue).toBe(false)
  })

  it('lets anyone continue without the host', () => {
    const r = ad(room(), 'h')
    expect(waitLines(viewFor(r, 'a'), 'a', T)[0].canContinue).toBe(true)
  })

  it('lets anyone continue when nobody in charge is free to', () => {
    // Host and officer are both in ads: Alex may let Sam go.
    const r = ad(ad(ad(room(), 'h'), 'o'), 's')
    const lines = waitLines(viewFor(r, 'a'), 'a', T)
    expect(lines.find((l) => l.id === 's')?.canContinue).toBe(true)
  })

  it('is empty when nobody is in an ad', () => {
    expect(waitLines(viewFor(room(), 'a'), 'a', T)).toEqual([])
  })
})

describe('skipCountdown', () => {
  it("reads the seconds from YouTube's skip countdown", () => {
    expect(skipCountdown('You can skip to\nvideo in 5')).toBe(5)
    expect(skipCountdown('Vous pourrez passer la vidéo dans 12')).toBe(12)
    expect(skipCountdown('Video will play after ad')).toBeNull()
    expect(skipCountdown(undefined)).toBeNull()
  })
})

describe('adReport', () => {
  const ad = (o: Partial<{ timeLeft: number; skippable: boolean; skippableIn: number | null }> = {}) => ({ timeLeft: 20, skippable: false, skippableIn: 5, ...o })
  const fresh = { reportedAt: null, skip: '', endedAt: 0 }

  it('reports an ad when it starts, then every 5 s', () => {
    expect(adReport(ad(), false, fresh, T)).toBe('start')
    expect(adReport(ad(), true, { reportedAt: T, skip: 'later', endedAt: 0 }, T + 4_000)).toBeNull()
    expect(adReport(ad(), true, { reportedAt: T, skip: 'later', endedAt: 0 }, T + 5_000)).toBe('start')
  })

  it('reports again as soon as the skip state changes', () => {
    expect(adReport(ad({ skippable: true, skippableIn: null }), true, { reportedAt: T, skip: 'later', endedAt: 0 }, T + 1_000)).toBe('start')
  })

  it('ends the ad it reported', () => {
    expect(adReport(null, true, { reportedAt: T, skip: 'later', endedAt: 0 }, T + 1_000)).toBe('end')
  })

  it('ends an ad the relay still holds after a reload forgot it', () => {
    expect(adReport(null, true, fresh, T)).toBe('end')
    // Not again every second while the relay catches up.
    expect(adReport(null, true, { reportedAt: null, skip: '', endedAt: T }, T + 1_000)).toBeNull()
    expect(adReport(null, true, { reportedAt: null, skip: '', endedAt: T }, T + 3_000)).toBe('end')
  })

  it('stays quiet with no ad anywhere', () => {
    expect(adReport(null, false, fresh, T)).toBeNull()
  })
})
