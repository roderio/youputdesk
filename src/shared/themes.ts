import { en } from './i18n/en'
import type { Settings } from './settings'

/**
 * Themes recolour YouTube Music by overriding its CSS variables (and the few surfaces
 * that hardcode colours). YTM is dark-only, so themes are dark palettes.
 */

export interface Theme {
  id: string
  name: string
  accent: string
  background: string
  surface: string
  text: string
  /** Corner radius for album art and cards, in px. Undefined keeps YTM's. */
  radius?: number
  font?: string
  /** Colours come from the current album art at runtime. */
  dynamic?: boolean
  /** No overrides at all: YouTube Music's own look. */
  original?: boolean
}

export interface Palette {
  accent: string
  background: string
  surface: string
}

const NAMES = en.themes.names

/** The built-in themes. Their `name` is the English one; show `themeName` to people. */
export const BUILT_IN_THEMES: Theme[] = [
  { id: 'original', name: NAMES.original, accent: '#ff0033', background: '#030303', surface: '#212121', text: '#ffffff', original: true },
  { id: 'dynamic', name: NAMES.dynamic, accent: '#ff4e45', background: '#0b0b10', surface: '#17171f', text: '#ffffff', dynamic: true, radius: 10 },
  { id: 'amoled', name: NAMES.amoled, accent: '#ff3d5a', background: '#000000', surface: '#0d0d0d', text: '#f5f5f5', radius: 8 },
  { id: 'midnight', name: NAMES.midnight, accent: '#4cc9f0', background: '#0a0f1e', surface: '#131a2e', text: '#e8eefc', radius: 12 },
  { id: 'sakura', name: NAMES.sakura, accent: '#ff8fb8', background: '#170d14', surface: '#24161f', text: '#fbeef4', radius: 14 },
  { id: 'forest', name: NAMES.forest, accent: '#6ee7a8', background: '#0a1410', surface: '#13211b', text: '#e9f7ef', radius: 10 },
  { id: 'sunset', name: NAMES.sunset, accent: '#ffb347', background: '#1a0f0a', surface: '#2a1a12', text: '#fff3e6', radius: 12 },
  { id: 'violet', name: NAMES.violet, accent: '#b388ff', background: '#100b1a', surface: '#1c1530', text: '#f1ebff', radius: 16 },
]

/** What to call a theme: built-in ones by their entry in `names` (the language's text), your own by the name you gave. */
export const themeName = (theme: Theme, names: Record<string, string>): string =>
  BUILT_IN_THEMES.some((b) => b.id === theme.id) ? names[theme.id] ?? theme.name : theme.name

export const FONTS = ['YouTube Sans', 'Inter', 'Segoe UI', 'Roboto', 'Georgia', 'Consolas']

/** Strip anything that could break out of a CSS declaration. Theme JSON can be imported from anywhere. */
export function safeColor(value: string, fallback: string): string {
  return /^#[0-9a-f]{3,8}$/i.test(value) || /^(?:rgba?|hsla?)\([\d\s.,%/]+\)$/i.test(value) ? value : fallback
}

const safeFont = (value: string | undefined): string | undefined =>
  value && /^[\w \-]+$/.test(value) ? value : undefined

export function isTheme(value: unknown): value is Theme {
  const t = value as Theme
  return !!t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string' &&
    ['accent', 'background', 'surface', 'text'].every((k) => typeof t[k as keyof Theme] === 'string')
}

/** CSS that applies a theme to YouTube Music. `palette` overrides colours for dynamic themes. */
export function themeCss(theme: Theme, palette?: Palette | null): string {
  if (theme.original) return ''
  const accent = safeColor(palette?.accent ?? theme.accent, '#ff4e45')
  const bg = safeColor(palette?.background ?? theme.background, '#030303')
  const surface = safeColor(palette?.surface ?? theme.surface, '#212121')
  const text = safeColor(theme.text, '#ffffff')
  const font = safeFont(theme.font)
  const radius = theme.radius !== undefined ? Math.max(0, Math.min(32, Number(theme.radius) || 0)) : undefined

  return `
html, ytmusic-app {
  --ytmusic-general-background-c: ${bg} !important;
  --ytmusic-general-background-a: ${surface} !important;
  --ytmusic-brand-background-solid: ${surface} !important;
  --ytmusic-player-bar-background: ${surface} !important;
  --ytmusic-search-background: ${surface} !important;
  --ytmusic-color-black1: ${surface} !important;
  --ytmusic-color-black2: ${surface} !important;
  --ytmusic-color-black4: ${bg} !important;
  --ytmusic-text-primary: ${text} !important;
  --yt-sys-color-baseline--base-background: ${bg} !important;
  --yt-sys-color-baseline--raised-background: ${surface} !important;
  --yt-sys-color-baseline--menu-background: ${surface} !important;
  --yt-sys-color-baseline--text-primary: ${text} !important;
  --yt-sys-color-baseline--static-brand-red: ${accent} !important;
  --yt-sys-color-baseline--brand-red: ${accent} !important;
  --yt-spec-static-brand-red: ${accent} !important;
  --ytmusic-color-youtubered: ${accent} !important;
  --ytmusic-color-lightred: ${accent} !important;
  --ypd-accent: ${accent} !important;
}
body, #guide-wrapper, ytmusic-player-page, #nav-bar-background, #mini-guide-background,
tp-yt-paper-dialog, ytmusic-menu-popup-renderer, tp-yt-paper-listbox {
  background-color: ${bg} !important;
}
#player-bar-background, ytmusic-miniplayer, ytmusic-search-box #input-box,
ytmusic-search-box .search-box { background-color: ${surface} !important; }
ytmusic-menu-popup-renderer, tp-yt-paper-listbox { background-color: ${surface} !important; }
/* YouTube Music's browse-page gradient is half a screen tall and repeats: invisible on its black, bands on ours.
   It also starts at a fixed 60% black over the page's hero image, which kept the top of every page YouTube Music's
   own dark grey. Start it from the theme colour instead, so the hero image fades into the theme like the rest. */
ytmusic-browse-response .background-gradient {
  background-repeat: no-repeat !important;
  background-image: linear-gradient(to bottom, color-mix(in srgb, ${bg} 60%, transparent), ${bg}) !important;
}
ytmusic-immersive-carousel-shelf-renderer .background-gradient {
  background-image: linear-gradient(to bottom, color-mix(in srgb, ${bg} 60%, transparent), ${bg}) !important;
}
::selection { background: ${accent}; color: #000; }
${font ? `ytmusic-app, ytmusic-app * { font-family: "${font}", "YouTube Sans", Roboto, sans-serif !important; }` : ''}
${radius !== undefined ? `
ytmusic-two-row-item-renderer #thumbnail, ytmusic-two-row-item-renderer img,
ytmusic-player #song-image, ytmusic-player #song-image img, ytmusic-thumbnail-renderer img,
ytmusic-responsive-list-item-renderer .left-items img { border-radius: ${radius}px !important; }
ytmusic-player #song-image, ytmusic-player #song-image img { border-radius: ${Math.round(radius * 1.5)}px !important; }` : ''}
`
}

/** Blurred album art behind the whole app. Static once painted, so it costs one composite layer. */
export function artBackgroundCss(artUrl: string): string {
  const url = artUrl.replace(/["\\\n]/g, '')
  return `
body::before {
  content: ""; position: fixed; inset: -80px; z-index: -1; pointer-events: none;
  background: url("${url}") center / cover no-repeat;
  filter: blur(70px) saturate(1.4) brightness(0.32);
  transform: translateZ(0);
}
body, #guide-wrapper, ytmusic-player-page, #nav-bar-background, #mini-guide-background, ytmusic-app-layout {
  background-color: transparent !important;
}
#player-bar-background, ytmusic-miniplayer { background-color: rgba(0, 0, 0, 0.45) !important; backdrop-filter: none; }
/* The browse-page gradient fades into the solid theme colour, which would hide the art behind it. */
ytmusic-browse-response .background-gradient { background-image: none !important; }
/* That gradient also faded out the home page's decorative header picture. Without it, the picture would sit on top
   of the art with a hard edge, so let the art fill the whole page. Artist photos live in their own header and stay. */
ytmusic-browse-response .immersive-background { display: none !important; }
`
}

/** Page motion follows Performance mode and Reduce motion: either one turns it off. */
export const wantsPageMotion = (s: Settings): boolean => !s.ui.performanceMode && !s.accessibility.reduceMotion

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

/**
 * Gentle motion for YouTube Music's own page, in YouputDesk's style. Only transform and opacity animate, so the
 * browser moves layers instead of repainting, and nothing animates that YouTube Music re-renders while you look.
 */
export const PAGE_MOTION_CSS = `
@keyframes ypd-rise { from { opacity: 0; transform: translateY(14px); } }
/* Sections rise in as a page opens, a little staggered, and so do the ones that load while you scroll. "backwards"
   lets go once they're in: holding the end state kept every section on its own GPU layer, which made each frame of
   a long playlist several times slower. */
ytmusic-section-list-renderer > #contents > * { animation: ypd-rise 420ms ${EASE} backwards; }
ytmusic-section-list-renderer > #contents > :nth-child(2) { animation-delay: 50ms; }
ytmusic-section-list-renderer > #contents > :nth-child(3) { animation-delay: 100ms; }
ytmusic-section-list-renderer > #contents > :nth-child(4) { animation-delay: 150ms; }
ytmusic-section-list-renderer > #contents > :nth-child(5) { animation-delay: 200ms; }
/* Covers lift a little under the pointer. */
ytmusic-two-row-item-renderer a.image-wrapper { transition: transform 260ms ${EASE}, box-shadow 260ms ${EASE}; }
ytmusic-two-row-item-renderer:hover a.image-wrapper { transform: translateY(-3px); box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45); }
/* Rows, chips, sidebar items and buttons ease their colours, and give a little when pressed. */
ytmusic-responsive-list-item-renderer, ytmusic-chip-cloud-chip-renderer, ytmusic-guide-entry-renderer,
tp-yt-paper-icon-button, yt-button-shape button {
  transition: background-color 180ms ease, color 180ms ease, transform 140ms ${EASE};
}
ytmusic-chip-cloud-chip-renderer:active, ytmusic-guide-entry-renderer:active, tp-yt-paper-icon-button:active,
yt-button-shape button:active { transform: scale(0.96); }
`

/**
 * YouTube Music's loading spinners, paused while they're off screen (preload/spinners.ts marks them). It leaves one
 * spinning under lists that have finished loading, which makes the page draw a new frame continuously.
 */
export const SPINNER_CSS = `
[ypd-offscreen], [ypd-offscreen] * { animation-play-state: paused !important; }
`
