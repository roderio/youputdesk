/**
 * Listening Rooms: who can control, applied to the app's own controls (via runAction) and to YouTube Music's player
 * bar. shared/room/gate.ts decides; this carries it out. Also remembers which player changes the app made itself, so
 * the sync loop can tell them from the person's own (media keys, YouTube Music's keyboard shortcuts).
 */
import { can } from '../shared/room/members'
import { gate, type GateCmd, type GateCtx } from '../shared/room/gate'
import { positionAt } from '../shared/room/playback'
import { hookMediaActions, MEDIA_ACTION_EVENT, playerCommand } from './page'
import { inRoom, sendRoom, serverNow, setPersonalPause } from './room'
import { getState, subscribe, toast } from './store'

type Own = 'pause' | 'play' | 'seek' | 'load'
/** How long after the app moves the player a change still counts as the app's. */
const OWN_MS = 2_000
const own: Record<Own, number> = { pause: 0, play: 0, seek: 0, load: 0 }

/** The app is about to move the player. */
export const markOwn = (kind: Own): void => {
  own[kind] = Date.now()
}
export const ownRecently = (kind: Own): boolean => Date.now() - own[kind] < OWN_MS

/** How long after a key press, click or media key a change to the player counts as the person's. */
const INPUT_MS = 1_500
let inputAt = 0
/** The person pressed a key, clicked, or used a media key just now; YouTube Music's own pauses and skips come without. */
export const personActedRecently = (): boolean => Date.now() - inputAt < INPUT_MS

let songClickAt = 0
/** When the person last clicked a song or a play button on the page (0 once used). */
export const lastSongClick = (): number => songClickAt
export const clearSongClick = (): void => {
  songClickAt = 0
}

export function gateCtx(): GateCtx {
  const { view, you, personalPause } = getState().room
  const pb = view?.playback
  return {
    inRoom: inRoom() && !!view && !!you,
    canControl: !!view && !!you && can(view, you, 'control'),
    personalPause,
    hasSong: !!pb?.item,
    seq: pb?.seq ?? 0,
    playing: !!pb?.playing,
    position: pb ? positionAt(pb, serverNow()) : 0,
    duration: pb?.item?.duration ?? 0,
  }
}

const PAUSED_NOTICE = 'Paused just for you. Press play to catch up with the room'

/** Runs a playback control through the room's rules. True when the room handled it; false: do it as usual. */
export function roomGate(cmd: GateCmd, arg = 0): boolean {
  const r = gate(cmd, arg, gateCtx())
  switch (r.do) {
    case 'local':
      return false
    case 'room':
      sendRoom(r.message)
      return true
    case 'personalPause':
      setPersonalPause(true)
      markOwn('pause')
      playerCommand('pause')
      toast(PAUSED_NOTICE, 'pause')
      return true
    case 'backToRoom':
      // The sync loop picks it up from here: loads, seeks and plays to where the room is.
      setPersonalPause(false)
      return true
    case 'blocked':
      toast(r.notice, 'info')
      return true
  }
}

/** YouTube Music's player-bar buttons, and what each one is. */
const BAR_BUTTONS: [string, GateCmd, number][] = [
  ['ytmusic-player-bar #play-pause-button', 'playPause', 0],
  ['ytmusic-player-bar .next-button', 'next', 0],
  ['ytmusic-player-bar .previous-button', 'previous', 0],
  ['ytmusic-player-bar .rewind-button', 'seekBy', -10],
  ['ytmusic-player-bar .fast-forward-button', 'seekBy', 30],
]
const PROGRESS_BAR = 'ytmusic-player-bar #progress-bar'
/** Where a song gets started from the page: list rows, cards, play buttons, links to a song. */
const SONG_STARTERS = [
  'ytmusic-responsive-list-item-renderer',
  'ytmusic-two-row-item-renderer',
  'ytmusic-play-button-renderer',
  'ytmusic-player-queue-item',
  'a[href*="watch?v="]',
].join(', ')
/** Shown on the player bar's buttons while they're the host's. */
const LOCKED_CLASS = 'youputdesk-room-locked'
const LOCKED_TIP: [string, string][] = [
  ['ytmusic-player-bar .next-button', 'Only the host can skip in this room'],
  ['ytmusic-player-bar .previous-button', 'Only the host can go back in this room'],
  ['ytmusic-player-bar .rewind-button', 'Only the host can seek in this room'],
  ['ytmusic-player-bar .fast-forward-button', 'Only the host can seek in this room'],
  [PROGRESS_BAR, 'Only the host can seek in this room'],
]

const within = (e: Event, selector: string): Element | null => {
  for (const el of e.composedPath()) if (el instanceof Element && el.matches(selector)) return el
  return null
}

function stop(e: Event): void {
  e.preventDefault()
  e.stopImmediatePropagation()
}

/** Seconds into the song at the pointer, on the progress bar. */
function progressTarget(e: MouseEvent, bar: Element): number {
  const r = bar.getBoundingClientRect()
  const share = r.width > 0 ? Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) : 0
  return share * gateCtx().duration
}

export function setupRoomControls(): void {
  const acted = () => {
    inputAt = Date.now()
  }
  window.addEventListener('keydown', acted, true)
  window.addEventListener('pointerdown', acted, true)
  document.addEventListener(MEDIA_ACTION_EVENT, acted, true)
  hookMediaActions()

  const onClick = (e: MouseEvent) => {
    if (within(e, SONG_STARTERS)) songClickAt = Date.now()
    const ctx = gateCtx()
    if (!ctx.inRoom || !ctx.hasSong) return
    for (const [selector, cmd, arg] of BAR_BUTTONS) {
      if (within(e, selector)) {
        stop(e)
        roomGate(cmd, arg)
        return
      }
    }
  }
  // The progress bar seeks on press, so it's caught before the click.
  const onPress = (e: PointerEvent) => {
    const bar = within(e, PROGRESS_BAR)
    const ctx = gateCtx()
    if (!bar || !ctx.inRoom || !ctx.hasSong) return
    stop(e)
    roomGate('seekTo', progressTarget(e, bar))
  }
  window.addEventListener('click', onClick, true)
  window.addEventListener('pointerdown', onPress, true)
  window.addEventListener('mousedown', (e) => {
    const ctx = gateCtx()
    if (ctx.inRoom && ctx.hasSong && within(e, PROGRESS_BAR)) stop(e)
  }, true)

  // Controls that are the host's look it, with the reason on hover.
  let locked = false
  const mark = () => {
    const ctx = gateCtx()
    const now = ctx.inRoom && ctx.hasSong && !ctx.canControl
    document.documentElement.classList.toggle(LOCKED_CLASS, now)
    if (now === locked && !now) return
    locked = now
    for (const [selector, tip] of LOCKED_TIP) {
      const el = document.querySelector(selector)
      if (!el) continue
      if (now) el.setAttribute('title', tip)
      else if (el.getAttribute('title') === tip) el.removeAttribute('title')
    }
  }
  subscribe(mark)
  // YouTube Music redraws the player bar now and then.
  setInterval(mark, 3000)
}
