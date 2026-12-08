/** IPC channel names and payloads shared by main and preloads. */

export interface PlayerState {
  videoId: string
  title: string
  artist: string
  album: string
  /** Large album art URL. */
  artwork: string
  duration: number
  position: number
  playing: boolean
  /** 0–100 */
  volume: number
  liked: 'like' | 'dislike' | 'none'
  /** null when YTM's shuffle is a one-shot "shuffle the queue" button rather than a toggle. */
  shuffle: boolean | null
  repeat: 'none' | 'all' | 'one'
  /** An ad is playing; track fields still describe the song that follows. */
  ad: boolean
}

export interface AdState {
  active: boolean
  skippable: boolean
}

export interface LrclibLyrics {
  source: 'lrclib'
  synced: string | null
  plain: string | null
  instrumental: boolean
  /** Lyrics come from a different-length version (e.g. album track vs music video), so they're shown unsynced. */
  otherVersion?: boolean
}

/** Lyrics from Unison (unison.betterlyrics.org), looked up by video ID. Shown with a credit, as its licence requires. */
export interface UnisonLyrics {
  source: 'unison'
  format: 'ttml' | 'lrc' | 'plain'
  /** Raw lyrics in `format`. TTML is only parsed in the overlay. */
  text: string
  credit: { videoId: string; submitterName: string; submitterKeyId: string }
}

export type LyricsResult = LrclibLyrics | UnisonLyrics

export interface LyricsQuery {
  videoId: string
  title: string
  artist: string
  album: string
  duration: number
  /** Skip the cache (user pressed "Try again"). */
  refresh?: boolean
  /** Leave Unison out: the overlay couldn't read its lyrics, so it wants LRCLIB's. */
  exclude?: 'unison'
}

export interface DiscordStatus {
  enabled: boolean
  connected: boolean
}

/** Mini player display preferences, pushed by main. */
export interface MiniPrefs {
  pinned: boolean
  reduceMotion: boolean
}

/** Updater window state, pushed by main. */
export interface UpdateStatus {
  phase: 'checking' | 'downloading' | 'installing' | 'done'
  version?: string
  /** 0–100 */
  percent?: number
  transferred?: number
  total?: number
  bytesPerSecond?: number
  reduceMotion: boolean
}

/** Offline screen state, pushed by main. */
export interface OfflineStatus {
  /** A retry is loading right now. */
  retrying: boolean
}

export const IPC = {
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  settingsChanged: 'settings:changed',
  playerState: 'player:state',
  adState: 'ad:state',
  /** page → main: press YTM's Skip button with a real mouse click at these page coordinates. */
  skipAdClick: 'ad:skip-click',
  /** main → page: run an action (from a global shortcut, tray, toast, thumbar…). */
  action: 'action',
  /** page → main: actions only main can perform (window, mini player). */
  appAction: 'app:action',
  lyricsGet: 'lyrics:get',
  /** page → main: open a Unison credit link, { kind: 'song' | 'curator', id }. Main builds the URL. */
  openLyricsCredit: 'lyrics:credit',
  palette: 'theme:palette',
  shortcutStatus: 'shortcuts:status',
  discordStatus: 'discord:status',
  appInfo: 'app:info',
  /** mini player ↔ main */
  miniState: 'mini:state',
  miniCommand: 'mini:command',
  miniPrefs: 'mini:prefs',
  /** updater window ↔ main */
  updaterStatus: 'updater:status',
  updaterCommand: 'updater:command',
  /** offline screen ↔ main */
  offlineStatus: 'offline:status',
  offlineRetry: 'offline:retry',
} as const
