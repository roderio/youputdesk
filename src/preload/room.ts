/**
 * Listening Rooms, page side: keeps the overlay's room state in step with main's connection, and gives the Room tab
 * its actions. Main owns the WebSocket (src/main/room.ts); this only sends commands and receives RoomEvents.
 */
import { ipcRenderer } from 'electron'
import { IPC, type RoomEvent } from '../shared/ipc'
import { AddInFlight, addedText, MAX_UP_NEXT, type AddedWhat, type Progress, type UpNext } from '../shared/room/adding'
import type { Away } from '../shared/room/gate'
import type { ClientMessage, RoomView } from '../shared/room/protocol'
import { MAX_MEMBERS, MAX_QUEUE, type NewItem } from '../shared/room/types'
import { SEL } from '../shared/selectors'
import { isSignedIn, readUpNext, type SongTarget } from './page'
import { currentMessages, getState, setState, subscribe, toast } from './store'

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
  /** Off the room's song by choice: paused on their own, or listening to something else. Catch up ends it. */
  away: Away
  /** The sync stopped following the room for this person without them choosing it (a song that wouldn't play). */
  outOfSync: boolean
  /** A song or playlist the person tried to start from the page, while the prompt asks what to do with it. */
  songPrompt: SongTarget | null
  /** How many songs My queue has (the person's own, and YouTube Music's picks); null until known. */
  upNext: { mine: number; picks: number } | null
}

export const IDLE_ROOM: RoomUi = {
  phase: 'idle', you: null, view: null, serverOffset: 0, error: null, pendingLink: null, away: null, outOfSync: false, songPrompt: null, upNext: null,
}

/** The text for a relay error code, in the current language. Some codes need no words (the person did nothing wrong). */
function errorText(code: string): string {
  const t = currentMessages().room.errors
  switch (code) {
    case 'version': return t.version
    case 'room-not-found': return t.ended
    case 'full': return t.full(MAX_MEMBERS)
    case 'banned': return t.banned
    case 'not-allowed': return t.notAllowed
    case 'queue-full': return t.queueFull(MAX_QUEUE)
    case 'stale':
    case 'unknown-member': return ''
    default: return t.generic
  }
}

/** Why the person left, in the current language; null when they chose it or there's nothing to say. */
function leftText(reason: Extract<RoomEvent, { t: 'left' }>['reason']): string | null {
  const t = currentMessages().room.errors
  switch (reason) {
    case 'kicked': return t.kicked
    case 'ended': return t.ended
    case 'signed-out': return t.signedOut
    case 'unavailable': return t.unavailable
    case 'you':
    case 'refused': return null
  }
}

const room = (): RoomUi => getState().room
const patch = (p: Partial<RoomUi>): void => setState({ room: { ...room(), ...p } })

/** Relay time now, ms. */
export const serverNow = (): number => Date.now() + room().serverOffset

/** A new room starts in step with it. */
const FRESH = { away: null, outOfSync: false, songPrompt: null } satisfies Partial<RoomUi>

export function startRoom(): void {
  patch({ phase: 'connecting', error: null, ...FRESH })
  ipcRenderer.send(IPC.roomJoin, 'new')
}

export function joinRoom(roomId: string): void {
  patch({ phase: 'connecting', error: null, pendingLink: null, ...FRESH })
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

type Added = Extract<RoomEvent, { t: 'added' }>
/** The add waiting for the relay's answer: one at a time, so an answer can't be taken for another add. */
const inFlight = new AddInFlight<{ what: AddedWhat; done?: (r: Added) => void }>()

/** Send one add of up to 50 songs; the relay's answer becomes a toast, and `done` hears it first. */
export function sendAdd(items: NewItem[], what: AddedWhat, opts: { allowDuplicates?: boolean; done?: (r: Added) => void } = {}): void {
  const started = inFlight.start({ what, done: opts.done }, room().phase)
  if (started !== 'ok') return toast(currentMessages().room.adding[started], 'info')
  sendRoom({ t: 'addMany', items, ...(opts.allowDuplicates ? { allowDuplicates: true } : {}) })
}

function answered(r: Added): void {
  const p = inFlight.answer()
  if (!p) return
  p.done?.(r)
  toast(addedText(p.what, r, currentMessages().room), r.added > 0 ? 'people' : 'info')
}

/** One of main's notes for this room (see IPC.roomNoteGet), or null. */
export const getNote = <T extends Progress | UpNext>(key: string): Promise<T | null> =>
  ipcRenderer.invoke(IPC.roomNoteGet, key).then((v: T | null) => v ?? null, () => null)
export const setNote = (key: string, value: Progress | UpNext): void => ipcRenderer.send(IPC.roomNoteSet, key, value)

/**
 * Keep Up next as it is now, before the room's song replaces it with YouTube Music's own mix: that's what My queue
 * adds. Read at once, but only kept if main has none for this room yet (after a page reload it already has the real one).
 */
function keepUpNext(): void {
  const read = readUpNext()
  const now: UpNext = { mine: read.mine.slice(0, MAX_UP_NEXT), picks: read.picks.slice(0, MAX_UP_NEXT) }
  getNote<UpNext>('upnext').then((kept) => {
    if (!kept) setNote('upnext', now)
    const u = kept ?? now
    if (inRoom()) patch({ upNext: { mine: u.mine.length, picks: u.picks.length } })
  })
}

export const inRoom = (): boolean => room().phase === 'in' || room().phase === 'reconnecting'

/** Step off the room's song (or back on, with null). The room hears it, so others see "on their own". */
export function setAway(kind: Away): void {
  const was = room().away
  if (was === kind) return
  patch({ away: kind })
  if (!was !== !kind) sendRoom({ t: 'setSolo', on: kind !== null })
}

export const setOutOfSync = (on: boolean): void => {
  if (room().outOfSync !== on) patch({ outOfSync: on })
}

export const openSongPrompt = (target: SongTarget | null): void => patch({ songPrompt: target })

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
  setState(getState().fullLyrics ? { fullPanel: 'room' } : { panel: 'room' })
  if (r.view?.id === roomId && r.phase !== 'idle') return
  if (r.phase !== 'idle') {
    patch({ pendingLink: roomId })
    const text = currentMessages().room.invite
    toast(text.switchPrompt, 'people', { label: text.join, run: () => joinRoom(roomId) })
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
      // An answer to an add sent on the old connection won't come.
      inFlight.clear()
      if (room().phase !== 'idle' || e.state === 'connecting') patch({ phase: e.state === 'closed' ? 'idle' : e.state })
      return
    case 'welcome': {
      // Joining (or a reloaded page finding the room), not coming back after a dropped connection.
      if (room().phase !== 'in' && room().phase !== 'reconnecting') keepUpNext()
      // The relay remembers being on your own across a page reload; this page has to as well, or it would follow the
      // room while others see "on their own".
      const solo = !!e.view.members.find((m) => m.id === e.you)?.solo
      const away = room().away ?? (solo ? 'own' : null)
      patch({ phase: 'in', you: e.you, view: e.view, error: null, away, ...offset })
      if (away && !solo) sendRoom({ t: 'setSolo', on: true })
      return
    }
    case 'view':
      return patch({ view: e.view, phase: room().phase === 'reconnecting' ? 'in' : room().phase, ...offset })
    case 'pending':
      return patch({ phase: 'pending', ...offset })
    case 'pong':
      return patch(offset)
    case 'error': {
      inFlight.error()
      const text = errorText(e.error)
      if (room().phase === 'in') {
        if (text) toast(text, 'info')
      } else patch({ error: text || null, ...offset })
      return
    }
    case 'added':
      return answered(e)
    case 'kicked':
      return
    case 'left':
      inFlight.clear()
      return setState({ room: { ...IDLE_ROOM, pendingLink: room().pendingLink, error: leftText(e.reason) ?? room().error } })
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
