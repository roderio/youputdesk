/**
 * Listening Rooms: the one WebSocket to the room relay. Main owns it, so it survives page reloads and YouTube Music's
 * own navigation. The page sends room commands through here and gets every relay message back as a RoomEvent.
 */
import { app, ipcMain } from 'electron'
import { randomBytes, randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { ROOM_RELAY_URL } from '../shared/config'
import { IPC, type RoomEvent } from '../shared/ipc'
import { parseNote } from '../shared/room/adding'
import { backoff } from '../shared/room/backoff'
import { relayAddress } from '../shared/room/links'
import { isFinalRefusal, parseClientMessage, PROTOCOL_VERSION, type ClientMessage, type RoomView, type ServerMessage } from '../shared/room/protocol'
import { allows } from '../shared/settings'
import { ctx } from './context'
import { store } from './store'

const PING_MS = 20_000

interface Current {
  roomId: string
  /** Ask the relay to create the room if it doesn't exist (only the first connection of the person who started it). */
  create: boolean
  /** The invite key from the link that brought us here, if it had one (it lets us into an invite-only room). */
  key?: string
  you: string | null
  view: RoomView | null
}

/** 'view' fires on every room change; 'left' when we're out of the room for any reason. */
export const roomEvents = new EventEmitter<{ view: [Current]; left: [] }>()

let current: Current | null = null
let ws: WebSocket | null = null
let attempt = 0
let retryTimer: NodeJS.Timeout | undefined
let pingTimer: NodeJS.Timeout | undefined
let signedIn = false
/** Relay clock minus ours, from the last relay message. */
let lastOffset = 0
/** The current connection has had its welcome (so an error on it is a refused command, not a refused hello). */
let welcomed = false
/** A room from an invite link, kept until a join happens (or the app quits), so it survives the page reloading. */
let invite: string | null = null
/** Invite keys from links opened this run, by room. Main keeps them; the page only ever sees the room ID. */
const inviteKeys = new Map<string, string>()
/** The page's notes for the room it's in (see IPC.roomNoteGet). Here so a page reload keeps them; gone on leaving. */
const notes = new Map<string, NonNullable<ReturnType<typeof parseNote>>>()
/** Plenty for every playlist someone adds in one sitting. */
const MAX_NOTES = 500

export const currentRoom = (): Readonly<Current> | null => current

/** Development builds only: treat a test profile as signed in, so two local profiles can try rooms without Google accounts. */
export const assumeSignedIn = (): boolean => !app.isPackaged && process.env.YOUPUTDESK_ROOM_ASSUME_SIGNED_IN === '1'

const relayUrl = (): string | null => relayAddress(ROOM_RELAY_URL, process.env.YOUPUTDESK_ROOM_RELAY, app.isPackaged)

function clientId(): string {
  let id = store.get('roomClient.id')
  if (!id) {
    id = randomUUID()
    store.set('roomClient.id', id)
  }
  return id
}

const toPage = (e: RoomEvent): void => ctx.main?.webContents.send(IPC.roomEvent, e)

/** Rooms are on, YouTube Music is signed in, and there's a name to show. */
const ready = (): boolean => allows(store.store, 'rooms') && (signedIn || assumeSignedIn()) && store.get('room.name').trim().length > 0

export function joinRoom(roomId: string | 'new'): void {
  if (!relayUrl()) return toPage({ t: 'left', reason: 'unavailable' })
  if (!ready()) return toPage({ t: 'left', reason: 'refused' })
  invite = null
  leaveRoom(false)
  const isNew = roomId === 'new'
  const key = isNew ? undefined : inviteKeys.get(roomId)
  current = { roomId: isNew ? randomBytes(16).toString('base64url') : roomId, create: isNew, you: null, view: null, ...(key ? { key } : {}) }
  attempt = 0
  connect()
}

/** An invite link was opened: the page takes it from here (now, or when it next loads). */
export function openInvite(roomId: string, key?: string): void {
  if (key) inviteKeys.set(roomId, key)
  invite = current?.roomId === roomId ? null : roomId
  ctx.main?.webContents.send(IPC.roomLink, roomId)
}

/** Leave the room, telling the relay when we can. */
export function leaveRoom(notify = true): void {
  const was = current
  current = null
  notes.clear()
  clearTimeout(retryTimer)
  clearInterval(pingTimer)
  const socket = ws
  ws = null
  if (socket) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ t: 'leave' }))
    socket.close(1000)
  }
  if (was && notify) end('you')
}

function end(reason: Extract<RoomEvent, { t: 'left' }>['reason']): void {
  current = null
  notes.clear()
  toPage({ t: 'left', reason })
  roomEvents.emit('left')
}

function connect(): void {
  const room = current
  if (!room) return
  toPage({ t: 'connection', state: attempt === 0 ? 'connecting' : 'reconnecting' })
  const url = relayUrl()
  if (!url) return end('unavailable')
  const socket = new WebSocket(`${url}/rooms/${room.roomId}`)
  ws = socket
  welcomed = false
  socket.addEventListener('open', () => {
    if (ws !== socket) return
    socket.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, clientId: clientId(), name: store.get('room.name').trim().slice(0, 32), ...(room.create ? { create: true } : {}), ...(room.key ? { key: room.key } : {}) }))
    clearInterval(pingTimer)
    pingTimer = setInterval(() => socket.readyState === WebSocket.OPEN && socket.send('{"t":"ping"}'), PING_MS)
  })
  socket.addEventListener('message', (e) => {
    if (ws === socket && typeof e.data === 'string') received(e.data)
  })
  socket.addEventListener('close', () => {
    if (ws !== socket) return
    ws = null
    clearInterval(pingTimer)
    if (!current) return
    attempt++
    toPage({ t: 'connection', state: 'reconnecting' })
    retryTimer = setTimeout(connect, backoff(attempt))
  })
}

function received(data: string): void {
  let m: ServerMessage
  try {
    m = JSON.parse(data)
  } catch {
    return
  }
  const room = current
  if (!room || typeof m !== 'object' || m === null || typeof m.t !== 'string') return
  const serverOffset = 'serverNow' in m && typeof m.serverNow === 'number' ? m.serverNow - Date.now() : undefined
  if (serverOffset !== undefined) lastOffset = serverOffset
  if (m.t === 'welcome' || m.t === 'view') {
    attempt = 0
    // Only the first connection creates; a reconnect must find the room still there.
    room.create = false
    if (m.t === 'welcome') {
      room.you = m.you
      welcomed = true
    }
    room.view = m.view
    roomEvents.emit('view', room)
  }
  toPage({ ...m, serverOffset })
  if (m.t === 'welcome') toPage({ t: 'connection', state: 'open' })
  if (m.t === 'kicked') {
    leaveRoom(false)
    end('kicked')
  } else if (m.t === 'error' && isFinalRefusal(m.error, welcomed)) {
    leaveRoom(false)
    end(m.error === 'room-not-found' ? 'ended' : 'refused')
  }
}

/** Send a room command from the page, if it's well-formed. The page never says hello; main does. */
function command(raw: unknown): void {
  const m = parseClientMessage(JSON.stringify(raw ?? null)) as ClientMessage | null
  if (!m || m.t === 'hello' || !ws || ws.readyState !== WebSocket.OPEN) return
  ws.send(JSON.stringify(m))
}

/** Only our own page's top frame may drive the room. */
const fromMain = (e: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean =>
  !!ctx.main && e.sender === ctx.main.webContents && e.senderFrame === ctx.main.webContents.mainFrame

export function setupRoom(): void {
  ipcMain.on(IPC.roomJoin, (e, roomId: unknown) => {
    if (fromMain(e) && typeof roomId === 'string' && (roomId === 'new' || /^[A-Za-z0-9_-]{22}$/.test(roomId))) joinRoom(roomId)
  })
  ipcMain.on(IPC.roomLeave, (e) => fromMain(e) && leaveRoom())
  // A reloaded page (YouTube Music's own navigation can reload it) asks where it was.
  ipcMain.handle(IPC.roomResume, (e): RoomEvent | null => {
    if (!fromMain(e) || !current) return null
    const serverNow = Date.now() + lastOffset
    if (current.you && current.view) return { t: 'welcome', you: current.you, view: current.view, serverNow, serverOffset: lastOffset }
    return current.create ? { t: 'connection', state: 'connecting' } : { t: 'pending', serverNow, serverOffset: lastOffset }
  })
  ipcMain.on(IPC.roomCommand, (e, m: unknown) => fromMain(e) && command(m))
  ipcMain.handle(IPC.roomNoteGet, (e, key: unknown) => (fromMain(e) && current && typeof key === 'string' ? notes.get(key) ?? null : null))
  ipcMain.on(IPC.roomNoteSet, (e, key: unknown, value: unknown) => {
    const note = fromMain(e) && current ? parseNote(key, value) : null
    if (!note || (notes.size >= MAX_NOTES && !notes.has(key as string))) return
    notes.set(key as string, note)
  })
  ipcMain.handle(IPC.roomLinkGet, (e): string | null => (fromMain(e) ? invite : null))
  ipcMain.on(IPC.roomLinkClear, (e) => {
    if (fromMain(e)) invite = null
  })
  ipcMain.on(IPC.signedIn, (e, value: unknown) => {
    if (!fromMain(e) || typeof value !== 'boolean') return
    signedIn = value
    if (!value && current && !assumeSignedIn()) {
      leaveRoom(false)
      end('signed-out')
    }
  })
  // Turning rooms off (or withdrawing consent) leaves the room at once.
  store.onDidChange('privacy', () => {
    if (current && !allows(store.store, 'rooms')) leaveRoom()
  })
  app.on('before-quit', () => leaveRoom(false))
}
