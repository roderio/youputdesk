/**
 * Smooth transitions: fades songs out at their end and in after an automatic change, and moves on as soon as a
 * song has gone silent near its end. Reads the <video> element directly, ten times a second; the fades follow
 * the song's position, so pausing and seeking need no special handling.
 */
import { isAutoAdvance, SilenceWatch, shouldSkipSilence, transitionGain } from '../shared/transitions'
import { audio } from './audio'
import { playerCommand, readToggles } from './page'
import { inRoom } from './room'
import { getState } from './store'

const TICK_MS = 100
/** After skipping a silent ending, stay quiet this long at most while the next song loads. */
const SWITCH_HOLD_MS = 4000

interface Reading {
  position: number
  duration: number
}

export function setupTransitions(): void {
  const watch = new SilenceWatch()
  let track = ''
  let last: Reading | null = null
  let fadingIn = false
  let skipped = false
  /** We asked for the next song; keep quiet until it starts (or until this time passes). */
  let holdUntil = 0

  setInterval(() => {
    const engine = audio.engine
    const video = engine?.attached
    if (!engine || !video) return
    const { smoothTransitions, fadeSeconds, fadeInSeconds, skipSilence } = getState().settings.playback
    if (!smoothTransitions && !skipSilence) {
      engine.setFade(1)
      holdUntil = 0
      return
    }

    const position = video.currentTime
    const duration = video.duration
    // While the next song loads YouTube Music has no length for it: keep the gain where it is (silent after a
    // fade-out) so the first moment of the next song can't blast out before its fade-in begins.
    if (!Number.isFinite(duration) || duration <= 0) return

    // A new song, or the same one starting over (repeat one).
    const id = `${video.currentSrc}|${Math.round(duration)}`
    const restarted = id !== track || (!!last && position < 2 && position + 1 < last.position)
    if (restarted) {
      const wasAuto = holdUntil > 0 || isAutoAdvance(last, fadeSeconds)
      track = id
      fadingIn = smoothTransitions && wasAuto
      skipped = false
      holdUntil = 0
      watch.reset()
    }
    last = { position, duration }

    const now = performance.now()
    if (holdUntil > now) return
    holdUntil = 0
    engine.setFade(transitionGain({ position, duration, fadeSeconds: smoothTransitions ? fadeSeconds : 0, fadeInSeconds, fadingIn }))
    if (fadingIn && position > fadeInSeconds + 1) fadingIn = false

    const listening = skipSilence && !skipped && !getState().ad.active && !video.paused && !video.seeking && !video.muted && video.volume > 0
    if (!listening) {
      watch.reset()
      return
    }
    // The player's volume is applied before our meter: take it back out, so turning it down isn't silence.
    watch.update(engine.level() - 20 * Math.log10(video.volume), now / 1000)
    if (!shouldSkipSilence({ position, duration, silentFor: watch.silentFor(now / 1000), inRoom: inRoom() })) return

    skipped = true
    // It's silent already; staying silent until the next song starts keeps that song from starting at full volume.
    engine.setFade(0)
    holdUntil = now + SWITCH_HOLD_MS
    if (readToggles().repeat === 'one') playerCommand('seekTo', 0)
    else playerCommand('next')
  }, TICK_MS)
}
