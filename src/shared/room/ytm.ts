/**
 * Reads YouTube Music's data API (innertube) responses, and its Up next list, into songs for the room's queue. Pure,
 * and tested on saved responses. YouTube Music can change these shapes at any time, so every path is optional: an
 * entry that doesn't fit is skipped, and a response that doesn't fit at all is null.
 */
import type { NewItem } from './types'

export interface PlaylistPage {
  /** The playlist's name, from the first page's header. Null on later pages, and for albums, which have no header. */
  title: string | null
  items: NewItem[]
  /** Token for the next page, or null at the end. The caller stops as soon as it has enough songs. */
  continuation: string | null
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null)
const arr = (v: unknown): unknown[] | null => (Array.isArray(v) ? v : null)
/** Walks a path of keys and array indexes, giving up quietly at the first gap. */
const at = (v: unknown, ...path: (string | number)[]): unknown => {
  let cur = v
  for (const k of path) {
    if (typeof k === 'number') cur = arr(cur)?.[k]
    else cur = obj(cur)?.[k]
    if (cur === undefined || cur === null) return undefined
  }
  return cur
}
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)

const VIDEO_ID = /^[\w-]{11}$/
const MAX_SECONDS = 43_200
const MAX_TEXT = 200

/** Trimmed and cut to what the room accepts, without splitting an emoji in half. */
function fit(s: string): string {
  let t = s.trim()
  if (t.length > MAX_TEXT) {
    t = t.slice(0, MAX_TEXT)
    if (/[\uD800-\uDBFF]$/.test(t)) t = t.slice(0, -1)
    t = t.trim()
  }
  return t
}

/** A `runs` text's runs as strings, or [] when it isn't one. */
const runs = (text: unknown): string[] => (arr(at(text, 'runs')) ?? []).map((r) => str(at(r, 'text')) ?? '')

/** "3:07" or "1:32:15" in seconds; null for anything else, or 0, or too long for the room. */
function clockSeconds(s: string | null): number | null {
  if (s === null || !/^\d+(:\d{1,2}){1,2}$/.test(s.trim())) return null
  const secs = s.trim().split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
  return secs > 0 && secs <= MAX_SECONDS ? secs : null
}

function song(videoId: unknown, title: string, artist: string, duration: number | null): NewItem | null {
  if (typeof videoId !== 'string' || !VIDEO_ID.test(videoId) || duration === null) return null
  const t = fit(title)
  return t ? { videoId, title: t, artist: fit(artist), duration } : null
}

/** One row of a playlist or album. Unavailable songs have no videoId; live ones have no length. */
function row(entry: unknown): NewItem | null {
  const r = at(entry, 'musicResponsiveListItemRenderer')
  const flex = arr(at(r, 'flexColumns'))
  if (!flex) return null
  const column = (i: number) => at(flex[i], 'musicResponsiveListItemFlexColumnRenderer', 'text')
  const titleText = column(0)
  const videoId = at(r, 'playlistItemData', 'videoId') ?? at(titleText, 'runs', 0, 'navigationEndpoint', 'watchEndpoint', 'videoId')
  // Artists come first in the second column; anything after a " • " is views or an album.
  const byline = runs(column(1))
  const dot = byline.findIndex((t) => t.trim() === '•')
  const artist = (dot === -1 ? byline : byline.slice(0, dot)).join('')
  const lengthText = at(r, 'fixedColumns', 0, 'musicResponsiveListItemFixedColumnRenderer', 'text')
  const length = str(at(lengthText, 'runs', 0, 'text')) ?? str(at(lengthText, 'simpleText'))
  return song(videoId, runs(titleText).join(''), artist, clockSeconds(length))
}

/** The token in a shelf's trailing "more" entry (current shape) or its `continuations` (older shape). */
function continuationOf(contents: unknown[], shelf: unknown): string | null {
  for (const c of contents) {
    const token = str(at(c, 'continuationItemRenderer', 'continuationEndpoint', 'continuationCommand', 'token'))
    if (token) return token
  }
  return str(at(shelf, 'continuations', 0, 'nextContinuationData', 'continuation'))
}

function headerTitle(json: unknown): string | null {
  const sections = arr(at(json, 'contents', 'twoColumnBrowseResultsRenderer', 'tabs', 0, 'tabRenderer', 'content', 'sectionListRenderer', 'contents')) ?? []
  for (const s of sections) {
    // The user's own playlists wrap the header in an editable one.
    const h =
      at(s, 'musicResponsiveHeaderRenderer') ??
      at(s, 'musicEditablePlaylistDetailHeaderRenderer', 'header', 'musicResponsiveHeaderRenderer') ??
      at(s, 'musicEditablePlaylistDetailHeaderRenderer', 'header', 'musicDetailHeaderRenderer')
    const title = fit(runs(at(h, 'title')).join(''))
    if (title) return title
  }
  const older = fit(runs(at(json, 'header', 'musicDetailHeaderRenderer', 'title')).join(''))
  return older || null
}

/** The songs on one page of a `browse` for `VL<playlistId>`, or of a continuation of it. */
export function parsePlaylistPage(json: unknown): PlaylistPage | null {
  let contents: unknown[] | null = null
  let shelf: unknown = undefined
  let first = false
  const sections = arr(at(json, 'contents', 'twoColumnBrowseResultsRenderer', 'secondaryContents', 'sectionListRenderer', 'contents'))
  if (sections) {
    for (const s of sections) {
      shelf = at(s, 'musicPlaylistShelfRenderer') ?? at(s, 'musicShelfRenderer')
      contents = arr(at(shelf, 'contents'))
      if (contents) break
    }
    first = true
  } else {
    const appended = arr(at(json, 'onResponseReceivedActions'))?.map((a) => arr(at(a, 'appendContinuationItemsAction', 'continuationItems'))).find((c) => c)
    if (appended) contents = appended
    else {
      shelf = at(json, 'continuationContents', 'musicPlaylistShelfContinuation')
      contents = arr(at(shelf, 'contents'))
    }
  }
  if (!contents) return null
  const items: NewItem[] = []
  for (const c of contents) {
    const it = row(c)
    if (it) items.push(it)
  }
  const continuation = continuationOf(contents, shelf)
  // Rows on the first page and none of them songs: YouTube Music's layout moved, not an empty playlist.
  if (first && contents.length > 0 && items.length === 0 && !continuation) return null
  return { title: first ? headerTitle(json) : null, items, continuation }
}

/** A song from a `player` response for its videoId; null for a live stream or anything unrecognised. */
export function parseSong(json: unknown): NewItem | null {
  const d = at(json, 'videoDetails')
  if (!obj(d) || at(d, 'isLive') === true) return null
  const secs = Number(str(at(d, 'lengthSeconds')) ?? NaN)
  const duration = Number.isInteger(secs) && secs > 0 && secs <= MAX_SECONDS ? secs : null
  return song(at(d, 'videoId'), str(at(d, 'title')) ?? '', str(at(d, 'author')) ?? '', duration)
}

/** One row of YouTube Music's Up next list, as the page reads it off the queue's own data. */
export interface UpNextRow {
  videoId: string
  title: string
  /** The byline's runs: artists, then " • " and the album or views. */
  byline: string[]
  /** "3:07" */
  length: string
  /** The song that's playing. */
  selected: boolean
  /** In the Automix section: YouTube Music's picks, not the person's own queue. */
  automix: boolean
}

/**
 * Up next after the song that's playing (the whole list when nothing is), as songs: the person's own, then YouTube
 * Music's picks. Rows that can't be added (no ID, no length) are left out.
 */
export function parseUpNext(rows: UpNextRow[]): { mine: NewItem[]; picks: NewItem[] } {
  let start = 0
  rows.forEach((r, i) => {
    if (r.selected) start = i + 1
  })
  const mine: NewItem[] = []
  const picks: NewItem[] = []
  for (const r of rows.slice(start)) {
    const dot = r.byline.findIndex((t) => t.trim() === '•')
    const it = song(r.videoId, r.title, (dot === -1 ? r.byline : r.byline.slice(0, dot)).join(''), clockSeconds(r.length))
    if (it) (r.automix ? picks : mine).push(it)
  }
  return { mine, picks }
}
