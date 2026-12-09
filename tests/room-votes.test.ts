import { describe, expect, it } from 'vitest'
import { disconnect, join, leave, newRoom, setMode, setRole, setVoting } from '../src/shared/room/members'
import { add, adStart, isHeld, loaded, playNow, setSolo, skip, tick, waitingOn } from '../src/shared/room/playback'
import { continueVoters, needed, passes, recount, skipVoters, voteContinue, voteSkip } from '../src/shared/room/votes'
import { LOAD_HOLD_MS, type Result, type Room } from '../src/shared/room/types'

const T = 1_000_000
const song = (n: number, duration = 200) => ({ videoId: `vid${n}`.padEnd(11, 'x'), title: `Song ${n}`, artist: 'Band', duration })
const ad = { timeLeft: 15, skippable: false, skippableIn: null }

const ok = (r: Result): Room => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
  return r.room
}

/** A public room: host h, then the given members, each joined in order. */
function roomOf(ids: string[]): Room {
  let r = ok(setMode(newRoom('r1', { id: 'h', name: 'H' }, T), 'h', 'public'))
  ids.forEach((id, i) => (r = ok(join(r, { id, name: id.toUpperCase() }, T + 1 + i))))
  return r
}

/** Song 1 playing for everyone, everyone loaded, songs 2 and 3 queued. */
function playing(ids: string[]): Room {
  let r = ok(playNow(roomOf(ids), 'h', song(1), 'u1', T))
  for (const m of r.members) r = ok(loaded(r, m.id, r.playback.seq, T))
  r = ok(add(r, 'h', song(2), 'u2', T))
  return ok(add(r, 'h', song(3), 'u3', T))
}

const [m1, m2, m3] = ['m1', 'm2', 'm3']

describe('who votes', () => {
  it('hosts and officers are not voters', () => {
    const room = ok(setRole(playing([m1, 'o', m2, m3]), 'h', 'o', 'officer'))
    expect(skipVoters(room)).toEqual([m1, m2, m3])
  })

  it('needs more than half and at least 2', () => {
    expect([needed(1), needed(2), needed(3), needed(4)]).toEqual([2, 2, 2, 3])
  })

  it('counts only votes from current voters', () => {
    expect(passes(['x', m1], [m1, m2, m3])).toBe(false)
    expect(passes([m1, m2], [m1, m2, m3])).toBe(true)
    expect(passes([m1], [m1])).toBe(false)
  })

  it('the person being waited on and solo members do not vote', () => {
    let r = ok(adStart(playing([m1, m2, m3]), m1, ad, T))
    r = ok(setSolo(r, m2, true, T))
    r = disconnect(r, m3, T)
    r = ok(join(r, { id: 'm4', name: 'M4' }, T))
    expect(skipVoters(r)).toEqual(['m4'])
    expect(continueVoters(r, m1)).toEqual(['m4'])
    expect(voteSkip(r, m1, r.playback.seq, true, T)).toEqual({ ok: false, error: 'not-allowed' })
    expect(voteSkip(r, m2, r.playback.seq, true, T)).toEqual({ ok: false, error: 'not-allowed' })
    expect(voteContinue(r, m1, m1, true, T)).toEqual({ ok: false, error: 'not-allowed' })
    expect(voteContinue(r, 'h', m1, true, T)).toEqual({ ok: false, error: 'not-allowed' })
  })
})

describe('vote to skip', () => {
  it('one member can never skip alone', () => {
    const r = playing([m1])
    const after = ok(voteSkip(r, m1, r.playback.seq, true, T))
    expect(after.playback.item?.uid).toBe('u1')
    expect(after.votes.skip).toEqual([m1])
  })

  it('a skip vote that passes moves on and resets', () => {
    let r = playing([m1, m2, m3])
    const seq = r.playback.seq
    r = ok(voteSkip(r, m1, seq, true, T))
    expect(r.playback.item?.uid).toBe('u1')
    r = ok(voteSkip(r, m2, seq, true, T + 10))
    expect(r.playback.item?.uid).toBe('u2')
    expect(r.playback.seq).toBe(seq + 1)
    expect(r.played.map((q) => q.uid)).toEqual(['u1'])
    expect(r.votes.skip).toEqual([])
    // Passing moves on exactly as Skip does.
    expect(r).toEqual(ok(skip(ok(voteSkip(playing([m1, m2, m3]), m1, seq, true, T)), 'h', seq, T + 10)))
  })

  it('taking a vote back', () => {
    let r = playing([m1, m2, m3])
    const seq = r.playback.seq
    r = ok(voteSkip(r, m1, seq, true, T))
    r = ok(voteSkip(r, m1, seq, true, T))
    expect(r.votes.skip).toEqual([m1])
    r = ok(voteSkip(r, m1, seq, false, T))
    expect(r.votes.skip).toEqual([])
    r = ok(voteSkip(r, m2, seq, true, T))
    expect(r.playback.item?.uid).toBe('u1')
  })

  it('a vote passes when a voter leaves', () => {
    let r = playing([m1, m2, m3, 'm4'])
    const seq = r.playback.seq
    r = ok(voteSkip(r, m1, seq, true, T))
    r = ok(voteSkip(r, m2, seq, true, T))
    expect(r.playback.item?.uid).toBe('u1')
    r = tick(leave(leave(r, m3, T), 'm4', T), T + 10)
    expect(r.playback.item?.uid).toBe('u2')
    expect(r.votes.skip).toEqual([])
  })

  it('a vote passes when a voter goes on their own', () => {
    let r = playing([m1, m2, m3, 'm4'])
    const seq = r.playback.seq
    r = ok(voteSkip(r, m1, seq, true, T))
    r = ok(voteSkip(r, m2, seq, true, T))
    r = tick(ok(setSolo(r, m3, true, T)), T)
    expect(r.playback.item?.uid).toBe('u2')
  })

  it("a vote can't pass below 2 voters", () => {
    let r = playing([m1, m2])
    r = ok(voteSkip(r, m1, r.playback.seq, true, T))
    r = tick(leave(r, m2, T), T + 10)
    expect(r.playback.item?.uid).toBe('u1')
    expect(skipVoters(r)).toEqual([m1])
  })

  it('a stale seq vote is refused', () => {
    const r = playing([m1, m2])
    expect(voteSkip(r, m1, r.playback.seq - 1, true, T)).toEqual({ ok: false, error: 'stale' })
  })

  it('a song change clears skip votes', () => {
    let r = playing([m1, m2, m3])
    r = ok(voteSkip(r, m1, r.playback.seq, true, T))
    r = ok(skip(r, 'h', r.playback.seq, T))
    expect(r.votes.skip).toEqual([])
  })
})

describe('voting off', () => {
  it('voting off refuses votes and clears them', () => {
    let r = ok(adStart(playing([m1, m2, m3]), 'm3', ad, T))
    r = ok(voteSkip(r, m1, r.playback.seq, true, T))
    r = ok(voteContinue(r, m1, m3, true, T))
    expect(setVoting(r, m1, false)).toEqual({ ok: false, error: 'not-allowed' })
    r = ok(setVoting(r, 'h', false))
    expect(r.voting).toBe(false)
    expect(r.votes).toEqual({ skip: [], continue: {} })
    expect(voteSkip(r, m2, r.playback.seq, true, T)).toEqual({ ok: false, error: 'not-allowed' })
    expect(voteContinue(r, m2, m3, true, T)).toEqual({ ok: false, error: 'not-allowed' })
    expect(ok(setVoting(r, 'h', true)).voting).toBe(true)
  })
})

describe('vote to go on without someone', () => {
  it('vote to go on without someone in an ad', () => {
    let r = ok(adStart(playing([m1, m2, m3]), m3, ad, T))
    expect(isHeld(r, T)).toBe(true)
    // While the host is free to press Continue, members vote.
    expect(continueVoters(r, m3)).toEqual([m1, m2])
    r = ok(voteContinue(r, m1, m3, true, T))
    expect(r.votes.continue).toEqual({ [m3]: [m1] })
    expect(isHeld(r, T)).toBe(true)
    r = ok(voteContinue(r, m2, m3, true, T + 10))
    expect(r.members.find((m) => m.id === m3)?.continuedWithout).toBe(true)
    expect(r.playback.held).toBe(false)
    expect(waitingOn(r, T + 10)).toEqual([])
    expect(r.votes.continue).toEqual({})
  })

  it('refuses a vote about someone the room is not waiting on', () => {
    const r = playing([m1, m2, m3])
    expect(voteContinue(r, m1, m3, true, T)).toEqual({ ok: false, error: 'stale' })
    expect(voteContinue(r, m1, 'nobody', true, T)).toEqual({ ok: false, error: 'unknown-member' })
  })

  it('drops the votes once the wait ends', () => {
    let r = ok(adStart(playing([m1, m2, m3, 'm4']), 'm4', ad, T))
    r = ok(voteContinue(r, m1, 'm4', true, T))
    r = tick(ok(setSolo(r, 'm4', true, T)), T)
    expect(r.votes.continue).toEqual({})
  })

  it('taking a continue vote back', () => {
    let r = ok(adStart(playing([m1, m2, m3]), m3, ad, T))
    r = ok(voteContinue(r, m1, m3, true, T))
    r = ok(voteContinue(r, m1, m3, false, T))
    expect(r.votes.continue).toEqual({})
  })

  it('passes when a voter leaves', () => {
    let r = ok(adStart(playing([m1, m2, m3, 'm4', 'm5']), 'm5', ad, T))
    r = ok(voteContinue(r, m1, 'm5', true, T))
    r = ok(voteContinue(r, m2, 'm5', true, T))
    expect(r.playback.held).toBe(true)
    r = tick(leave(r, m3, T), T + 10)
    expect(r.members.find((m) => m.id === 'm5')?.continuedWithout).toBe(true)
    expect(r.playback.held).toBe(false)
  })
})

describe('listening on your own', () => {
  it('solo members are not waited on for ads or loading', () => {
    let r = ok(setSolo(playing([m1, m2]), m1, true, T))
    expect(r.members.find((m) => m.id === m1)?.solo).toBe(true)
    r = ok(adStart(r, m1, ad, T))
    expect(waitingOn(r, T)).toEqual([])
    expect(isHeld(r, T)).toBe(false)

    // A new song doesn't wait for them to load it.
    r = ok(skip(r, 'h', r.playback.seq, T))
    r = ok(loaded(r, 'h', r.playback.seq, T))
    r = ok(loaded(r, m2, r.playback.seq, T))
    expect(r.playback.loadHoldUntil).toBeNull()
    expect(isHeld(r, T + LOAD_HOLD_MS / 2)).toBe(false)
  })

  it('going on your own stops the wait for your ad, and catching up counts you again', () => {
    let r = ok(adStart(playing([m1, m2]), m1, ad, T))
    expect(r.playback.held).toBe(true)
    r = ok(setSolo(r, m1, true, T))
    expect(r.playback.held).toBe(false)
    r = ok(setSolo(r, m1, false, T + 10))
    expect(r.playback.held).toBe(true)
  })

  it('needs to be a member', () => {
    expect(setSolo(playing([m1]), 'x', true, T)).toEqual({ ok: false, error: 'unknown-member' })
  })
})

describe('recount', () => {
  it('leaves the room alone when nothing passes', () => {
    let r = playing([m1, m2, m3])
    r = ok(voteSkip(r, m1, r.playback.seq, true, T))
    expect(recount(r, T)).toBe(r)
  })
})
