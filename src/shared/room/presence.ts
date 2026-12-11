/** What the Discord status shows while in a listening room. */
import type { Messages } from '../i18n'
import { en } from '../i18n/en'
import { inviteUrl } from './links'
import type { JoinMode, QueueItem } from './types'

export interface PresenceButton {
  label: string
  url: string
}

/**
 * Invite-only rooms keep the usual single button: anyone who can see the profile would get the link. Accepted and public
 * rooms lead with Join room. The status link never carries the invite key.
 */
export function presenceButtons(room: { roomId: string; mode: JoinMode } | null, videoId: string, t: Messages['room'] = en.room): PresenceButton[] {
  const listen = { label: t.presence.listen, url: `https://music.youtube.com/watch?v=${videoId}` }
  if (!room || room.mode === 'invite') return [listen]
  return [{ label: t.presence.join, url: inviteUrl(room.roomId) }, listen]
}

/** In a room the status stays up through pauses and ads, so the Join button doesn't keep vanishing. */
export function presenceVisible(s: { playing: boolean; ad: boolean; showWhenPaused: boolean; inRoom: boolean }): boolean {
  if (s.inRoom) return true
  return !s.ad && (s.playing || s.showWhenPaused)
}

interface PlayerSong {
  videoId: string
  title: string
  artist: string
  album: string
  artwork: string
  playing: boolean
  ad: boolean
  position: number
  duration: number
}

export type PresenceSong = Omit<PlayerSong, 'ad'> & {
  /** In a room during an ad: the room's song stands still while everyone waits. */
  waiting: boolean
}

/**
 * The song for the status. In a room during an ad (or before the player has a song) the room's song stands in, so the
 * status and its Join button stay up; outside a room an ad shows nothing, as before. Someone listening on their own
 * (`solo`) shows what they hear; during their own ad there's nothing new, and the caller keeps the status it had.
 */
export function presenceSong(player: PlayerSong | null, room: { item: QueueItem | null; solo?: boolean } | null): PresenceSong | null {
  const ad = !!player?.ad
  if (room && !room.solo && (ad || !player?.videoId)) {
    const item = room.item
    if (!item) return null
    return { videoId: item.videoId, title: item.title, artist: item.artist, album: '', artwork: '', playing: false, position: 0, duration: 0, waiting: ad }
  }
  if (!player?.videoId || ad) return null
  const { ad: _ad, ...song } = player
  return { ...song, waiting: false }
}
