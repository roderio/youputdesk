/**
 * Listening Rooms, page side: keeps the overlay's room state in step with main's connection, and gives the Room tab
 * its actions. Main owns the WebSocket (src/main/room.ts); this only sends commands and receives RoomEvents.
 */
import { ipcRenderer } from 'electron'
import { IPC, type RoomEvent } from '../shared/ipc'
import type { ClientMessage, RoomView } from '../shared/room/protocol'
import { SEL } from '../shared/selectors'
import { isSignedIn } from './page'
import { getState, setState, subscribe, toast } from './store'

export interface RoomUi {
  phase: 'idle' | 'connecting' | 'pending' | 'in' | 'reconnecting'
  you: string | null
  view: RoomView | null
  /** Relay clock minus ours, ms. Room times are in relay time. */
  serverOffset: number
  /** Why the last attempt to join, or the room itself, ended. */
  error: string | null
  /** A join link that arrived before rooms could be used (rooms off, signed out, no name). Joined once ready. */
  pendingLink: string | null
  /** Paused just for this person: the room plays on, and "Back to room" (or play) catches them up. */
  personalPause: boolean
}

export const IDLE_ROOM: RoomUi = { phase: 'idle', you: null, view: null, serverOffset: 0, error: null, pendingLink: null, personalPause: false }

const ERRORS: Record<string, string> = {
  version: 'Update YouputDesk to join this room.',
  'room-not-found': 'This room has ended.',
  full: 'This room is full (10 people).',
  banned: "You can't rejoin this room.",
  'not-allowed': "You can't do that in this room.",
  'bad-input': "Something went wrong. Try again.",
  stale: '',
  'unknown-member': '',
}

const LEFT: Record<Extract<RoomEvent, { t: 'left' }>['reason'], string | null> = {
  you: null,
  kicked: 'You were removed from the room.',
  ended: 'This room has ended.',
  refused: null,
  'signed-out': 'You signed out of YouTube Music, so you left the room.',
  unavailable: "Listening rooms aren't available in this build yet.",
}

const room = (): RoomUi => getState().room
const patch = (p: Partial<RoomUi>): void => setState({ room: { ...room(), ...p } })

/** Relay time now, ms. */
export const serverNow = (): number => Date.now() + room().serverOffset

export function startRoom(): void {
  patch({ phase: 'connecting', error: null })
  ipcRenderer.send(IPC.roomJoin, 'new')
}

export function joinRoom(roomId: string): void {
  patch({ phase: 'connecting', error: null, pendingLink: null })
  ipcRenderer.send(IPC.roomJoin, roomId)
}

export function leaveRoom(): void {
  ipcRenderer.send(IPC.roomLeave)
  setState({ room: { ...IDLE_ROOM, pendingLink: room().pendingLink } })
}

/** Send a room command. Playback commands are aimed at the song now playing. */
export function sendRoom(m: Exclude<ClientMessage, { t: 'hello' }>): void {
  ipcRenderer.send(IPC.roomCommand, m)
}

export const inRoom = (): boolean => room().phase === 'in' || room().phase === 'reconnecting'

export const setPersonalPause = (on: boolean): void => {
  if (room().personalPause !== on) patch({ personalPause: on })
}

/** Rooms are on, YouTube Music is signed in, and there's a name to show: what main needs to join. */
function canJoin(): boolean {
  const { settings, signedIn } = getState()
  return signedIn === true && settings.privacy.consented && settings.privacy.rooms && settings.room.name.trim().length > 0
}

/** Join the room from an invite as soon as everything's in place. Waits a tick so settings just changed reach main first. */
function tryInvite(): void {
  setTimeout(() => {
    const { pendingLink, phase } = room()
    if (pendingLink && phase === 'idle' && canJoin()) joinRoom(pendingLink)
  }, 0)
}

/** An invite link was opened: show the Room tab, and join now or once the person is ready. */
function acceptInvite(roomId: string): void {
  const r = room()
  setState({ panel: 'room' })
  if (r.view?.id === roomId && r.phase !== 'idle') return
  if (r.phase !== 'idle') {
    patch({ pendingLink: roomId })
    toast('Leave this room and join the one you were invited to?', 'people', { label: 'Join', run: () => joinRoom(roomId) })
    return
  }
  patch({ pendingLink: roomId })
  tryInvite()
}

/** "Not now" on a waiting invite. */
export function dropInvite(): void {
  patch({ pendingLink: null })
  ipcRenderer.send(IPC.roomLinkClear)
}

/** Click YouTube Music's own Sign in button; the app takes the sign-in from there. */
export function signIn(): void {
  document.querySelector<HTMLElement>(SEL.signInButton)?.click()
}

function received(e: RoomEvent): void {
  const offset = 'serverOffset' in e && typeof e.serverOffset === 'number' ? { serverOffset: e.serverOffset } : {}
  switch (e.t) {
    case 'connection':
      if (e.state === 'open') return
      if (room().phase !== 'idle' || e.state === 'connecting') patch({ phase: e.state === 'closed' ? 'idle' : e.state })
      return
    case 'welcome':
      return patch({ phase: 'in', you: e.you, view: e.view, error: null, ...offset })
    case 'view':
      return patch({ view: e.view, phase: room().phase === 'reconnecting' ? 'in' : room().phase, ...offset })
    case 'pending':
      return patch({ phase: 'pending', ...offset })
    case 'pong':
      return patch(offset)
    case 'error': {
      const text = ERRORS[e.error] ?? ERRORS['bad-input']
      if (room().phase === 'in') {
        if (text) toast(text, 'info')
      } else patch({ error: text || null, ...offset })
      return
    }
    case 'kicked':
      return
    case 'left':
      return setState({ room: { ...IDLE_ROOM, pendingLink: room().pendingLink, error: LEFT[e.reason] ?? room().error } })
  }
}

/** Sign-in can change without a page load (YouTube Music signs out in place), so it's checked every few seconds. */
function watchSignIn(assume: boolean): void {
  let last: boolean | null = null
  const check = () => {
    const now = assume ? true : isSignedIn()
    if (now === null || now === last) return
    last = now
    // Main first: an invite waiting on sign-in joins as soon as the page sees it, and main must agree by then.
    ipcRenderer.send(IPC.signedIn, now)
    setState({ signedIn: now })
  }
  check()
  setInterval(check, 3000)
}

/** `assumeSignedIn`: development builds testing rooms with profiles that have no Google account. */
export function setupRoomPage(assumeSignedIn = false): void {
  ipcRenderer.on(IPC.roomEvent, (_e, ev: RoomEvent) => received(ev))
  // Main stays in the room across page loads; pick up where it is.
  ipcRenderer.invoke(IPC.roomResume).then((ev: RoomEvent | null) => ev && room().phase === 'idle' && received(ev))
  watchSignIn(assumeSignedIn)
  // Invites: one opened now, or one still waiting from before this page loaded (signing in reloads it).
  ipcRenderer.on(IPC.roomLink, (_e, roomId: unknown) => typeof roomId === 'string' && acceptInvite(roomId))
  ipcRenderer.invoke(IPC.roomLinkGet).then((roomId: string | null) => roomId && acceptInvite(roomId))
  let wasReady = false
  subscribe(() => {
    const ready = canJoin()
    if (ready && !wasReady) tryInvite()
    wasReady = ready
  })
}
