/**
 * Smooth transitions between songs: fade a song out over its last seconds, fade the next one in, and move on
 * early when a song has already gone silent. YouTube Music plays one song at a time, so songs never overlap;
 * this takes the hard edges and the dead air off the change instead.
 *
 * Everything here is a pure function of the player's position, so pausing, seeking and repeat just work.
 */

/** A song counts as silent this far below its usual level. */
const SILENCE_DB = 30
/** Readings this quiet say nothing about the song's usual level (silence, or a muted player). */
const FLOOR_DB = -80
/** How quickly the usual level follows the song and the volume, seconds. */
const LEVEL_TAU_S = 20
/** Silence only counts near the end: at most this long before it, and only in the last quarter of a song. */
const END_WINDOW_S = 20
/** How long a silence must last before we move on. */
export const SILENCE_HOLD_S = 1.5

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x))
const known = (duration: number): boolean => Number.isFinite(duration) && duration > 0
/** Gain follows the square of the fade's progress, which sounds even to the ear (a straight line drops late). */
const curve = (x: number): number => clamp01(x) ** 2

/** Volume factor (0–1) for this moment of the song. */
export function transitionGain({ position, duration, fadeSeconds, fadeInSeconds, fadingIn }: {
  position: number
  duration: number
  /** 0 turns the fade-out off. */
  fadeSeconds: number
  /** 0 starts the next song at full volume. */
  fadeInSeconds: number
  /** The song started because the one before it ended, so it fades in. */
  fadingIn: boolean
}): number {
  let gain = 1
  if (fadeSeconds > 0 && known(duration)) {
    // Short tracks (jingles, interludes) only fade over their last quarter.
    const fade = Math.min(fadeSeconds, duration / 4)
    gain = curve((duration - position) / fade)
  }
  if (fadingIn && fadeInSeconds > 0) gain = Math.min(gain, curve(position / fadeInSeconds))
  return gain
}

/** Whether the previous song led into the next one by itself (rather than being skipped from the middle). */
export function isAutoAdvance(prev: { position: number; duration: number } | null, fadeSeconds: number): boolean {
  return !!prev && known(prev.duration) && prev.position >= prev.duration - Math.max(0, fadeSeconds) - 2
}

/** Level of a block of samples, in dBFS. */
export function rmsDb(samples: Float32Array): number {
  let sum = 0
  for (const s of samples) sum += s * s
  return 10 * Math.log10(sum / Math.max(1, samples.length))
}

/**
 * Tells how long the music has been silent. Silence is measured against the song's usual level, which follows
 * the volume, so a quiet master or a low volume isn't mistaken for silence.
 */
export class SilenceWatch {
  private level: number | null = null
  private quietSince: number | null = null
  private lastT: number | null = null

  /** One level reading (dBFS) at time `t` (seconds). */
  update(db: number, t: number): void {
    const dt = this.lastT === null ? 0.1 : Math.max(0, t - this.lastT)
    this.lastT = t
    if (this.level !== null && db < this.level - SILENCE_DB) {
      this.quietSince ??= t
      return
    }
    this.quietSince = null
    if (db <= FLOOR_DB) return
    this.level = this.level === null ? db : this.level + (db - this.level) * (1 - Math.exp(-dt / LEVEL_TAU_S))
  }

  /** Seconds of unbroken silence up to `t`. */
  silentFor(t: number): number {
    return this.quietSince === null ? 0 : t - this.quietSince
  }

  /** Forget the current quiet stretch (new song, seek, pause), keeping the usual level. */
  reset(): void {
    this.quietSince = null
  }
}

/**
 * Whether to move on now: the song has gone silent near its end, and it isn't about to end by itself anyway. Never in a
 * listening room, where the room decides when a song ends and YouTube Music's own next song isn't the room's.
 */
export function shouldSkipSilence({ position, duration, silentFor, inRoom = false }: { position: number; duration: number; silentFor: number; inRoom?: boolean }): boolean {
  if (inRoom || !known(duration)) return false
  const remaining = duration - position
  return remaining <= Math.min(END_WINDOW_S, duration / 4) && remaining > 0.5 && silentFor >= SILENCE_HOLD_S
}
