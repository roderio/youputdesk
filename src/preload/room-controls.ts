/**
 * Listening Rooms: who can control, applied to the app's own controls (via runAction) and to YouTube Music's player
 * bar. shared/room/gate.ts decides; this carries it out. Also remembers which player changes the app made itself, so
 * the sync loop can tell them from the person's own (media keys, YouTube Music's keyboard shortcuts).
 */
import type { Messages } from '../shared/i18n'
import { can } from '../shared/room/members'
import { gate, type GateCmd, type GateCtx } from '../shared/room/gate'
import { SEL } from '../shared/selectors'
import { positionAt } from '../shared/room/playback'
import { CLICK_MENUS } from './room-click'
import { barToggle, clickTarget, hookMediaActions, MEDIA_ACTION_EVENT, playerCommand } from './page'
import { inRoom, openSongPrompt, sendRoom, serverNow, setAway } from './room'
import { currentMessages, getState, subscribe, toast } from './store'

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
  const { view, you, away } = getState().room
  const pb = view?.playback
  return {
    inRoom: inRoom() && !!view && !!you,
    canControl: !!view && !!you && can(view, you, 'control'),
    canSkip: !!view && !!you && can(view, you, 'skip'),
    away,
    hasSong: !!pb?.item,
    seq: pb?.seq ?? 0,
    playing: !!pb?.playing,
    position: pb ? positionAt(pb, serverNow()) : 0,
    duration: pb?.item?.duration ?? 0,
    repeat: view?.repeat ?? 'off',
  }
}

/** Runs a playback control through the room's rules. True when the room handled it; false: do it as usual. */
export function roomGate(cmd: GateCmd, arg = 0): boolean {
  const r = gate(cmd, arg, gateCtx(), currentMessages().room)
  switch (r.do) {
    case 'local':
      return false
    case 'room':
      sendRoom(r.message)
      return true
    case 'personalPause':
      setAway('paused')
      markOwn('pause')
      playerCommand('pause')
      toast(currentMessages().room.notice.paused, 'pause')
      return true
    case 'backToRoom':
      // The sync loop picks it up from here: loads, seeks and plays to where the room is.
      setAway(null)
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
const PLAYER_BAR = 'ytmusic-player-bar'
/** Where a song gets started from the page: list rows, cards, play buttons, links to a song. Clicks the prompt misses
 * here are still noticed (room-sync's pageStart). */
const SONG_STARTERS = [
  'ytmusic-responsive-list-item-renderer',
  'ytmusic-two-row-item-renderer',
  'ytmusic-play-button-renderer',
  'ytmusic-player-queue-item',
  'a[href*="watch?v="]',
].join(', ')
/** Shown on the player bar's buttons while they're the host's. */
const LOCKED_CLASS = 'youputdesk-room-locked'
/** The next button's own: officers can skip without control. */
const SKIP_LOCKED_CLASS = 'youputdesk-room-skip-locked'
const SKIP_TIP = (t: Messages['room']): [string, string] => ['ytmusic-player-bar .next-button', t.notice.next]
const LOCKED_TIP = (t: Messages['room']): [string, string][] => [
  ['ytmusic-player-bar .previous-button', t.notice.previous],
  ['ytmusic-player-bar .rewind-button', t.notice.seek],
  ['ytmusic-player-bar .fast-forward-button', t.notice.seek],
  [PROGRESS_BAR, t.notice.seek],
  [SEL.shuffleButton, t.notice.shuffle],
  [SEL.repeatButton, t.notice.repeat],
]

const within = (e: Event, selector: string): Element | null => {
  for (const el of e.composedPath()) if (el instanceof Element && el.matches(selector)) return el
  return null
}

/** The element a click landed on that the page's own scripts can find (not inside a shadow root). */
const pageTarget = (e: Event): Element | null =>
  (e.composedPath().find((n) => n instanceof Element && n.getRootNode() === document) as Element | undefined) ?? null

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
    const ctx = gateCtx()
    // While the room has a song, ask before a click starts another one (on your own, the page is yours).
    if (ctx.inRoom && ctx.hasSong && !ctx.away && !within(e, PLAYER_BAR)) {
      const el = pageTarget(e)
      // Our own overlay and toolbar never start a song.
      const target = el && !el.tagName.startsWith('YOUPUTDESK-') ? clickTarget(el) : null
      if (target) {
        stop(e)
        openSongPrompt(target)
        return
      }
    }
    // Menu items too: Start radio and Shuffle play go ahead, and the song they start is caught as the click's.
    if (within(e, SONG_STARTERS) || within(e, CLICK_MENUS)) songClickAt = Date.now()
    if (!ctx.inRoom || !ctx.hasSong) return
    // A control the gate leaves to you goes ahead as usual (stopped only when the room took it).
    const toggle = barToggle(e.composedPath())
    if (toggle) {
      if (roomGate(toggle)) stop(e)
      return
    }
    for (const [selector, cmd, arg] of BAR_BUTTONS) {
      if (within(e, selector)) {
        if (roomGate(cmd, arg)) stop(e)
        return
      }
    }
  }
  const progressRoom = (e: Event): Element | null => {
    const bar = within(e, PROGRESS_BAR)
    return bar && gate('seekTo', 0, gateCtx()).do !== 'local' ? bar : null
  }
  // The progress bar seeks on press, so it's caught before the click.
  const onPress = (e: PointerEvent) => {
    const bar = progressRoom(e)
    if (!bar) return
    stop(e)
    roomGate('seekTo', progressTarget(e, bar))
  }
  window.addEventListener('click', onClick, true)
  window.addEventListener('pointerdown', onPress, true)
  window.addEventListener('mousedown', (e) => {
    if (progressRoom(e)) stop(e)
  }, true)

  // Controls that are the host's look it, with the reason on hover.
  let locked = false
  let skipLocked = false
  // What we set on each element, so a tip in another language (the language changed while it showed) still comes off.
  const tipSet = new WeakMap<Element, string>()
  const tips = (list: [string, string][], on: boolean) => {
    for (const [selector, tip] of list) {
      const el = document.querySelector(selector)
      if (!el) continue
      if (on) {
        el.setAttribute('title', tip)
        tipSet.set(el, tip)
      } else if (el.getAttribute('title') === tipSet.get(el)) {
        el.removeAttribute('title')
        tipSet.delete(el)
      }
    }
  }
  const mark = () => {
    const ctx = gateCtx()
    const roomBar = ctx.inRoom && ctx.hasSong && !ctx.away
    const now = roomBar && !ctx.canControl
    const skipNow = roomBar && !ctx.canSkip
    document.documentElement.classList.toggle(LOCKED_CLASS, now)
    document.documentElement.classList.toggle(SKIP_LOCKED_CLASS, skipNow)
    const t = currentMessages().room
    if (now || locked) tips(LOCKED_TIP(t), now)
    if (skipNow || skipLocked) tips([SKIP_TIP(t)], skipNow)
    locked = now
    skipLocked = skipNow
  }
  subscribe(mark)
  // YouTube Music redraws the player bar now and then.
  setInterval(mark, 3000)
}
