/**
 * Listening stats: works out from the player's state what was listened to, and for how long. A play is one time through
 * a song, and counts once 30 seconds of it (or half of a shorter song) were heard. Pure: the caller passes the time.
 */
import type { PlayerState } from './ipc'

/** One play, as saved. */
export interface Play {
  /** When it started, ms since 1970. */
  at: number
  /** YouTube video ID. */
  id: string
  title: string
  artist: string
  album: string
  /** Cover URL. */
  art: string
  /** Seconds heard: not paused time, ads, or parts jumped over. */
  seconds: number
}

const MIN_SECONDS = 30
/** Going back to the first seconds from this far through is hearing it again; from earlier, it's the same play. */
const NEARLY_OVER = 0.8
const START_S = 10
/** States arrive about once a second. The song may move a little more than the clock did between two of them. */
const SLACK_S = 1.5
/** After a jump, how much of the time since the last state can have been listening. */
const MAX_JUMP_GAP_S = 2

export class PlayTracker {
  private play: (Play & { duration: number }) | null = null
  /** The last state that was playing, to measure from; null after a pause or an ad. */
  private last: { now: number; position: number } | null = null
  /** How far the song last was, playing or not. */
  private position = 0

  constructor(private readonly done: (play: Play) => void) {}

  update(s: PlayerState, now: number): void {
    // During an ad the state may already name the next song, and none of it is listening.
    if (s.ad || !s.videoId) {
      this.last = null
      return
    }
    const again = this.play !== null && this.play.duration > 0 && this.position >= this.play.duration * NEARLY_OVER && s.position <= START_S
    if (this.play?.id !== s.videoId || again) {
      this.flush()
      // Loaded but not started yet: the play begins when the sound does.
      if (!s.playing) return
      this.play = { at: now, id: s.videoId, title: '', artist: '', album: '', art: '', seconds: 0, duration: 0 }
    }
    const play = this.play!
    // The page fills some of these in a moment after the song starts.
    play.title = s.title || play.title
    play.artist = s.artist || play.artist
    play.album = s.album || play.album
    play.art = s.artwork || play.art
    play.duration = s.duration || play.duration

    if (this.last) {
      const passed = Math.max(0, (now - this.last.now) / 1000)
      const moved = s.position - this.last.position
      // Usually the song's own movement, which stands still while the PC sleeps. After a jump it says nothing.
      play.seconds += moved >= 0 && moved <= passed + SLACK_S ? moved : Math.min(passed, MAX_JUMP_GAP_S)
    }
    this.last = s.playing ? { now, position: s.position } : null
    this.position = s.position
  }

  /** The song playing now, if it counts already. */
  current(): Play | null {
    const p = this.play
    if (!p || !p.title || p.seconds < Math.min(MIN_SECONDS, p.duration > 0 ? p.duration / 2 : MIN_SECONDS)) return null
    const { duration: _, ...play } = p
    return { ...play, seconds: Math.round(p.seconds) }
  }

  /** Ends the song playing now, handing it over if it counts. */
  flush(): void {
    const play = this.current()
    this.drop()
    if (play) this.done(play)
  }

  /** Forgets the song playing now. */
  drop(): void {
    this.play = null
    this.last = null
    this.position = 0
  }
}

/** A saved line, or null if it's damaged. */
export function parsePlay(line: string): Play | null {
  try {
    const v = JSON.parse(line) as Record<string, unknown> | null
    if (!v || typeof v.at !== 'number' || typeof v.id !== 'string' || typeof v.title !== 'string') return null
    if (typeof v.seconds !== 'number' || !(v.seconds > 0)) return null
    const str = (x: unknown): string => (typeof x === 'string' ? x : '')
    return { at: v.at, id: v.id, title: v.title, artist: str(v.artist), album: str(v.album), art: str(v.art), seconds: v.seconds }
  } catch {
    return null
  }
}
