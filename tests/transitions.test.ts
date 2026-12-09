import { describe, expect, it } from 'vitest'
import { SilenceWatch, isAutoAdvance, rmsDb, shouldSkipSilence, transitionGain } from '../src/shared/transitions'

describe('transitionGain', () => {
  const song = { duration: 200, fadeSeconds: 4, fadeInSeconds: 1, fadingIn: false }

  it('leaves the middle of a song alone', () => {
    expect(transitionGain({ ...song, position: 100 })).toBe(1)
  })
  it('fades out over the last seconds, reaching silence at the end', () => {
    const at = (position: number) => transitionGain({ ...song, position })
    expect(at(196)).toBe(1)
    expect(at(197)).toBeLessThan(1)
    expect(at(199)).toBeLessThan(at(198))
    expect(at(200)).toBe(0)
  })
  it('fades a new song in from silence after an automatic change', () => {
    const at = (position: number) => transitionGain({ ...song, fadingIn: true, position })
    expect(at(0)).toBe(0)
    expect(at(0.5)).toBeGreaterThan(0)
    expect(at(0.5)).toBeLessThan(1)
    expect(at(1)).toBe(1)
  })
  it('follows the chosen fade-in length', () => {
    const at = (position: number, fadeInSeconds: number) => transitionGain({ ...song, fadingIn: true, fadeInSeconds, position })
    expect(at(1, 4)).toBeLessThan(at(2, 4))
    expect(at(4, 4)).toBe(1)
    // 0 starts the next song at full volume.
    expect(at(0, 0)).toBe(1)
  })
  it('does nothing when the fade is off or the duration is unknown', () => {
    expect(transitionGain({ ...song, fadeSeconds: 0, position: 199.5 })).toBe(1)
    expect(transitionGain({ ...song, duration: 0, position: 5 })).toBe(1)
    expect(transitionGain({ ...song, duration: NaN, position: 5 })).toBe(1)
    expect(transitionGain({ ...song, duration: Infinity, position: 5 })).toBe(1)
  })
  it('keeps very short tracks audible', () => {
    // A 3-second sound with a 4-second fade never reaches full volume, but it isn't silenced either.
    expect(transitionGain({ ...song, duration: 3, position: 1 })).toBeGreaterThan(0)
  })
})

describe('isAutoAdvance', () => {
  it('counts a song that played into its fade as finishing on its own', () => {
    expect(isAutoAdvance({ position: 198.5, duration: 200 }, 4)).toBe(true)
  })
  it('treats a skip from the middle as manual', () => {
    expect(isAutoAdvance({ position: 80, duration: 200 }, 4)).toBe(false)
  })
  it('treats an unknown previous track as manual', () => {
    expect(isAutoAdvance({ position: 0, duration: 0 }, 4)).toBe(false)
    expect(isAutoAdvance(null, 4)).toBe(false)
  })
})

describe('rmsDb', () => {
  it('measures full-scale and silent signals', () => {
    expect(rmsDb(new Float32Array([1, -1, 1, -1]))).toBeCloseTo(0)
    expect(rmsDb(new Float32Array(8))).toBe(-Infinity)
    expect(rmsDb(new Float32Array([0.1, -0.1]))).toBeCloseTo(-20)
  })
})

describe('SilenceWatch', () => {
  /** Feeds `seconds` of a level at 10 readings per second. */
  const feed = (w: SilenceWatch, db: number, seconds: number, from: number): number => {
    let t = from
    for (let i = 0; i < seconds * 10; i++) w.update(db, (t += 0.1))
    return t
  }

  it('reports how long a song has been quiet compared with its usual level', () => {
    const w = new SilenceWatch()
    let t = feed(w, -18, 30, 0)
    expect(w.silentFor(t)).toBe(0)
    t = feed(w, -60, 2, t)
    expect(w.silentFor(t)).toBeGreaterThanOrEqual(1.8)
  })
  it('does not call a quiet passage silent', () => {
    const w = new SilenceWatch()
    let t = feed(w, -18, 30, 0)
    t = feed(w, -35, 3, t)
    expect(w.silentFor(t)).toBe(0)
  })
  it('starts over when sound comes back', () => {
    const w = new SilenceWatch()
    let t = feed(w, -18, 30, 0)
    t = feed(w, -70, 1, t)
    t = feed(w, -18, 0.2, t)
    expect(w.silentFor(t)).toBe(0)
  })
  it('never calls anything silent while muted or before it has heard the song', () => {
    const w = new SilenceWatch()
    const t = feed(w, -Infinity, 10, 0)
    expect(w.silentFor(t)).toBe(0)
  })
  it('follows a lower volume instead of mistaking it for silence', () => {
    const w = new SilenceWatch()
    let t = feed(w, -18, 30, 0)
    // The user turns the volume down by 25 dB; after a while that's the new normal.
    t = feed(w, -43, 60, t)
    expect(w.silentFor(t)).toBe(0)
  })
  it('forgets the quiet stretch on reset (new song, seek, pause)', () => {
    const w = new SilenceWatch()
    let t = feed(w, -18, 30, 0)
    t = feed(w, -70, 2, t)
    w.reset()
    expect(w.silentFor(t)).toBe(0)
  })
})

describe('shouldSkipSilence', () => {
  it("never skips in a listening room: the room decides when a song ends, and YouTube Music's next song isn't the room's", () => {
    expect(shouldSkipSilence({ position: 232, duration: 240, silentFor: 5, inRoom: true })).toBe(false)
    expect(shouldSkipSilence({ position: 232, duration: 240, silentFor: 5, inRoom: false })).toBe(true)
  })

  const base = { duration: 240, silentFor: 2 }

  it('skips a silent ending', () => {
    expect(shouldSkipSilence({ ...base, position: 232 })).toBe(true)
  })
  it('never skips quiet moments before the end', () => {
    expect(shouldSkipSilence({ ...base, position: 120 })).toBe(false)
  })
  it('waits for the silence to last', () => {
    expect(shouldSkipSilence({ ...base, position: 232, silentFor: 0.5 })).toBe(false)
  })
  it('leaves the last moment to the song itself', () => {
    expect(shouldSkipSilence({ ...base, position: 239.8 })).toBe(false)
  })
  it('only listens to the last quarter of short tracks', () => {
    expect(shouldSkipSilence({ ...base, duration: 40, position: 25 })).toBe(false)
    expect(shouldSkipSilence({ ...base, duration: 40, position: 32 })).toBe(true)
  })
  it('ignores tracks without a known length', () => {
    expect(shouldSkipSilence({ ...base, duration: Infinity, position: 1000 })).toBe(false)
    expect(shouldSkipSilence({ ...base, duration: 0, position: 0 })).toBe(false)
  })
})
