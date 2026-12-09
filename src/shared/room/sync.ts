/**
 * Keeping one player in step with the room. syncStep looks at what this player is doing and what the room says
 * should be happening, and names the one thing to do next. The caller does it, then asks again. Pure.
 */
import type { Away } from './gate'
import { positionAt } from './playback'
import type { RoomView } from './protocol'
import { DRIFT_S } from './types'

/** What this player is doing. `ad` is true while YouTube Music is showing this person an ad. */
export interface SyncLocal {
  videoId: string
  position: number
  playing: boolean
  ad: boolean
}

export interface SyncOpts {
  /** This person paused on their own or is listening to something else; the room plays on without them. */
  away: Away
  /** This person can't play the room's song and sits it out. */
  sittingOut: boolean
  /** The last song (`seq`) this player reported loaded and ended for, so each goes out once. */
  reported: { loaded: number; ended: number }
}

export type SyncAction =
  | { do: 'none' }
  | { do: 'load'; videoId: string }
  | { do: 'seek'; position: number }
  | { do: 'play' }
  | { do: 'pause' }
  | { do: 'report'; message: 'loaded' | 'ended' }

const NONE: SyncAction = { do: 'none' }
/** A song this close to its end counts as finished. */
const END_S = 0.5

/** `serverNow` is relay time: Date.now() plus this PC's offset from the relay clock. */
export function syncStep(local: SyncLocal | null, view: RoomView, serverNow: number, opts: SyncOpts): SyncAction {
  const pb = view.playback
  if (pb.item === null) return NONE
  const held = pb.held || (pb.loadHoldUntil !== null && serverNow < pb.loadHoldUntil)
  const target = positionAt(pb, serverNow)
  const end = pb.item.duration - END_S
  const clockOver = !held && target >= end && opts.reported.ended !== pb.seq

  if (local?.ad) return NONE
  // Sitting out or away: hands off the player, but still say when the room's song is over, in case nobody else is
  // playing it.
  if (opts.sittingOut || opts.away) {
    if (clockOver) return { do: 'report', message: 'ended' }
    // Away: don't make the room wait for this player to load each new song.
    if (opts.away && opts.reported.loaded !== pb.seq) return { do: 'report', message: 'loaded' }
    return NONE
  }
  if (local === null || local.videoId !== pb.item.videoId) return { do: 'load', videoId: pb.item.videoId }

  const drifted = Math.abs(local.position - target) > DRIFT_S

  if (held && local.playing) return { do: 'pause' }
  if (opts.reported.loaded !== pb.seq) return { do: 'report', message: 'loaded' }
  if (held) return drifted ? { do: 'seek', position: target } : NONE

  if (clockOver || (!drifted && local.position >= end && opts.reported.ended !== pb.seq)) return { do: 'report', message: 'ended' }
  if (drifted) return { do: 'seek', position: target }
  if (pb.playing !== local.playing) return { do: pb.playing ? 'play' : 'pause' }
  return NONE
}

/** How long after a click on a song in the page a change of song counts as that click's. */
export const SONG_CLICK_MS = 4_000

export interface PageStartInput {
  /** Since the person last clicked something that starts a song. */
  clickAgoMs: number
  /** What the player shows; null while a new song is still loading. */
  playerVideo: string | null
  roomVideo: string
  ad: boolean
}

/** After a personal pause, whether the player has since moved to a song of its own: from then on you're on your own. */
export function startedOwn(i: { away: Away; prevVideo: string | null; nowVideo: string | null; roomVideo: string | null }): boolean {
  return i.away === 'paused' && i.nowVideo !== null && i.nowVideo !== i.prevVideo && i.nowVideo !== i.roomVideo
}

/**
 * Whether the person just started a song from the page: a recent click, then the player moved off the room's song,
 * went blank while loading another, or began an ad that YouTube Music plays before the clicked song.
 */
export function pageStartBegins(i: PageStartInput): boolean {
  if (i.clickAgoMs > SONG_CLICK_MS) return false
  return i.ad || i.playerVideo === null || i.playerVideo !== i.roomVideo
}
