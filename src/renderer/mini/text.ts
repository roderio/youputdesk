/** The mini player's wording, in the app's language. Pure DOM code, so tests can load the page without the preload. */
import { isRtl, messages, type Lang } from '../../shared/i18n'
import type { PlayerState } from '../../shared/ipc'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

let lang: Lang = 'en'
let state: PlayerState | null = null
let pinned = false

/** Title and accessible name together: the buttons have no visible text. */
const label = (id: string, text: string): void => {
  $(id).title = text
  $(id).setAttribute('aria-label', text)
}

/** The texts that follow the song and the repeat mode. */
function renderPlayback(): void {
  const t = messages(lang)
  const s = state
  const show = s && s.videoId
  $('title').textContent = !show ? t.mini.nothingPlaying : s.ad ? t.mini.adPlaying : s.title
  $('artist').textContent = !show ? t.mini.startSong : s.ad ? t.mini.adContinues : s.artist
  $('play').setAttribute('aria-label', s?.playing ? t.mini.pause : t.common.play)
  label('repeat', t.mini.repeat[s?.repeat === 'one' ? 'one' : s?.repeat === 'all' ? 'all' : 'off'])
}

function renderPinned(): void {
  const t = messages(lang).mini
  const text = pinned ? t.keepOpenOn : t.keepOpen
  $('pin').title = text
  $('pin').setAttribute('aria-label', text)
}

/** Sets the language, the direction and every text, and keeps the song and pin wording in step with it. */
export function applyText(next: Lang): void {
  lang = next
  const t = messages(lang)
  document.documentElement.lang = lang
  document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr'
  document.title = t.mini.windowTitle
  $('card').setAttribute('aria-label', t.mini.windowTitle)
  label('open', t.mini.open)
  label('close', t.common.close)
  label('shuffle', t.mini.shuffle)
  label('prev', t.mini.previous)
  label('next', t.mini.next)
  // Its tooltip has always said Play; only the accessible name follows the state.
  $('play').title = t.common.play
  $('progress').setAttribute('aria-label', t.mini.seek)
  renderPlayback()
  renderPinned()
}

/** The player's state changed (null: nothing yet). */
export function setPlayback(next: PlayerState | null): void {
  state = next
  renderPlayback()
}

export function setPinned(next: boolean): void {
  pinned = next
  renderPinned()
}
