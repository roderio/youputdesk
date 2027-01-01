/**
 * Listening Rooms: adding songs from the app. Looks them up from YouTube Music (ytm-api.ts), picks the next 50
 * (shared/room/adding.ts), sends them as one add, and keeps in main how far each playlist and My queue have gone.
 * While in a room, it also puts the room's item in YouTube Music's menus (room-menu.ts).
 */
import { pickBatch, type Progress, type UpNext } from '../shared/room/adding'
import { playChoice } from '../shared/room/gate'
import { MAX_ADD, type NewItem } from '../shared/room/types'
import { parsePlaylistPage, parseSong } from '../shared/room/ytm'
import { SEL } from '../shared/selectors'
import { closeMenu, readMenuTarget, type SongTarget } from './page'
import { getNote, inRoom, openSongPrompt, sendAdd, sendRoom, setAway, setNote } from './room'
import { clearSongClick, gateCtx } from './room-controls'
import { watchMenus, type MenuHooks } from './room-menu'
import { currentMessages, getState, subscribe, toast } from './store'
import { fetchPlaylistPage, fetchSong } from './ytm-api'

/** The adding messages in the current language. */
const msg = () => currentMessages().room.adding
/** Liked songs can run to thousands; this far in is far enough to look for the next 50. */
const MAX_SOURCE = 10_000

/** Songs waiting in the room's queue: adds leave them out. */
const waiting = (): Set<string> => new Set(getState().room.view?.queue.map((q) => q.videoId) ?? [])

/** Add one song, looked up by its ID unless the caller already has it (the song that's playing). */
export async function addSong(videoId: string, known?: NewItem): Promise<void> {
  const item = known ?? parseSong(await fetchSong(videoId))
  if (!item) return toast(msg().songFailed, 'warning')
  if (!inRoom()) return
  sendAdd([item], { kind: 'song', title: item.title, from: 0, reachedEnd: true, count: 1 })
}

/**
 * Send the next batch of `source` from `from`, and move the note on once the relay has it. `more`: the list goes on
 * past what was fetched. At the end, the note goes back to the top, so the next add starts the list again.
 */
function sendBatch(source: NewItem[], from: number, more: boolean, opts: { key: string | null; title: string; again?: boolean }): void {
  // pickBatch starts again from the top when `from` is past the end; the toast should say where it really started.
  const start = from < source.length ? from : 0
  const batch = pickBatch(source, opts.again ? new Set() : waiting(), start)
  const end = !more && batch.next >= source.length
  const save = (next: number): void => {
    if (opts.key) setNote(opts.key, { from: next })
  }
  const after = end ? 0 : batch.next
  if (batch.items.length === 0) {
    save(after)
    return toast(source.length > 0 ? msg().already : msg().noSongs, 'info')
  }
  sendAdd(batch.items, { kind: 'list', title: opts.title, from: start, reachedEnd: end, count: batch.items.length }, {
    allowDuplicates: opts.again,
    done: (r) => {
      // The queue filled up part way: the relay went through the batch in order, so the next add starts at the first
      // song it didn't get to.
      const left = r.full ? batch.items[r.added + r.skipped] : undefined
      save(left ? Math.max(start, source.indexOf(left, start)) : after)
    },
  })
}

/**
 * Add a playlist or album, 50 songs at a time from where the last add stopped; `again`: its first 50 as they are,
 * leaving where it got to alone. Fetches only the pages needed for the next 50. `title`: the name YouTube Music showed,
 * for albums, whose pages carry none.
 */
export async function addPlaylist(playlistId: string, opts: { again: boolean; title?: string }): Promise<void> {
  const key = `list:${playlistId}`
  const from = opts.again ? 0 : ((await getNote<Progress>(key))?.from ?? 0)
  const skip = opts.again ? new Set<string>() : waiting()
  const source: NewItem[] = []
  const tokens = new Set<string>()
  let title: string | null = null
  let continuation: string | null = null
  do {
    const page = parsePlaylistPage(await fetchPlaylistPage(playlistId, continuation))
    // All or nothing: never a part of the list, or songs with no titles.
    if (!page) return toast(msg().listFailed, 'warning')
    title ??= page.title
    source.push(...page.items)
    continuation = page.continuation && !tokens.has(page.continuation) ? page.continuation : null
    if (continuation) tokens.add(continuation)
  } while (continuation && source.length < MAX_SOURCE && !(from < source.length && pickBatch(source, skip, from).items.length >= MAX_ADD))
  if (!inRoom()) return
  sendBatch(source, from, continuation !== null, { key: opts.again ? null : key, title: title ?? opts.title ?? '', again: opts.again })
}

/** Add the next 50 of Up next as it was on joining: the person's own songs, then YouTube Music's picks if they chose. */
export async function addMyQueue(): Promise<void> {
  const [kept, progress] = await Promise.all([getNote<UpNext>('upnext'), getNote<Progress>('queue')])
  const source = kept ? [...kept.mine, ...(getState().settings.room.queueIncludesPicks ? kept.picks : [])] : []
  if (source.length === 0) return toast(msg().queueEmptyOnJoin, 'info')
  if (!inRoom()) return
  sendBatch(source, progress?.from ?? 0, false, { key: 'queue', title: '' })
}

/** "Add to the room's queue" in the prompt: the same as the menu item. */
export function addTarget(t: SongTarget): void {
  if (t.videoId) void addSong(t.videoId, t.item)
  else if (t.playlistId) void addPlaylist(t.playlistId, { again: false })
}

/** "Play for everyone": the song now, for the whole room. A playlist or album plays only its first song. */
export async function playForEveryone(t: SongTarget): Promise<void> {
  let item = t.item ?? null
  if (!item && t.videoId) item = parseSong(await fetchSong(t.videoId))
  else if (!item && t.playlistId) item = parsePlaylistPage(await fetchPlaylistPage(t.playlistId, null))?.items.find((i) => i.duration > 0) ?? null
  if (!item) return toast(t.videoId || t.item ? msg().songFailed : msg().listFailed, 'warning')
  if (inRoom()) sendRoom({ t: 'playNow', item })
}

/** Play something picked in search or a playlist, by the room's rules; `local` plays it in this player. */
export function playPicked(t: SongTarget, local: () => void): void {
  switch (playChoice(gateCtx())) {
    case 'local':
      return local()
    case 'own':
      setAway('own')
      return local()
    case 'everyone':
      return void playForEveryone(t)
    case 'ask':
      return openSongPrompt(t)
    case 'add':
      return addTarget(t)
  }
}

/** Our page's index for a menu renderer, so the main world finds the same one. */
const indexOf = (popup: Element): number => [...document.querySelectorAll(SEL.menuPopup)].indexOf(popup)

const menuHooks: MenuHooks = {
  readTarget: (popup) => readMenuTarget(indexOf(popup)),
  inRoom,
  hasProgress: async (playlistId) => ((await getNote<Progress>(`list:${playlistId}`))?.from ?? 0) > 0,
  add: (target, opts) => {
    // Our own item's click (and the menu opener before it) isn't a song click: the add may start a silent room's song.
    clearSongClick()
    if (target.videoId) void addSong(target.videoId)
    else if (target.playlistId) void addPlaylist(target.playlistId, opts)
  },
  closeMenu: (popup) => closeMenu(indexOf(popup)),
  messages: () => currentMessages().room,
}

/** The menu item is there only while in a room: the watcher starts on joining and stops on leaving. */
export function setupRoomAdding(): void {
  let stop: (() => void) | null = null
  const update = () => {
    const on = inRoom()
    if (on && !stop) {
      const container = document.querySelector(SEL.popupContainer)
      if (container) stop = watchMenus(container, menuHooks)
    } else if (!on && stop) {
      stop()
      stop = null
    }
  }
  update()
  subscribe(update)
}
