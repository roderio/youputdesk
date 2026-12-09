/**
 * Talks to YouTube's own player object (#movie_player), which lives in the page's main world.
 * Functions passed to executeInMainWorld are serialised, so they must be self-contained.
 */
import { contextBridge } from 'electron'
import type { PlayerState } from '../shared/ipc'
import type { NewItem } from '../shared/room/types'
import { parseUpNext, type UpNextRow } from '../shared/room/ytm'
import { SEL } from '../shared/selectors'

const inPage = <A extends unknown[], R>(func: (...args: A) => R, ...args: A): R =>
  contextBridge.executeInMainWorld({ func, args }) as R

interface RawPlayer {
  videoId: string
  title: string
  author: string
  mdArtist: string
  album: string
  art: { src: string; sizes: string }[]
  duration: number
  position: number
  state: number
  volume: number
  muted: boolean
  ad: boolean
}

function readPlayerInPage(): RawPlayer | null {
  type YtPlayer = HTMLElement & Record<string, (...a: unknown[]) => any>
  const p = document.getElementById('movie_player') as YtPlayer | null
  if (!p || typeof p.getVideoData !== 'function') return null
  const d = p.getVideoData() || {}
  const md = navigator.mediaSession && navigator.mediaSession.metadata
  // During ads mediaSession describes the ad, so only trust it when it matches the song.
  const mdMatches = !!md && md.title === d.title
  return {
    videoId: d.video_id || '',
    title: d.title || '',
    author: d.author || '',
    mdArtist: mdMatches ? md.artist : '',
    album: mdMatches ? md.album : '',
    art: mdMatches ? Array.from(md.artwork || []).map((a) => ({ src: a.src, sizes: a.sizes || '' })) : [],
    duration: Number(p.getDuration()) || 0,
    position: Number(p.getCurrentTime()) || 0,
    state: Number(p.getPlayerState()),
    volume: Number(p.getVolume()) || 0,
    muted: !!p.isMuted(),
    ad: p.classList.contains('ad-showing'),
  }
}

function bestArt(raw: RawPlayer): string {
  const area = (s: string) => s.split('x').reduce((a, b) => a * (Number(b) || 0), 1)
  const best = [...raw.art].sort((a, b) => area(b.sizes) - area(a.sizes))[0]?.src
  // Googleusercontent art URLs carry their size; ask for a crisp large one.
  if (best) return best.replace(/=w\d+-h\d+/, '=w544-h544')
  return raw.videoId ? `https://i.ytimg.com/vi/${raw.videoId}/hqdefault.jpg` : ''
}

function likeStatus(): PlayerState['liked'] {
  if (document.querySelector(SEL.likeButton)?.getAttribute('aria-pressed') === 'true') return 'like'
  if (document.querySelector(SEL.dislikeButton)?.getAttribute('aria-pressed') === 'true') return 'dislike'
  return 'none'
}

const visible = (el: Element | null | undefined): el is HTMLElement => !!el && (el as HTMLElement).offsetParent !== null

/** YTM's shuffle or repeat button, in whichever player layout this session has. */
function toggleButton(kind: 'shuffle' | 'repeat'): HTMLElement | null {
  const classic = [...document.querySelectorAll(kind === 'shuffle' ? SEL.shuffleButton : SEL.repeatButton)].find(visible)
  if (classic) return classic.querySelector<HTMLElement>('button') ?? (classic as HTMLElement)
  const toggles = [...document.querySelectorAll<HTMLElement>(SEL.toggleButtons)]
  if (toggles.length < 2) return null
  return kind === 'shuffle' ? toggles[0] : toggles[toggles.length - 1]
}

function shuffleState(): boolean | null {
  // The classic layout's shuffle just reshuffles the queue once; it has no on/off state.
  if (document.querySelector(SEL.shuffleButton)) return null
  const button = toggleButton('shuffle')
  return button ? button.getAttribute('aria-pressed') === 'true' : null
}

function repeatState(): PlayerState['repeat'] {
  const mode = document.querySelector(SEL.playerBar)?.getAttribute('repeat-mode')
  if (mode) return mode === 'ONE' ? 'one' : mode === 'ALL' ? 'all' : 'none'
  const button = toggleButton('repeat')
  if (button?.getAttribute('aria-pressed') !== 'true') return 'none'
  // The newer layout only says "pressed"; its label tells "repeat one" apart (in English, or with a 1).
  return /one|1/i.test(button.getAttribute('aria-label') ?? '') ? 'one' : 'all'
}

/** Press YTM's own shuffle / repeat button. Returns false if this layout doesn't have one. */
export function clickToggle(kind: 'shuffle' | 'repeat'): boolean {
  const button = toggleButton(kind)
  button?.click()
  return !!button
}

export const readToggles = (): Pick<PlayerState, 'shuffle' | 'repeat'> => ({ shuffle: shuffleState(), repeat: repeatState() })

/** Whether a click (its composed path) landed on YouTube Music's shuffle or repeat button, in either layout. */
export function barToggle(path: EventTarget[]): 'shuffle' | 'repeat' | null {
  for (const kind of ['shuffle', 'repeat'] as const) {
    const button = toggleButton(kind)
    if (!button) continue
    const host = button.closest(`${SEL.shuffleButton}, ${SEL.repeatButton}`) ?? button
    if (path.includes(button) || path.includes(host)) return kind
  }
  return null
}

export function readPlayer(): PlayerState | null {
  let raw: RawPlayer | null
  try {
    raw = inPage(readPlayerInPage)
  } catch {
    return null
  }
  // Right after a track change YTM briefly reports the new video id with no title and zero
  // duration. Skip that tick; it fills in within a fraction of a second.
  if (!raw || !raw.videoId || !raw.title) return null
  return {
    videoId: raw.videoId,
    title: raw.title,
    artist: (raw.mdArtist || raw.author).replace(/\s+-\s+Topic$/i, ''),
    album: raw.album,
    artwork: bestArt(raw),
    duration: raw.duration,
    position: raw.position,
    // 1 = playing, 3 = buffering (still "playing" from the user's point of view)
    playing: raw.state === 1 || raw.state === 3,
    volume: raw.muted ? 0 : raw.volume,
    liked: likeStatus(),
    ...readToggles(),
    ad: raw.ad,
  }
}

type Command = 'playPause' | 'play' | 'pause' | 'next' | 'previous' | 'seekBy' | 'seekTo' | 'volumeBy'

function commandInPage(cmd: Command, arg: number): number | null {
  type YtPlayer = HTMLElement & Record<string, (...a: unknown[]) => any>
  const p = document.getElementById('movie_player') as YtPlayer | null
  if (!p || typeof p.getPlayerState !== 'function') return null
  switch (cmd) {
    case 'playPause':
      if (p.getPlayerState() === 1) p.pauseVideo()
      else p.playVideo()
      return null
    case 'play':
      p.playVideo()
      return null
    case 'pause':
      p.pauseVideo()
      return null
    case 'next':
      p.nextVideo()
      return null
    case 'previous':
      p.previousVideo()
      return null
    case 'seekBy':
      p.seekTo(Math.max(0, p.getCurrentTime() + arg), true)
      return null
    case 'seekTo':
      p.seekTo(Math.max(0, arg), true)
      return null
    case 'volumeBy': {
      const volume = Math.max(0, Math.min(100, Math.round((p.isMuted() ? 0 : p.getVolume()) + arg)))
      p.setVolume(volume)
      if (volume > 0 && p.isMuted()) p.unMute()
      return volume
    }
  }
}

export function playerCommand(cmd: Command, arg = 0): number | null {
  try {
    return inPage(commandInPage, cmd, arg)
  } catch {
    return null
  }
}

/**
 * Read or move YTM's volume slider. Runs in the main world, because the player bar's slider is a
 * Polymer element whose value is only visible there. Returns the slider position, or null without one.
 */
function sliderInPage(selector: string, target: number | null, delta: number): number | null {
  const s = document.querySelector(selector) as (HTMLElement & { value?: unknown }) | null
  if (!s || s.value === undefined || s.value === null || s.value === '') return null
  const now = Number(s.value)
  if (!Number.isFinite(now)) return null
  if (target === null && delta === 0) return now
  const next = Math.max(0, Math.min(100, Math.round(target ?? now + delta)))
  const input = s.tagName === 'INPUT'
  s.value = input ? String(next) : next
  // YTM listens for these on its slider; it then sets the player volume to match.
  if (input) s.dispatchEvent(new Event('input', { bubbles: true }))
  s.dispatchEvent(new Event('change', { bubbles: true }))
  return next
}

const slider = (target: number | null, delta = 0): number | null => {
  try {
    return inPage(sliderInPage, SEL.volumeSlider, target, delta)
  } catch {
    return null
  }
}

/** The volume slider's position (0–100, what the user sees), or null if YTM hasn't drawn it. */
export const readVolumeSlider = (): number | null => slider(null)

/** Move the volume slider to `position` (0–100). Returns the new position, or null without a slider. */
export const setVolumeSlider = (position: number): number | null => slider(position)

/** Change volume by `delta` slider steps. Returns the new position, or null if there's no player. */
export function changeVolume(delta: number): number | null {
  return slider(null, delta) ?? playerCommand('volumeBy', delta)
}

/** Click YTM's like/dislike button. Returns false if the button couldn't be found. */
export function clickRating(kind: 'like' | 'dislike'): boolean {
  const button = document.querySelector<HTMLButtonElement>(kind === 'like' ? SEL.likeButton : SEL.dislikeButton)
  button?.click()
  return !!button
}

export const videoElement = (): HTMLVideoElement | null => document.querySelector<HTMLVideoElement>(SEL.video)

/** Whether YouTube Music has a signed-in account, from its own config; null while that isn't known yet. */
export function isSignedIn(): boolean | null {
  try {
    return inPage(() => {
      const value = (window as unknown as { ytcfg?: { get?: (k: string) => unknown } }).ytcfg?.get?.('LOGGED_IN')
      return typeof value === 'boolean' ? value : null
    })
  } catch {
    return null
  }
}

/** The video the player has, and YouTube's verdict on playing it ('OK', 'UNPLAYABLE', 'LOGIN_REQUIRED'…) once known. */
export function playerVideo(): { videoId: string; playability: string | null } | null {
  try {
    return inPage(() => {
      type YtPlayer = HTMLElement & Record<string, (...a: unknown[]) => any>
      const p = document.getElementById('movie_player') as YtPlayer | null
      if (!p || typeof p.getVideoData !== 'function') return null
      const videoId = String(p.getVideoData()?.video_id ?? '')
      if (!videoId) return null
      const response = typeof p.getPlayerResponse === 'function' ? p.getPlayerResponse() : null
      const status = response?.videoDetails?.videoId === videoId ? response?.playabilityStatus?.status : null
      return { videoId, playability: typeof status === 'string' ? status : null }
    })
  } catch {
    return null
  }
}

/** How long YouTube Music gets to switch songs in place before the page is sent to the song instead. */
const NAVIGATE_WAIT_MS = 3000

/**
 * Play `videoId`: navigate YouTube Music to it in place, the way clicking a song does, or load its watch page if
 * that hasn't taken within 3 s. Returns false if YouTube Music's app element isn't there to navigate.
 */
export function loadVideo(videoId: string): boolean {
  let sent = false
  try {
    sent = inPage((id: string) => {
      const app = document.querySelector('ytmusic-app')
      if (!app) return false
      app.dispatchEvent(new CustomEvent('yt-navigate', { detail: { endpoint: { watchEndpoint: { videoId: id } } }, bubbles: true, composed: true }))
      return true
    }, videoId)
  } catch {
    sent = false
  }
  setTimeout(() => {
    if (playerVideo()?.videoId !== videoId) location.assign(`/watch?v=${encodeURIComponent(videoId)}`)
  }, sent ? NAVIGATE_WAIT_MS : 0)
  return sent
}

/** The event our page-side hook fires when a media key (or Windows' media controls) drives YouTube Music. */
export const MEDIA_ACTION_EVENT = 'youputdesk-media-action'

/**
 * Media keys reach YouTube Music through the page's Media Session handlers, never through our code. Wrap those
 * handlers so each use is announced on the document (an event carrying only the action's name).
 */
export function hookMediaActions(): void {
  try {
    inPage((eventName: string) => {
      const ms = navigator.mediaSession as MediaSession & { __youputdesk?: boolean }
      if (!ms || ms.__youputdesk) return
      ms.__youputdesk = true
      const set = ms.setActionHandler.bind(ms)
      ms.setActionHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) =>
        set(action, handler && ((details: MediaSessionActionDetails) => {
          document.dispatchEvent(new CustomEvent(eventName, { detail: action }))
          return handler(details)
        }))
    }, MEDIA_ACTION_EVENT)
  } catch {
    // Without the hook, media keys still work; the room just can't tell them from YouTube Music's own moves.
  }
}

/**
 * What a YouTube Music menu would add to its queue: its "Add to queue" (or "Play next") item carries the target in its
 * data, which only the main world can see. `index`: which of the page's menu renderers, in document order.
 */
export function readMenuTarget(index: number): { videoId?: string; playlistId?: string } | null {
  try {
    return inPage((selector: string, i: number) => {
      const popup = document.querySelectorAll(selector)[i]
      if (!popup) return null
      for (const el of popup.querySelectorAll('*')) {
        const t = (el as unknown as { data?: { serviceEndpoint?: { queueAddEndpoint?: { queueTarget?: Record<string, unknown> } } } }).data
          ?.serviceEndpoint?.queueAddEndpoint?.queueTarget
        if (!t) continue
        if (typeof t.videoId === 'string' && /^[\w-]{11}$/.test(t.videoId)) return { videoId: t.videoId }
        if (typeof t.playlistId === 'string' && /^[\w-]{1,128}$/.test(t.playlistId)) return { playlistId: t.playlistId }
        return null
      }
      return null
    }, SEL.menuPopup, index)
  } catch {
    return null
  }
}

/** Close YouTube Music's open menu the way it closes itself (its dropdown's own close). */
export function closeMenu(index: number): void {
  try {
    inPage((selector: string, dropdown: string, i: number) => {
      const d = document.querySelectorAll(selector)[i]?.closest(dropdown) as (Element & { close?: () => void }) | null
      d?.close?.()
    }, SEL.menuPopup, SEL.menuDropdown, index)
  } catch {
    // The menu stays open; the add still goes ahead.
  }
}

/**
 * Up next as YouTube Music has it, read off its queue items' data (main world only). The Automix section's items are
 * YouTube Music's picks; a song with a video counterpart shows twice, so the counterpart is left out.
 */
export function readUpNext(): { mine: NewItem[]; picks: NewItem[] } {
  let rows: UpNextRow[] | null = null
  try {
    rows = inPage((item: string, counterpart: string, automix: string) => {
      const text = (t: unknown): string[] => {
        const runs = (t as { runs?: { text?: unknown }[] } | undefined)?.runs
        if (Array.isArray(runs)) return runs.map((r) => (typeof r?.text === 'string' ? r.text : ''))
        const simple = (t as { simpleText?: unknown } | undefined)?.simpleText
        return typeof simple === 'string' ? [simple] : []
      }
      const out: UpNextRow[] = []
      for (const el of document.querySelectorAll(item)) {
        if (el.closest(counterpart)) continue
        const d = (el as unknown as { data?: Record<string, unknown> }).data
        if (!d || typeof d.videoId !== 'string') continue
        out.push({
          videoId: d.videoId,
          title: text(d.title).join(''),
          byline: text(d.shortBylineText ?? d.longBylineText),
          length: text(d.lengthText).join(''),
          selected: d.selected === true || el.hasAttribute('selected'),
          automix: !!el.closest(automix),
        })
      }
      return out
    }, SEL.queueItem, SEL.queueCounterpart, SEL.queueAutomix)
  } catch {
    rows = null
  }
  return parseUpNext(Array.isArray(rows) ? rows : [])
}

/** A song or playlist the person tried to start: from a click (IDs only) or from the player (`item`, already known). */
export type SongTarget = { videoId?: string; playlistId?: string; item?: NewItem }

/** Rows, cards and queue items: a click on one (not on a control inside it) starts its song, if it has one. */
const CLICK_ROWS = 'ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer, ytmusic-player-queue-item'
/** Things a click inside a row can land on that aren't the row: they do their own thing (⋮, like, a menu item). */
const CLICK_CONTROLS = 'button, [role="button"], a, yt-icon-button, tp-yt-paper-icon-button, tp-yt-paper-item, tp-yt-paper-checkbox, yt-button-shape'
/** Past these, a click's data is about the whole page, not what was clicked. */
const CLICK_BOUNDARY =
  'ytmusic-shelf-renderer, ytmusic-carousel-shelf-renderer, ytmusic-section-list-renderer, ytmusic-menu-popup-renderer, ytmusic-player-bar, ytmusic-player-queue, ytmusic-nav-bar, tp-yt-iron-dropdown'
const CLICK_MARK = 'data-youputdesk-click'

/** Main world: reads the endpoint the clicked element's data carries. Self-contained (serialised). */
function clickTargetInPage(mark: string, rows: string, controls: string, boundary: string): { videoId?: string; playlistId?: string } | null {
  const VIDEO = /^[\w-]{11}$/
  const LIST = /^[\w-]{1,128}$/
  type Obj = Record<string, any> | null | undefined
  const unwrap = (e: Obj): Obj => (e && typeof e === 'object' && e.innertubeCommand ? e.innertubeCommand : e)
  const dataOf = (el: Element): Obj => (el as unknown as { data?: Obj }).data
  /**
   * `list`: a watch endpoint with a playlist plays that list ('auto': unless it's a radio, which starts from a song).
   * A playlist play endpoint is always a list.
   */
  const target = (raw: Obj, list: boolean | 'auto'): { videoId?: string; playlistId?: string } | null => {
    const e = unwrap(raw)
    if (!e || typeof e !== 'object') return null
    const pl = e.watchPlaylistEndpoint?.playlistId
    if (typeof pl === 'string' && LIST.test(pl)) return { playlistId: pl }
    const w = e.watchEndpoint
    if (!w || typeof w !== 'object') return null
    const wl = typeof w.playlistId === 'string' && LIST.test(w.playlistId) ? (w.playlistId as string) : null
    const v = typeof w.videoId === 'string' && VIDEO.test(w.videoId) ? (w.videoId as string) : null
    if (wl && (list === true || (list === 'auto' && !wl.startsWith('RD')))) return { playlistId: wl }
    if (v) return { videoId: v }
    return wl ? { playlistId: wl } : null
  }
  let control = false
  for (let el = document.querySelector(`[${mark}]`); el && el !== document.body; el = el.parentElement) {
    if (el.tagName === 'A' && el.getAttribute('href')) {
      // A link to a song plays it; a link anywhere else (an artist, an album page) just goes there.
      let url: URL
      try {
        url = new URL(el.getAttribute('href') ?? '', location.href)
      } catch {
        return null
      }
      if (url.pathname !== '/watch') return null
      const v = url.searchParams.get('v')
      const pl = url.searchParams.get('list')
      if (v && VIDEO.test(v)) return { videoId: v }
      return pl && LIST.test(pl) ? { playlistId: pl } : null
    }
    if (el.matches('ytmusic-play-button-renderer')) {
      // On a card or row that opens an album or playlist page, the play button plays the list.
      const row = el.closest(rows)
      return target(dataOf(el)?.playNavigationEndpoint, !!unwrap(row ? dataOf(row)?.navigationEndpoint : null)?.browseEndpoint)
    }
    if (el.matches(rows)) return control ? null : target(dataOf(el)?.navigationEndpoint, false)
    if (el.matches(controls)) control = true
    const d = dataOf(el)
    if (d && typeof d === 'object') {
      const t = target(d.playNavigationEndpoint, 'auto') ?? target(d.navigationEndpoint, 'auto') ?? target(d.command, 'auto')
      if (t) return t
      // The control's own renderer doesn't start a song (⋮, like, subscribe): the click is that control's.
      if (control && el.tagName.endsWith('-RENDERER')) return null
    }
    if (el.matches(boundary)) return null
  }
  return null
}

/**
 * What clicking `el` would start: a song, or a playlist or album. Read from the element's data in the main world, where
 * YouTube Music keeps it. Null for anything else (the ⋮ button, like buttons, links to other pages): those go ahead.
 */
export function clickTarget(el: Element): SongTarget | null {
  el.setAttribute(CLICK_MARK, '')
  try {
    return inPage(clickTargetInPage, CLICK_MARK, CLICK_ROWS, CLICK_CONTROLS, CLICK_BOUNDARY)
  } catch {
    return null
  } finally {
    el.removeAttribute(CLICK_MARK)
  }
}

/** Play a song or playlist in this player only, the way clicking it would have. */
export function playTarget(t: SongTarget): void {
  if (t.videoId) {
    loadVideo(t.videoId)
    return
  }
  if (!t.playlistId) return
  try {
    inPage((id: string) => {
      document.querySelector('ytmusic-app')?.dispatchEvent(
        new CustomEvent('yt-navigate', { detail: { endpoint: { watchPlaylistEndpoint: { playlistId: id } } }, bubbles: true, composed: true }),
      )
    }, t.playlistId)
  } catch {
    // YouTube Music's app isn't there to navigate; nothing plays.
  }
}
