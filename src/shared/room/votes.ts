/**
 * Voting: members who can't skip, or go on without someone, may vote to. A vote passes with more than half of those
 * who may vote and never with fewer than MIN_VOTES, so one friend can't skip alone. Pure functions.
 */
import { can, findMember } from './members'
import { counted, letGo, mayContinueWithout, nextSong } from './playback'
import { fail, MIN_VOTES, okResult, type Member, type Result, type Room } from './types'

type Votes = Room['votes']

/** In an ad the room is waiting for. */
const waitedOn = (m: Member): boolean => counted(m) && m.ad !== null

/** Here and following the room. The one holding it up doesn't get a say in whether it waits. */
const mayVote = (m: Member): boolean => m.connected && !m.solo && !waitedOn(m)

/** Members who may vote to skip: those who can't just press Skip. */
export const skipVoters = (room: Pick<Room, 'members' | 'everyoneControls'>): string[] =>
  room.members.filter((m) => mayVote(m) && !can(room, m.id, 'skip')).map((m) => m.id)

/** Members who may vote to go on without `target`: those who can't just press Continue without. */
export const continueVoters = (room: Pick<Room, 'members' | 'everyoneControls'>, target: string): string[] =>
  room.members.filter((m) => m.id !== target && mayVote(m) && !mayContinueWithout(room, m.id, target)).map((m) => m.id)

export const needed = (voters: number): number => Math.max(MIN_VOTES, Math.floor(voters / 2) + 1)

/** Votes from people who are no longer voters (left, went on their own, became an officer) don't count. */
export function passes(votes: string[], voters: string[]): boolean {
  if (voters.length < MIN_VOTES) return false
  return votes.filter((id) => voters.includes(id)).length >= needed(voters.length)
}

/** Adds or takes back one vote. Voting twice counts once. */
const toggled = (votes: string[], by: string, on: boolean): string[] =>
  on ? (votes.includes(by) ? votes : [...votes, by]) : votes.filter((id) => id !== by)

/** Sets the votes about `target`; an empty list goes, so the record only holds live waits. */
const withContinue = (room: Room, target: string, list: string[]): Room => {
  const { [target]: _gone, ...rest } = room.votes.continue
  const votes: Votes = { ...room.votes, continue: list.length ? { ...rest, [target]: list } : rest }
  return { ...room, votes }
}

/** The vote to go on passed: the same as Continue without, and the wait (and its votes) is over. */
const goOnWithout = (room: Room, target: string, now: number): Room => withContinue(letGo(room, target, now), target, [])

export function voteSkip(room: Room, by: string, seq: number, on: boolean, now: number): Result {
  if (!findMember(room, by)) return fail('unknown-member')
  const voters = skipVoters(room)
  if (!room.voting || !voters.includes(by)) return fail('not-allowed')
  if (seq !== room.playback.seq) return fail('stale')
  const skip = toggled(room.votes.skip, by, on)
  const voted = { ...room, votes: { ...room.votes, skip } }
  // Moves on as Skip does; newSong clears the votes.
  return okResult(passes(skip, voters) ? nextSong(voted, now) : voted)
}

export function voteContinue(room: Room, by: string, target: string, on: boolean, now: number): Result {
  const t = findMember(room, target)
  if (!findMember(room, by) || !t) return fail('unknown-member')
  if (!room.voting) return fail('not-allowed')
  // The wait ended before the vote arrived.
  if (!waitedOn(t)) return fail('stale')
  const voters = continueVoters(room, target)
  if (!voters.includes(by)) return fail('not-allowed')
  const list = toggled(room.votes.continue[target] ?? [], by, on)
  return okResult(passes(list, voters) ? goOnWithout(room, target, now) : withContinue(room, target, list))
}

/**
 * Members came, went or changed, so votes may now pass, or be about a wait that's over. Returns the same room when
 * nothing changes, and does no work when nobody has voted.
 */
export function recount(room: Room, now: number): Room {
  if (!room.voting) return room
  let r = room
  for (const target of Object.keys(room.votes.continue)) {
    const t = findMember(r, target)
    if (!t || !waitedOn(t)) r = withContinue(r, target, [])
    else if (passes(r.votes.continue[target], continueVoters(r, target))) r = goOnWithout(r, target, now)
  }
  if (r.votes.skip.length > 0 && passes(r.votes.skip, skipVoters(r))) r = nextSong(r, now)
  return r
}
