/**
 * Listening Rooms: YouTube Music's player-bar controls, in either of its player layouts, and the room command each one
 * is. The classic bar's buttons have classes. The new bar's controls each sit in a wrapper whose client-ve-type number
 * is the same in every language, unlike their labels.
 */
import type { Messages } from '../shared/i18n'
import type { GateCmd } from '../shared/room/gate'

/** A control on the new player bar, by its wrapper's client-ve-type. */
const wiz = (ve: number): string => `ytmusic-wiz-player-controls [client-ve-type="${ve}"] button`

const PREVIOUS = `ytmusic-player-bar .previous-button, ${wiz(36840)}`
const PLAY_PAUSE = `ytmusic-player-bar #play-pause-button, ${wiz(54213)}`
const NEXT = `ytmusic-player-bar .next-button, ${wiz(36841)}`
const REWIND = `ytmusic-player-bar .rewind-button, ${wiz(144246)}`
const FAST_FORWARD = `ytmusic-player-bar .fast-forward-button, ${wiz(144245)}`
const SHUFFLE = `ytmusic-player-bar yt-icon-button.shuffle, ${wiz(45468)}`
const REPEAT = `ytmusic-player-bar yt-icon-button.repeat, ${wiz(51548)}`
const PROGRESS = 'ytmusic-player-bar #progress-bar, ytmusic-miniplayer input.ytMusicMiniPlayerProgressBar'
/** The whole bar, in either layout (the new one is YouTube Music's "miniplayer"). */
const PLAYER_BARS = 'ytmusic-player-bar, ytmusic-miniplayer'

/** The buttons that play, pause, skip and seek. Shuffle and repeat are page.ts's barToggle. */
const BAR_CONTROLS: { selector: string; cmd: GateCmd; arg: number }[] = [
  { selector: PLAY_PAUSE, cmd: 'playPause', arg: 0 },
  { selector: NEXT, cmd: 'next', arg: 0 },
  { selector: PREVIOUS, cmd: 'previous', arg: 0 },
  { selector: REWIND, cmd: 'seekBy', arg: -10 },
  { selector: FAST_FORWARD, cmd: 'seekBy', arg: 30 },
]

type Notice = keyof Messages['room']['notice']

/** The controls that are the host's without control, with the reason shown on hover. */
export const LOCKED_CONTROLS: { selector: string; tip: Notice }[] = [
  { selector: PREVIOUS, tip: 'previous' },
  { selector: REWIND, tip: 'seek' },
  { selector: FAST_FORWARD, tip: 'seek' },
  { selector: PROGRESS, tip: 'seek' },
  { selector: SHUFFLE, tip: 'shuffle' },
  { selector: REPEAT, tip: 'repeat' },
]
/** Next: officers can skip without control, so it's locked on its own. */
export const SKIP_CONTROL: { selector: string; tip: Notice } = { selector: NEXT, tip: 'next' }

const find = (path: EventTarget[], selector: string): Element | null => {
  for (const el of path) if (el instanceof Element && el.matches(selector)) return el
  return null
}

/** The play, pause, skip or seek control a click went through (its composedPath), if any. */
export function barControl(path: EventTarget[]): { cmd: GateCmd; arg: number } | null {
  for (const { selector, cmd, arg } of BAR_CONTROLS) if (find(path, selector)) return { cmd, arg }
  return null
}

/** The progress bar the pointer went through, if it did. */
export const onProgressBar = (path: EventTarget[]): Element | null => find(path, PROGRESS)

/** Whether a click landed anywhere on the player bar. */
export const onPlayerBar = (path: EventTarget[]): boolean => find(path, PLAYER_BARS) !== null
