import { describe, expect, it } from 'vitest'
import type { PlayerState } from '../src/shared/ipc'
import { parsePlay, PlayTracker, type Play } from '../src/shared/plays'

const T0 = new Date(2026, 11, 22, 12).getTime()

const state = (patch: Partial<PlayerState> = {}): PlayerState => ({
  videoId: 'aaaaaaaaaaa', title: 'Freedom', artist: 'Wham!', album: 'Make It Big', artwork: 'https://i.ytimg.com/a.jpg',
  duration: 200, position: 0, playing: true, volume: 50, liked: 'none', shuffle: null, repeat: 'none', ad: false, ...patch,
})

/** A player whose clock and position run second by second. */
function rig() {
  const done: Play[] = []
  const tracker = new PlayTracker((p) => done.push(p))
  let now = T0
  const feed = (patch: Partial<PlayerState>) => tracker.update(state(patch), now)
  /** Plays from `from` for `seconds`, reporting once a second. */
  const play = (seconds: number, from = 0, patch: Partial<PlayerState> = {}) => {
    feed({ ...patch, position: from })
    for (let i = 1; i <= seconds; i++) {
      now += 1000
      feed({ ...patch, position: from + i })
    }
  }
  return { done, tracker, feed, play, wait: (s: number) => (now += s * 1000) }
}

describe('PlayTracker', () => {
  it('records a song once the next one starts, with when it began and how long it was heard', () => {
    const r = rig()
    r.play(100)
    expect(r.done).toEqual([])
    r.feed({ videoId: 'bbbbbbbbbbb', title: 'Bad' })
    expect(r.done).toEqual([{ at: T0, id: 'aaaaaaaaaaa', title: 'Freedom', artist: 'Wham!', album: 'Make It Big', art: 'https://i.ytimg.com/a.jpg', seconds: 100 }])
  })

  it('leaves out songs skipped before 30 seconds', () => {
    const r = rig()
    r.play(29)
    r.feed({ videoId: 'bbbbbbbbbbb' })
    expect(r.done).toEqual([])
  })

  it('counts a short song at half its length', () => {
    const r = rig()
    r.play(21, 0, { duration: 40 })
    r.tracker.flush()
    expect(r.done).toHaveLength(1)
  })

  it('counts each time round when a song repeats', () => {
    const r = rig()
    r.play(200)
    r.play(200)
    r.tracker.flush()
    expect(r.done.map((p) => p.seconds)).toEqual([200, 200])
  })

  it('counts a repeat after the silent ending was skipped', () => {
    const r = rig()
    r.play(185)
    r.play(50)
    r.tracker.flush()
    expect(r.done).toHaveLength(2)
  })

  it('stays one play when someone goes back to the start halfway', () => {
    const r = rig()
    r.play(60)
    r.play(60)
    r.tracker.flush()
    expect(r.done).toHaveLength(1)
    expect(r.done[0].seconds).toBeCloseTo(120, -1)
  })

  it('does not count jumping ahead as listening', () => {
    const r = rig()
    r.play(10)
    r.play(5, 150)
    r.tracker.flush()
    expect(r.done).toEqual([])
  })

  it('does not count time paused, or time the PC slept', () => {
    const r = rig()
    r.play(40)
    r.feed({ position: 40, playing: false })
    r.wait(3600)
    r.play(40, 40)
    r.wait(3600)
    r.play(20, 80)
    r.tracker.flush()
    expect(r.done).toHaveLength(1)
    expect(r.done[0].seconds).toBeGreaterThanOrEqual(99)
    expect(r.done[0].seconds).toBeLessThanOrEqual(104)
  })

  it('does not count ads, even when they already name the next song', () => {
    const r = rig()
    r.play(60)
    r.play(60, 0, { videoId: 'bbbbbbbbbbb', ad: true })
    expect(r.done).toEqual([])
    r.play(5, 0, { videoId: 'bbbbbbbbbbb' })
    r.tracker.flush()
    expect(r.done.map((p) => [p.id, p.seconds])).toEqual([['aaaaaaaaaaa', 60]])
  })

  it('keeps the fuller details when they arrive late', () => {
    const r = rig()
    r.play(5, 0, { album: '', artwork: '' })
    r.play(40, 5)
    r.tracker.flush()
    expect(r.done[0]).toMatchObject({ album: 'Make It Big', art: 'https://i.ytimg.com/a.jpg' })
  })

  it('gives the song playing now without ending it, and flushes only once', () => {
    const r = rig()
    r.play(40)
    expect(r.tracker.current()?.seconds).toBe(40)
    expect(r.done).toEqual([])
    r.tracker.flush()
    r.tracker.flush()
    expect(r.done).toHaveLength(1)
    expect(r.tracker.current()).toBeNull()
  })

  it('forgets the song playing when dropped', () => {
    const r = rig()
    r.play(40)
    r.tracker.drop()
    r.tracker.flush()
    expect(r.done).toEqual([])
  })
})

describe('parsePlay', () => {
  const good: Play = { at: T0, id: 'aaaaaaaaaaa', title: 'Freedom', artist: 'Wham!', album: '', art: '', seconds: 60 }
  it('reads back a saved line', () => expect(parsePlay(JSON.stringify(good))).toEqual(good))
  it.each(['', '{"at":1', 'null', '[]', '{"at":"x","id":"a","title":"t","seconds":5}', JSON.stringify({ ...good, seconds: -4 })])(
    'skips a damaged line: %s', (line) => expect(parsePlay(line)).toBeNull())
})
