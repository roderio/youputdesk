/** IPC channel names and payloads shared by main and preloads. */
import type { Lang } from './i18n'
import type { ServerMessage } from './room/protocol'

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
  language: Lang
}

/** Updater window state, pushed by main. */
export interface UpdateStatus {
  phase: 'checking' | 'downloading' | 'installing' | 'opening' | 'done'
  version?: string
  /** 0–100 */
  percent?: number
  transferred?: number
  total?: number
  bytesPerSecond?: number
  reduceMotion: boolean
  language: Lang
}

/** What main tells the page about the room: the relay's messages, plus the connection's ups and downs. */
export type RoomEvent =
  | (ServerMessage & { serverOffset?: number })
  | { t: 'connection'; state: 'connecting' | 'open' | 'reconnecting' | 'closed' }
  | { t: 'left'; reason: 'you' | 'kicked' | 'ended' | 'refused' | 'signed-out' | 'unavailable' }

/** Offline screen state, pushed by main. */
export interface OfflineStatus {
  /** A retry is loading right now. */
  retrying: boolean
  language: Lang
}

export const IPC = {
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  settingsChanged: 'settings:changed',
  /** page → main, synchronous, at preload start: the player layout setting, needed before YouTube Music's code runs. */
  playerLayout: 'ui:player-layout',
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
  /** page → main (invoke): listening stats for a Period, as Stats, or null. */
  statsGet: 'stats:get',
  /** page → main (invoke): erase the listening history. */
  statsClear: 'stats:clear',
  /** page → main (invoke): a cover's bytes for the recap card, or null. */
  statsCover: 'stats:cover',
  appInfo: 'app:info',
  /** mini player ↔ main */
  miniState: 'mini:state',
  miniCommand: 'mini:command',
  miniPrefs: 'mini:prefs',
  /** Listening Rooms. page → main: a room message (anything but hello), which main sends to the relay. */
  roomCommand: 'room:command',
  /** page → main: join a room by ID, or start one ('new'). */
  roomJoin: 'room:join',
  /** page → main: leave the room (or stop waiting to be let in). */
  roomLeave: 'room:leave',
  /** main → page: a RoomEvent. */
  roomEvent: 'room:event',
  /** page → main (invoke): the room we're in, as a welcome RoomEvent, or null. A reloaded page picks up from here. */
  roomResume: 'room:resume',
  /** main → page: an invite link was opened (payload: room ID). The page opens the Room tab and joins once it can. */
  roomLink: 'room:link',
  /** page → main (invoke): the invite still waiting to be joined, or null. It outlives page loads (signing in reloads). */
  roomLinkGet: 'room:link-get',
  /** page → main: the person set the waiting invite aside ("Not now"). */
  roomLinkClear: 'room:link-clear',
  /**
   * page → main (invoke): one of the room's notes, or null. Notes are kept in main for as long as we're in the room, so a
   * page reload doesn't lose them: how far each playlist (`list:<playlistId>`) and My queue (`queue`) have been added,
   * as { from }, and the Up next list as it was on joining (`upnext`).
   */
  roomNoteGet: 'room:note-get',
  /** page → main: set a room note (key, value). */
  roomNoteSet: 'room:note-set',
  /** page → main: whether YouTube Music is signed in (rooms need an account). */
  signedIn: 'page:signed-in',
  /** page → main: YouTube Music's own interface language (its hl, a string), so "Automatic" can follow it. */
  ytmLanguage: 'page:ytm-language',
  /** main → every window: the app's language (a Lang), whenever it changes. */
  language: 'app:language',
  /** updater window ↔ main */
  updaterStatus: 'updater:status',
  updaterCommand: 'updater:command',
  /** offline screen ↔ main */
  offlineStatus: 'offline:status',
  offlineRetry: 'offline:retry',
} as const
