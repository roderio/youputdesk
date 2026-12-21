import { describe, expect, it } from 'vitest'
import type { Play } from '../src/shared/plays'
import { isPeriod, summarize } from '../src/shared/stats'

const NOW = new Date(2026, 11, 22, 15).getTime()
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const play = (when: number, title: string, artist = 'Wham!', seconds = 180, extra: Partial<Play> = {}): Play =>
  ({ at: when, id: `id-${title}`, title, artist, album: '', art: '', seconds, ...extra })

describe('summarize', () => {
  it('adds up plays, time, songs and artists', () => {
    const s = summarize([play(at(2026, 12, 22), 'A'), play(at(2026, 12, 21), 'A'), play(at(2026, 12, 20), 'B', 'Queen', 60)], 'week', NOW)
    expect(s).toMatchObject({ plays: 3, seconds: 420, songs: 2, artists: 2 })
    expect(s.topSongs.map((x) => [x.title, x.plays])).toEqual([['A', 2], ['B', 1]])
    expect(s.topArtists.map((x) => [x.name, x.plays, x.seconds])).toEqual([['Wham!', 2, 360], ['Queen', 1, 60]])
  })

  it('covers the last 7 days, today included, from midnight', () => {
    const s = summarize([play(at(2026, 12, 16, 0), 'in'), play(at(2026, 12, 15, 23), 'out')], 'week', NOW)
    expect(s.topSongs.map((x) => x.title)).toEqual(['in'])
    expect(s.bars).toHaveLength(7)
    expect(s.bars[0].seconds).toBe(180)
  })

  it('covers the last 30 days with a bar for each', () => {
    const s = summarize([play(at(2026, 11, 23), 'in'), play(at(2026, 11, 22), 'out')], 'month', NOW)
    expect(s.plays).toBe(1)
    expect(s.bars).toHaveLength(30)
  })

  it('covers a calendar year with a bar for each month, and lists the years there are', () => {
    const s = summarize([play(at(2025, 3, 2), 'old'), play(at(2026, 1, 1, 0), 'new')], 2025, NOW)
    expect(s.topSongs.map((x) => x.title)).toEqual(['old'])
    expect(s.bars).toHaveLength(12)
    expect(s.bars[2].seconds).toBe(180)
    expect(s.years).toEqual([2026, 2025])
  })

  it('covers everything for all time, with a bar for each of the last 12 months', () => {
    const s = summarize([play(at(2020, 1, 1), 'old'), play(at(2026, 12, 1), 'new')], 'all', NOW)
    expect(s.plays).toBe(2)
    expect(s.bars).toHaveLength(12)
    expect(new Date(s.bars[0].at).getMonth()).toBe(0)
    expect(s.bars[11].seconds).toBe(180)
  })

  it('treats the same song from two videos as one, ignoring case', () => {
    const s = summarize([play(at(2026, 12, 21), 'Freedom'), play(at(2026, 12, 22), 'FREEDOM', 'wham!', 100, { id: 'other', art: 'x' })], 'week', NOW)
    expect(s.topSongs).toHaveLength(1)
    // The newest play's video and cover are the ones shown.
    expect(s.topSongs[0]).toMatchObject({ plays: 2, id: 'other', art: 'x' })
    expect(s.artists).toBe(1)
  })

  it('puts the longer-heard first when plays are equal, and keeps ten', () => {
    const plays = Array.from({ length: 12 }, (_, i) => play(at(2026, 12, 22), `S${i}`, `Artist ${i}`, 60 + i))
    const s = summarize(plays, 'week', NOW)
    expect(s.topSongs).toHaveLength(10)
    expect(s.topSongs[0].title).toBe('S11')
    expect(s.topArtists).toHaveLength(10)
  })

  it('does not rank songs without an artist as an artist', () => {
    expect(summarize([play(at(2026, 12, 22), 'A', '')], 'week', NOW)).toMatchObject({ artists: 0, topArtists: [], songs: 1 })
  })

  it('is empty, with this year still offered, when nothing was played', () => {
    expect(summarize([], 'week', NOW)).toMatchObject({ plays: 0, seconds: 0, topSongs: [], years: [2026], any: false })
  })

  it('says there is history even when the period has none', () => {
    expect(summarize([play(at(2020, 1, 1), 'old')], 'week', NOW)).toMatchObject({ plays: 0, any: true })
  })
})

describe('isPeriod', () => {
  it.each(['week', 'month', 'all', 2026])('takes %s', (p) => expect(isPeriod(p)).toBe(true))
  it.each(['year', '', null, NaN, 1.5, -1, 99999, {}])('refuses %s', (p) => expect(isPeriod(p)).toBe(false))
})
