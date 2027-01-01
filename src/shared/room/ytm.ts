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
  const artist = artistsOf(runs(column(1)))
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
export interface QueueRow {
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
  /** YouTube Music's own number for the row, which removing it needs; '' when it has none. */
  itemId: string
}
/** What reading songs out of the list takes; `itemId` only matters to the queue on screen. */
export type UpNextRow = Omit<QueueRow, 'itemId'>

/** A byline's artists: what comes before the first " • ". */
const artistsOf = (byline: string[]): string => {
  const dot = byline.findIndex((t) => t.trim() === '•')
  return (dot === -1 ? byline : byline.slice(0, dot)).join('')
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
    const it = song(r.videoId, r.title, artistsOf(r.byline), clockSeconds(r.length))
    if (it) (r.automix ? picks : mine).push(it)
  }
  return { mine, picks }
}

/** A song to show in a list; `duration` is null when YouTube Music doesn't say. */
export interface ListedSong {
  videoId: string
  title: string
  artist: string
  duration: number | null
}

/** A song in the person's own queue: `at` is its row, which jumping to it needs. */
export interface QueuedSong extends ListedSong {
  at: number
  itemId: string
}

/** The person's own queue for showing: the song that's playing, and what comes after it. */
export function parseQueue(rows: QueueRow[]): { now: QueuedSong | null; next: QueuedSong[] } {
  const all = rows.map((r, at) => ({
    at, itemId: r.itemId, videoId: r.videoId, title: fit(r.title), artist: fit(artistsOf(r.byline)), duration: clockSeconds(r.length),
  }))
  const playing = rows.findIndex((r) => r.selected)
  return { now: all[playing] ?? null, next: all.slice(playing + 1) }
}

/** A playlist or album: opening it and playing it both take `playlistId`. */
export interface ListedPlaylist {
  playlistId: string
  title: string
  /** The line under the title as YouTube Music words it, such as "Album • Daft Punk • 2013". */
  by: string
  art: string
}

export interface Found {
  /** The song YouTube Music shows as its top result. */
  top: ListedSong | null
  songs: ListedSong[]
  lists: ListedPlaylist[]
}

const PLAYLIST_ID = /^[\w-]{1,128}$/
/** Big enough for a list row on a sharp screen. */
const ART_PX = 110

/** The smallest picture that's still sharp in a list, or the biggest there is. */
function artOf(thumbnail: unknown): string {
  const all = arr(at(thumbnail, 'musicThumbnailRenderer', 'thumbnail', 'thumbnails')) ?? []
  const url = str(at(all.find((t) => Number(at(t, 'width')) >= ART_PX) ?? all.at(-1), 'url')) ?? ''
  return url.startsWith('https://') ? url : ''
}

/** The playlist ID behind a playlist's or an album's page; null for any other page (artists, profiles, podcasts). */
function listId(browseId: string | null, play: unknown): string | null {
  const id = browseId?.startsWith('VL') ? browseId.slice(2) : browseId?.startsWith('MPREb') ? str(at(play, 'watchPlaylistEndpoint', 'playlistId')) : null
  return id && PLAYLIST_ID.test(id) ? id : null
}

/**
 * The artist and the length from a search row's byline. Mixed results usually start with what it is ("Song", in the
 * person's language), so the artist is the part that links to a channel, or else the one after that label. With
 * `songsOnly` there's no label and the artist comes first.
 */
function readByline(text: unknown, songsOnly: boolean): { artist: string; duration: number | null } {
  const parts: { text: string; channel: boolean }[] = [{ text: '', channel: false }]
  for (const r of arr(at(text, 'runs')) ?? []) {
    const word = str(at(r, 'text')) ?? ''
    if (word.trim() === '•') {
      parts.push({ text: '', channel: false })
      continue
    }
    const part = parts[parts.length - 1]
    part.text += word
    part.channel ||= (str(at(r, 'navigationEndpoint', 'browseEndpoint', 'browseId')) ?? '').startsWith('UC')
  }
  const duration = parts.map((p) => clockSeconds(p.text)).find((d) => d !== null) ?? null
  const artist = songsOnly ? parts[0].text : (parts.find((p) => p.channel) ?? parts[1])?.text ?? ''
  return { artist: clockSeconds(artist) === null ? fit(artist) : '', duration }
}

/** A song from a watch endpoint; null for a podcast episode or anything without a video ID and a title. */
function found(watch: unknown, title: string, byline: unknown, songsOnly: boolean, artist: string): ListedSong | null {
  const videoId = str(at(watch, 'watchEndpoint', 'videoId'))
  const kind = str(at(watch, 'watchEndpoint', 'watchEndpointMusicSupportedConfigs', 'watchEndpointMusicConfig', 'musicVideoType'))
  const name = fit(title)
  if (!videoId || !VIDEO_ID.test(videoId) || !name || kind === 'MUSIC_VIDEO_TYPE_PODCAST_EPISODE') return null
  const by = readByline(byline, songsOnly)
  return { videoId, title: name, artist: by.artist || artist, duration: by.duration }
}

/** A search answer. `songsOnly`: it was asked for songs alone, whose rows are laid out a little differently. */
export function parseSearch(json: unknown, songsOnly = false): Found | null {
  const sections = arr(at(json, 'contents', 'tabbedSearchResultsRenderer', 'tabs', 0, 'tabRenderer', 'content', 'sectionListRenderer', 'contents'))
  if (!sections) return null
  const out: Found = { top: null, songs: [], lists: [] }
  const readRow = (entry: unknown, artist: string): void => {
    const r = at(entry, 'musicResponsiveListItemRenderer')
    const column = (i: number) => at(r, 'flexColumns', i, 'musicResponsiveListItemFlexColumnRenderer', 'text')
    const play = at(r, 'overlay', 'musicItemThumbnailOverlayRenderer', 'content', 'musicPlayButtonRenderer', 'playNavigationEndpoint')
    const title = runs(column(0)).join('')
    const playlistId = listId(str(at(r, 'navigationEndpoint', 'browseEndpoint', 'browseId')), play)
    if (playlistId) {
      if (fit(title)) out.lists.push({ playlistId, title: fit(title), by: runs(column(1)).join(''), art: artOf(at(r, 'thumbnail')) })
      return
    }
    const s = found(play, title, column(1), songsOnly, artist)
    if (s) out.songs.push(s)
  }
  for (const section of sections) {
    const card = at(section, 'musicCardShelfRenderer')
    let artist = ''
    if (card) {
      const title = runs(at(card, 'title')).join('')
      const link = at(card, 'title', 'runs', 0, 'navigationEndpoint')
      const browseId = str(at(link, 'browseEndpoint', 'browseId'))
      const playlistId = listId(browseId, at(card, 'buttons', 0, 'buttonRenderer', 'command'))
      if (playlistId) out.lists.push({ playlistId, title: fit(title), by: runs(at(card, 'subtitle')).join(''), art: artOf(at(card, 'thumbnail')) })
      // The songs under an artist's card are theirs, and don't say so.
      if (browseId?.startsWith('UC')) artist = fit(title)
      out.top = found(link, title, at(card, 'subtitle'), songsOnly, '')
      if (out.top) out.songs.push(out.top)
    }
    const contents = arr(at(card ?? at(section, 'itemSectionRenderer') ?? at(section, 'musicShelfRenderer'), 'contents')) ?? []
    for (const c of contents) readRow(c, artist)
  }
  return out
}

/** The mixed answer and the songs-only one as one: the top song, the songs, then the rest (mostly videos), each once. */
export function mergeFound(everything: Found | null, songs: Found | null): Found | null {
  if (!everything && !songs) return null
  const top = everything?.top ?? null
  const seen = new Set<string>()
  const once = [...(top ? [top] : []), ...(songs?.songs ?? []), ...(everything?.songs ?? [])].filter((s) => !seen.has(s.videoId) && seen.add(s.videoId))
  return { top, songs: once, lists: everything?.lists ?? [] }
}

/** The person's playlists, from their library page. Null when the answer isn't a library page. */
export function parseOwnPlaylists(json: unknown): ListedPlaylist[] | null {
  const sections = arr(at(json, 'contents', 'singleColumnBrowseResultsRenderer', 'tabs', 0, 'tabRenderer', 'content', 'sectionListRenderer', 'contents'))
  if (!sections) return null
  const out: ListedPlaylist[] = []
  for (const section of sections) {
    const grid = at(section, 'gridRenderer') ?? at(section, 'itemSectionRenderer', 'contents', 0, 'gridRenderer')
    for (const item of arr(at(grid, 'items')) ?? []) {
      const r = at(item, 'musicTwoRowItemRenderer')
      const playlistId = listId(str(at(r, 'navigationEndpoint', 'browseEndpoint', 'browseId')), null)
      const title = fit(runs(at(r, 'title')).join(''))
      if (playlistId && title) out.push({ playlistId, title, by: runs(at(r, 'subtitle')).join(''), art: artOf(at(r, 'thumbnailRenderer')) })
    }
  }
  return out
}

/** The entries in a `music/get_queue` answer, ready to go in the queue as they are; null when there are none. */
export function queueEntries(json: unknown): unknown[] | null {
  const entries = (arr(at(json, 'queueDatas')) ?? []).map((q) => at(q, 'content')).filter((c) => obj(c) !== null)
  return entries.length > 0 ? entries : null
}
