/**
 * Audio engine. YouTube's <video> element is routed through Web Audio:
 *
 *   source → preamp → 10 × EQ band → bass shelf → [loudness compressor → makeup] → limiter → fader → analyser → speakers
 *                                                                                           ↘ meter
 *
 * When the EQ is off the chain is skipped (source → fader → analyser → speakers) so audio is untouched.
 * The limiter only acts near 0 dBFS, so boosting bands can't clip. The fader does the fades between songs
 * (see transitions.ts); the meter listens before it, so it hears the song rather than our fade.
 */
import { BANDS } from '../shared/eq'
import type { Settings } from '../shared/settings'
import { rmsDb } from '../shared/transitions'

const SMOOTHING = 0.03 // seconds; avoids zipper noise/clicks when sliders move
const dbToGain = (db: number): number => 10 ** (db / 20)

export class AudioEngine {
  readonly ctx = new AudioContext({ latencyHint: 'playback' })
  private element: HTMLMediaElement | null = null
  private source: MediaElementAudioSourceNode | null = null
  private readonly preamp = this.ctx.createGain()
  private readonly bands = BANDS.map((freq, i) => {
    const f = this.ctx.createBiquadFilter()
    f.type = i === 0 ? 'lowshelf' : i === BANDS.length - 1 ? 'highshelf' : 'peaking'
    f.frequency.value = freq
    f.Q.value = 1.1
    return f
  })
  private readonly bass = Object.assign(this.ctx.createBiquadFilter(), { type: 'lowshelf' as BiquadFilterType })
  private readonly leveller = this.ctx.createDynamicsCompressor()
  private readonly makeup = this.ctx.createGain()
  private readonly limiter = this.ctx.createDynamicsCompressor()
  private readonly fader = this.ctx.createGain()
  private readonly meter = this.ctx.createAnalyser()
  private readonly samples: Float32Array<ArrayBuffer>
  private fade = 1
  readonly analyser = this.ctx.createAnalyser()
  private routed: { enabled: boolean; normalize: boolean } | null = null

  constructor() {
    this.bass.frequency.value = 90
    // Slow, gentle compression evens out loud and quiet tracks.
    this.leveller.threshold.value = -24
    this.leveller.knee.value = 12
    this.leveller.ratio.value = 3
    this.leveller.attack.value = 0.05
    this.leveller.release.value = 0.4
    this.makeup.gain.value = dbToGain(6)
    // Brick-wall-ish limiter just under full scale.
    this.limiter.threshold.value = -1
    this.limiter.knee.value = 0
    this.limiter.ratio.value = 20
    this.limiter.attack.value = 0.002
    this.limiter.release.value = 0.1
    this.analyser.fftSize = 256
    this.analyser.smoothingTimeConstant = 0.75
    // About 40 ms of audio per reading.
    this.meter.fftSize = 2048
    this.samples = new Float32Array(this.meter.fftSize)
  }

  /** Fade the output to `gain` (0–1). The tiny glide keeps steps from clicking. */
  setFade(gain: number): void {
    if (Math.abs(gain - this.fade) < 0.002) return
    this.fade = gain
    this.fader.gain.setTargetAtTime(gain, this.ctx.currentTime, SMOOTHING)
  }

  /** The music's level right now, in dBFS, before our fade. */
  level(): number {
    this.meter.getFloatTimeDomainData(this.samples)
    return rmsDb(this.samples)
  }

  /** Hook a media element. Safe to call repeatedly; YTM sometimes swaps its <video>. */
  attach(element: HTMLMediaElement): void {
    if (element === this.element) return
    this.source?.disconnect()
    this.element = element
    this.source = this.ctx.createMediaElementSource(element)
    this.routed = null
    element.addEventListener('play', () => this.resume())
    this.resume()
  }

  get attached(): HTMLMediaElement | null {
    return this.element
  }

  resume(): void {
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
  }

  apply(eq: Settings['eq']): void {
    const t = this.ctx.currentTime
    this.preamp.gain.setTargetAtTime(dbToGain(eq.preamp), t, SMOOTHING)
    this.bands.forEach((f, i) => f.gain.setTargetAtTime(eq.bands[i] ?? 0, t, SMOOTHING))
    this.bass.gain.setTargetAtTime(eq.bass, t, SMOOTHING)
    this.route(eq.enabled, eq.normalize)
  }

  private route(enabled: boolean, normalize: boolean): void {
    if (!this.source) return
    if (this.routed?.enabled === enabled && this.routed.normalize === normalize) return
    this.routed = { enabled, normalize }

    const nodes: AudioNode[] = [this.source, this.preamp, ...this.bands, this.bass, this.leveller, this.makeup, this.limiter, this.fader, this.analyser]
    for (const n of nodes) n.disconnect()

    const chain: AudioNode[] = enabled
      ? [this.source, this.preamp, ...this.bands, this.bass, ...(normalize ? [this.leveller, this.makeup] : []), this.limiter, this.fader, this.analyser]
      : [this.source, this.fader, this.analyser]
    for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1])
    chain[chain.length - 3].connect(this.meter)
    this.analyser.connect(this.ctx.destination)
  }
}

/** The running engine (created once the page has a <video>), for the visualizer. */
export const audio: { engine: AudioEngine | null } = { engine: null }
