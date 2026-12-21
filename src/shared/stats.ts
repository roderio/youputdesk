/** Listening stats: adds up saved plays for the Stats panel and the recap card. Pure; days and months are local time. */
import type { Play } from './plays'

/** The last 7 days, the last 30, everything, or a calendar year. */
export type Period = 'week' | 'month' | 'all' | number

export const isPeriod = (v: unknown): v is Period =>
  v === 'week' || v === 'month' || v === 'all' || (typeof v === 'number' && Number.isInteger(v) && v >= 1970 && v <= 9999)

export interface SongStat {
  id: string
  title: string
  artist: string
  art: string
  plays: number
  seconds: number
}

export interface ArtistStat {
  name: string
  plays: number
  seconds: number
}

export interface Stats {
  period: Period
  plays: number
  seconds: number
  /** Different songs and artists. */
  songs: number
  artists: number
  topSongs: SongStat[]
  topArtists: ArtistStat[]
  /** Listening over time: one bar a day for the week and month, one a month otherwise. `at` is when each starts. */
  bars: { at: number; seconds: number }[]
  /** The calendar years there is history for, newest first; always includes this one. */
  years: number[]
  /** There is history, even if none of it is in this period. */
  any: boolean
}

const TOP = 10
const key = (s: string): string => s.trim().toLowerCase()

/** Where each bar starts, then where the last one ends. */
function edges(period: Period, now: number): number[] {
  const d = new Date(now)
  const [y, m, day] = [d.getFullYear(), d.getMonth(), d.getDate()]
  // Through the calendar rather than in steps of 24 hours, which daylight saving would shift.
  if (period === 'week' || period === 'month') {
    const days = period === 'week' ? 7 : 30
    return Array.from({ length: days + 1 }, (_, i) => new Date(y, m, day - days + 1 + i).getTime())
  }
  if (period === 'all') return Array.from({ length: 13 }, (_, i) => new Date(y, m - 11 + i, 1).getTime())
  return Array.from({ length: 13 }, (_, i) => new Date(period, i, 1).getTime())
}

const rank = <T extends { plays: number; seconds: number }>(all: Map<string, T>): T[] =>
  [...all.values()].sort((a, b) => b.plays - a.plays || b.seconds - a.seconds).slice(0, TOP)

/** `plays` in the order they were heard. */
export function summarize(plays: readonly Play[], period: Period, now: number): Stats {
  const at = edges(period, now)
  const bars = at.slice(0, -1).map((start) => ({ at: start, seconds: 0 }))
  const years = new Set([new Date(now).getFullYear()])
  const songs = new Map<string, SongStat>()
  const artists = new Map<string, ArtistStat>()
  let count = 0
  let seconds = 0

  for (const p of plays) {
    years.add(new Date(p.at).getFullYear())
    const inBars = p.at >= at[0] && p.at < at[at.length - 1]
    if (period !== 'all' && !inBars) continue
    count++
    seconds += p.seconds
    if (inBars) bars[at.findIndex((start) => start > p.at) - 1].seconds += p.seconds

    // The same song can have several videos (the album track, the music video), so songs go by name.
    const songKey = `${key(p.title)}\n${key(p.artist)}`
    const song = songs.get(songKey)
    songs.set(songKey, {
      id: p.id, title: p.title, artist: p.artist, art: p.art || song?.art || '',
      plays: (song?.plays ?? 0) + 1, seconds: (song?.seconds ?? 0) + p.seconds,
    })
    if (!p.artist) continue
    const artist = artists.get(key(p.artist))
    artists.set(key(p.artist), { name: p.artist, plays: (artist?.plays ?? 0) + 1, seconds: (artist?.seconds ?? 0) + p.seconds })
  }

  return {
    period, plays: count, seconds, songs: songs.size, artists: artists.size,
    topSongs: rank(songs), topArtists: rank(artists),
    bars, years: [...years].sort((a, b) => b - a), any: plays.length > 0,
  }
}
