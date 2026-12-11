/** What the Room tab offers each person, worked out from their view of the room. */
import type { Messages } from '../i18n'
import { en } from '../i18n/en'
import type { PlayerState } from '../ipc'
import { can, findMember } from './members'
import { continueVoters, needed, skipVoters } from './votes'
import type { RoomView } from './protocol'
import { MIN_VOTES, type QueueItem } from './types'

export type RowAction = 'remove' | 'moveUp' | 'moveDown'
export type MemberAction = 'makeOfficer' | 'removeOfficer' | 'kick'

export function rowActions(view: RoomView, you: string, item: QueueItem): RowAction[] {
  const out: RowAction[] = []
  if (item.addedBy === you || can(view, you, 'removeAny')) out.push('remove')
  if (can(view, you, 'control')) {
    const i = view.queue.findIndex((q) => q.uid === item.uid)
    if (i > 0) out.push('moveUp')
    if (i >= 0 && i < view.queue.length - 1) out.push('moveDown')
  }
  return out
}

export function memberActions(view: RoomView, you: string, target: string): MemberAction[] {
  const me = findMember(view, you)
  const them = findMember(view, target)
  if (!me || !them || me.id === them.id || them.role === 'host') return []
  if (me.role === 'host') return [them.role === 'officer' ? 'removeOfficer' : 'makeOfficer', 'kick']
  if (me.role === 'officer' && them.role === 'member') return ['kick']
  return []
}

const VIDEO_ID = /^[\w-]{11}$/

/** Whether "Add the song that's playing" can add it, and why not. */
export function canAddCurrent(player: PlayerState | null, t: Messages['room'] = en.room): { ok: true } | { ok: false; reason: string } {
  if (!player || !player.videoId) return { ok: false, reason: t.cantAdd.noSong }
  if (player.ad) return { ok: false, reason: t.cantAdd.ad }
  if (!VIDEO_ID.test(player.videoId)) return { ok: false, reason: t.cantAdd.notAddable }
  if (!(player.duration > 0)) return { ok: false, reason: t.cantAdd.live }
  return { ok: true }
}

/** Where a vote stands, from one member's side. */
export interface VoteState {
  count: number
  needed: number
  voted: boolean
}

/** Only votes from people who can still vote count: someone who left or went on their own no longer does. */
export function voteState(votes: string[], voters: string[], you: string): VoteState {
  return { count: votes.filter((id) => voters.includes(id)).length, needed: needed(voters.length), voted: votes.includes(you) }
}

/** The "Vote to skip" button's state, or null when you can skip directly, voting is off or you may not vote. */
export function skipVote(view: RoomView, you: string): VoteState | null {
  const voters = skipVoters(view)
  if (!view.voting || !view.playback.item || !voters.includes(you) || voters.length < MIN_VOTES) return null
  return voteState(view.votes.skip, voters, you)
}

/** The "Vote to go on" button's state for a member the room is waiting on, or null. */
export function continueVote(view: RoomView, you: string, target: string): VoteState | null {
  const voters = continueVoters(view, target)
  if (!view.voting || !voters.includes(you) || voters.length < MIN_VOTES) return null
  return voteState(view.votes.continue[target] ?? [], voters, you)
}

/**
 * Whose app keeps a silent room going with what YouTube Music plays next: the host, unless they're on their own or
 * dropped, then the longest-present member who's connected and in sync. Never someone on their own; null if nobody.
 */
export function fillerId(view: RoomView): string | null {
  const inSync = view.members.filter((m) => m.connected && !m.solo)
  const host = inSync.find((m) => m.role === 'host')
  if (host) return host.id
  return inSync.reduce<(typeof inSync)[number] | null>((a, m) => (!a || m.joinedAt < a.joinedAt ? m : a), null)?.id ?? null
}
