/** Applies the selected theme to YouTube Music by keeping one <style> element up to date. */
import { artBackgroundCss, BUILT_IN_THEMES, PAGE_MOTION_CSS, SPINNER_CSS, themeCss, wantsPageMotion, type Theme } from '../shared/themes'
import { getState, subscribe, type UiState } from './store'

export const allThemes = (s: UiState): Theme[] => [...BUILT_IN_THEMES, ...s.settings.theme.custom]

export function activeTheme(s: UiState): Theme {
  return s.draftTheme ?? allThemes(s).find((t) => t.id === s.settings.theme.id) ?? BUILT_IN_THEMES[0]
}

/** Accent for our own overlay UI, so panels match the theme. */
export function accentOf(s: UiState): string {
  const theme = activeTheme(s)
  if (theme.dynamic && s.palette) return s.palette.accent
  return theme.original ? '#ff4e45' : theme.accent
}

/** Accessibility extras for YouTube Music's own page: an unmistakable keyboard focus ring. */
const HIGH_CONTRAST_CSS = `
:focus-visible, a:focus-visible, button:focus-visible, tp-yt-paper-icon-button:focus-visible, [tabindex]:focus-visible {
  outline: 3px solid #ffd400 !important; outline-offset: 2px !important; box-shadow: 0 0 0 5px #000 !important;
}
`
const REDUCE_MOTION_CSS = `
*, *::before, *::after { transition-duration: 0s !important; animation-duration: 0s !important; animation-iteration-count: 1 !important; scroll-behavior: auto !important; }
`

/**
 * In a listening room without control: the player bar's skip and seek controls are the host's, and look it. The new
 * player bar's controls by their client-ve-type (see room-bar.ts): previous, rewind, fast forward, shuffle, repeat; next.
 */
const ROOM_LOCKED_CSS = `
html.youputdesk-room-locked ytmusic-player-bar :is(.previous-button, .rewind-button, .fast-forward-button, yt-icon-button.shuffle, yt-icon-button.repeat) { opacity: 0.38 !important; }
html.youputdesk-room-locked ytmusic-wiz-player-controls :is([client-ve-type="36840"], [client-ve-type="144246"], [client-ve-type="144245"], [client-ve-type="45468"], [client-ve-type="51548"]) { opacity: 0.38 !important; }
html.youputdesk-room-skip-locked ytmusic-player-bar .next-button { opacity: 0.38 !important; }
html.youputdesk-room-skip-locked ytmusic-wiz-player-controls [client-ve-type="36841"] { opacity: 0.38 !important; }
html.youputdesk-room-locked :is(ytmusic-player-bar #progress-bar, ytmusic-miniplayer input.ytMusicMiniPlayerProgressBar) { opacity: 0.5 !important; cursor: not-allowed !important; }
`

export function setupTheme(): void {
  const style = document.createElement('style')
  style.id = 'youputdesk-theme'
  let last = ''

  const render = () => {
    const s = getState()
    const theme = activeTheme(s)
    const art = s.settings.theme.artBackground && !s.settings.ui.performanceMode && s.player?.artwork
    const css = themeCss(theme, theme.dynamic ? s.palette : null) + (art ? artBackgroundCss(art) : '') +
      (s.settings.accessibility.highContrast ? HIGH_CONTRAST_CSS : '') + (s.settings.accessibility.reduceMotion ? REDUCE_MOTION_CSS : '') +
      (wantsPageMotion(s.settings) ? PAGE_MOTION_CSS : '') + SPINNER_CSS + ROOM_LOCKED_CSS
    if (css === last) return
    last = css
    style.textContent = css
    // Keep ours last so it wins over YTM's own styles.
    if (style.parentNode !== document.head || document.head.lastElementChild !== style) document.head.append(style)
  }

  render()
  subscribe(render)
}
