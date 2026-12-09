/** What the Room tab offers each person, worked out from their view of the room. */
import type { PlayerState } from '../ipc'
import { can, findMember } from './members'
import type { RoomView } from './protocol'
import type { QueueItem } from './types'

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
export function canAddCurrent(player: PlayerState | null): { ok: true } | { ok: false; reason: string } {
  if (!player || !player.videoId) return { ok: false, reason: 'Play a song first' }
  if (player.ad) return { ok: false, reason: 'Wait for the ad to finish' }
  if (!VIDEO_ID.test(player.videoId)) return { ok: false, reason: "This can't be added to a room" }
  if (!(player.duration > 0)) return { ok: false, reason: "Live streams can't be added to a room" }
  return { ok: true }
}
