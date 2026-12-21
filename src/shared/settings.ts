import type { Rectangle } from 'electron'
import { BANDS } from './eq'
import { defaultCloseToTray } from './platform'
import type { LanguageSetting } from './i18n'
import { defaultBindings, type Bindings } from './shortcuts'
import type { Theme } from './themes'

/** Which YouTube Music player bar to use. 'auto' leaves it to YouTube Music, which gives some accounts the classic one. */
export type PlayerLayout = 'new' | 'auto'
export const PLAYER_LAYOUTS: readonly { id: PlayerLayout }[] = [{ id: 'new' }, { id: 'auto' }]

/** A stored player layout, read defensively: anything but 'auto' means the new player. */
export const playerLayout = (stored: unknown): PlayerLayout => (stored === 'auto' ? 'auto' : 'new')

/** How we present ourselves to Google during sign-in. See main/ua.ts. */
export type Identity = 'native' | 'chrome' | 'firefox'

// A type alias rather than an interface: electron-store 12 types `defaults` with an index signature for
// dot-notation keys (from Record fields such as eq.custom), and only type aliases are assignable to that.
export type Settings = {
  window: { bounds?: Rectangle; maximized: boolean }
  auth: { identity: Identity }
  eq: {
    enabled: boolean
    /** dB applied before the EQ; negative values give boosted bands headroom. */
    preamp: number
    bands: number[]
    /** Extra low-shelf boost, dB. */
    bass: number
    /** Evens out loud and quiet tracks. */
    normalize: boolean
    custom: Record<string, number[]>
  }
  theme: {
    id: string
    custom: Theme[]
    /** Blurred album art behind the app. */
    artBackground: boolean
  }
  ui: {
    /** Turns off blur, the visualizer and all transitions. */
    performanceMode: boolean
    /** YouTube Music's player bar: the new one (controls in the middle) for everyone, or whichever YouTube Music gives this account. */
    playerLayout: PlayerLayout
    /** The app's language; 'auto' follows YouTube Music's, then the system's. */
    language: LanguageSetting
  }
  /** YouTube Music's own interface language (its hl, e.g. 'tr'), noted from the page so 'auto' can follow it. Main only. */
  ytm: { language: string }
  shortcuts: Bindings
  notifications: { ads: boolean; trackChange: boolean }
  discord: { enabled: boolean; showWhenPaused: boolean }
  tray: { closeToTray: boolean; trayHintShown: boolean }
  /** One-time notices the app has already shown. */
  notices: { noSandbox: boolean }
  lyrics: { fontScale: number }
  accessibility: {
    /** Chime when an ad becomes skippable, repeated a few times until it's skipped. */
    adChime: boolean
    /** 0–1 */
    chimeVolume: number
    /** Page zoom for YouTube Music and our overlay. */
    uiScale: number
    highContrast: boolean
    /** Turns off animations and transitions, but unlike performance mode keeps blur and the visualizer. */
    reduceMotion: boolean
    /** Screen-reader announcements for song changes and skippable ads. */
    announce: boolean
  }
  /** Mini player position (once dragged) and whether it stays open when clicking elsewhere. */
  mini: { position?: { x: number; y: number }; pinned: boolean }
  onboarding: {
    done: boolean
    /** The newest version whose What's new notes were shown (empty before that window existed). */
    notesSeen: string
  }
  playback: {
    /** YTM forgets its volume between launches, so we remember its volume slider position (0–100; null until first changed). */
    volume: number | null
    /** Fade a song out over its last seconds, and the next one in when it follows on its own. */
    smoothTransitions: boolean
    /** Length of the fade-out, seconds. */
    fadeSeconds: number
    /** Length of the next song's fade-in, seconds; 0 starts it at full volume. */
    fadeInSeconds: number
    /** Move on as soon as a song has gone silent near its end. */
    skipSilence: boolean
  }
  /**
   * Features that send data to a third party. None of them run until the user has seen the
   * first-run privacy screen (consented), and each can be switched off on its own.
   */
  privacy: {
    consented: boolean
    /** Look up lyrics on lrclib.net (sends the song title and artist). */
    onlineLyrics: boolean
    /** Check GitHub for new versions, download them in the background and install them at launch. */
    updateChecks: boolean
    /** Also look up word-by-word lyrics on unison.betterlyrics.org (sends the YouTube video ID). Needs onlineLyrics. */
    unison: boolean
    /** The user has answered the question about Unison (or chose it on the privacy screen), so don't ask again. */
    unisonAsked: boolean
    /** Listening Rooms (sends song IDs, titles, the room's queue and your display name to the YouputDesk relay). */
    rooms: boolean
    /** Keep a history of what's played, for the Stats panel. It stays on this PC, but is still the person's to switch on. */
    stats: boolean
  }
  /** Listening Rooms: how you appear to others, and what My queue adds. */
  room: {
    name: string
    /** My queue also adds YouTube Music's own picks (its Automix songs), after yours. */
    queueIncludesPicks: boolean
  }
  /** The random ID the room relay knows this app by. Main only; made on first use. */
  roomClient: { id: string }
}

export const DEFAULT_SETTINGS: Settings = {
  window: { maximized: false },
  auth: { identity: 'native' },
  eq: { enabled: false, preamp: 0, bands: BANDS.map(() => 0), bass: 0, normalize: false, custom: {} },
  theme: { id: 'original', custom: [], artBackground: false },
  ui: { performanceMode: false, playerLayout: 'new', language: 'auto' },
  ytm: { language: '' },
  shortcuts: defaultBindings(),
  notifications: { ads: true, trackChange: false },
  discord: { enabled: false, showWhenPaused: false },
  tray: { closeToTray: defaultCloseToTray(process.platform), trayHintShown: false },
  notices: { noSandbox: false },
  lyrics: { fontScale: 1 },
  accessibility: { adChime: false, chimeVolume: 0.6, uiScale: 1, highContrast: false, reduceMotion: false, announce: true },
  mini: { pinned: false },
  onboarding: { done: false, notesSeen: '' },
  playback: { volume: null, smoothTransitions: true, fadeSeconds: 3, fadeInSeconds: 1, skipSilence: true },
  privacy: { consented: false, onlineLyrics: true, updateChecks: true, unison: false, unisonAsked: false, rooms: false, stats: false },
  room: { name: '', queueIncludesPicks: false },
  roomClient: { id: '' },
}

/** Settings the page overlay may change. Window, mini player and auth state stay main-process only. */
export const PAGE_WRITABLE = ['eq', 'theme', 'ui', 'shortcuts', 'notifications', 'discord', 'tray', 'lyrics', 'accessibility', 'onboarding', 'playback', 'privacy', 'room'] as const

/** True once the user has agreed to a feature that talks to a third party or keeps a history. */
export const allows = (s: Settings, feature: 'onlineLyrics' | 'updateChecks' | 'unison' | 'rooms' | 'stats'): boolean =>
  s.privacy.consented && s.privacy[feature] && (feature !== 'unison' || s.privacy.onlineLyrics)

/** Unison is a part of online lyrics the user agreed to before it existed: ask about it once, while lyrics are on. */
export const needsUnisonQuestion = (s: Settings): boolean => s.privacy.consented && s.privacy.onlineLyrics && !s.privacy.unisonAsked

export const UI_SCALES = [0.8, 0.9, 1, 1.1, 1.25, 1.5] as const
/** Slider ranges for the fades, seconds. */
export const FADE_RANGE = { out: { min: 1, max: 10 }, in: { min: 0, max: 5 }, step: 0.5 } as const
export type PageWritableKey = (typeof PAGE_WRITABLE)[number]

/** Fill keys missing from stored settings (e.g. added in a newer version) from the defaults. */
export function withDefaults<T>(defaults: T, stored: unknown): T {
  if (typeof defaults !== 'object' || defaults === null || Array.isArray(defaults)) {
    return (stored ?? defaults) as T
  }
  const out: Record<string, unknown> = { ...(stored as object) }
  for (const [key, value] of Object.entries(defaults)) {
    out[key] = withDefaults(value, (stored as Record<string, unknown> | undefined)?.[key])
  }
  return out as T
}

/**
 * What the first-launch privacy screen saves. Its lyrics switch names both lrclib.net and Unison, so turning it on
 * there also turns Unison on. Left off, Unison stays unasked, so turning lyrics on later asks about it.
 */
export function privacyChoices(onlineLyrics: boolean, updateChecks: boolean): Partial<Settings['privacy']> {
  return onlineLyrics
    ? { consented: true, onlineLyrics, unison: true, unisonAsked: true, updateChecks }
    : { consented: true, onlineLyrics, updateChecks }
}
