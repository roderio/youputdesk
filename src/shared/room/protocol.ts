/**
 * What the app and the relay say to each other over the room's WebSocket, as JSON. The relay trusts nothing it
 * receives: parseClientMessage checks every field and keeps only the ones it knows.
 */
import { can } from './members'
import type { JoinMode, QueueItem, Room, RoomError } from './types'

export const PROTOCOL_VERSION = 1
/** Longer messages are refused before parsing. */
export const MAX_MESSAGE_BYTES = 8 * 1024

export type NewItem = Omit<QueueItem, 'uid' | 'addedBy'>

export type ClientMessage =
  | { t: 'hello'; v: number; clientId: string; name: string; create?: boolean; key?: string }
  | { t: 'leave' | 'adEnd' | 'ping' }
  | { t: 'accept' | 'deny' | 'kick' | 'continueWithout'; id: string }
  | { t: 'setRole'; id: string; role: 'officer' | 'member' }
  | { t: 'setMode'; mode: JoinMode }
  | { t: 'setEveryoneControls'; on: boolean }
  | { t: 'add' | 'playNow'; item: NewItem }
  | { t: 'remove'; uid: string }
  | { t: 'move'; uid: string; to: number }
  | { t: 'play' | 'pause' | 'skip' | 'ended' | 'loaded' | 'cantPlay'; seq: number }
  | { t: 'seek'; seq: number; position: number }
  | { t: 'adStart'; timeLeft: number; skippable: boolean; skippableIn: number | null }

/** The room as one member sees it: never who was kicked, and join requests only for those who can accept them. */
export type RoomView = Omit<Room, 'banned' | 'requests'> & { requests: Room['requests'] | null }

export type ServerMessage =
  | { t: 'welcome'; you: string; view: RoomView; serverNow: number }
  | { t: 'view'; view: RoomView; serverNow: number }
  | { t: 'pending'; serverNow: number }
  | { t: 'error'; error: RoomError | 'version' | 'room-not-found'; serverNow: number }
  | { t: 'kicked' }
  | { t: 'pong'; serverNow: number }

/** Refusals of a hello: the relay hangs up, and trying again won't help. */
const FINAL_REFUSALS = new Set(['version', 'room-not-found', 'banned', 'full', 'not-allowed'])

/**
 * Whether an error ends the attempt to be in the room. Only an answer to this connection's hello is final: before its
 * welcome (waiting to be let in counts as before), whatever happened on earlier connections. After it, the same errors
 * are just refused commands.
 */
export function isFinalRefusal(error: string, welcomedOnThisConnection: boolean): boolean {
  return !welcomedOnThisConnection && FINAL_REFUSALS.has(error)
}

const MAX_SECONDS = 43_200
const ID = /^[\w-]{1,64}$/
const VIDEO_ID = /^[\w-]{11}$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const id = (v: unknown): string | null => (typeof v === 'string' && ID.test(v) ? v : null)
const num = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null)
const int = (v: unknown, min: number, max: number): number | null => (Number.isInteger(v) ? num(v, min, max) : null)
const text = (v: unknown, min: number, max: number): string | null => {
  if (typeof v !== 'string') return null
  const s = v.trim()
  return s.length >= min && s.length <= max ? s : null
}

function item(v: unknown): NewItem | null {
  if (!isObj(v) || typeof v.videoId !== 'string' || !VIDEO_ID.test(v.videoId)) return null
  const title = text(v.title, 1, 200)
  const artist = text(v.artist, 0, 200)
  const duration = num(v.duration, 0, MAX_SECONDS)
  return title !== null && artist !== null && duration !== null ? { videoId: v.videoId, title, artist, duration } : null
}

/** A checked message, or null for anything malformed, unknown or too long. */
export function parseClientMessage(raw: string): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES) return null
  let m: unknown
  try {
    m = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObj(m) || typeof m.t !== 'string') return null
  const t = m.t
  switch (t) {
    case 'hello': {
      const v = int(m.v, 0, 1_000_000)
      const clientId = id(m.clientId)
      const name = text(m.name, 1, 32)
      if (v === null || clientId === null || name === null) return null
      if (m.create !== undefined && typeof m.create !== 'boolean') return null
      const key = m.key === undefined ? undefined : id(m.key)
      if (key === null) return null
      return { t, v, clientId, name, ...(m.create === undefined ? {} : { create: m.create }), ...(key === undefined ? {} : { key }) }
    }
    case 'leave':
    case 'adEnd':
    case 'ping':
      return { t }
    case 'accept':
    case 'deny':
    case 'kick':
    case 'continueWithout': {
      const target = id(m.id)
      return target === null ? null : { t, id: target }
    }
    case 'setRole': {
      const target = id(m.id)
      return target !== null && (m.role === 'officer' || m.role === 'member') ? { t, id: target, role: m.role } : null
    }
    case 'setMode':
      return m.mode === 'invite' || m.mode === 'accepted' || m.mode === 'public' ? { t, mode: m.mode } : null
    case 'setEveryoneControls':
      return typeof m.on === 'boolean' ? { t, on: m.on } : null
    case 'add':
    case 'playNow': {
      const it = item(m.item)
      return it === null ? null : { t, item: it }
    }
    case 'remove': {
      const uid = id(m.uid)
      return uid === null ? null : { t, uid }
    }
    case 'move': {
      const uid = id(m.uid)
      const to = int(m.to, 0, 1000)
      return uid === null || to === null ? null : { t, uid, to }
    }
    case 'play':
    case 'pause':
    case 'skip':
    case 'ended':
    case 'loaded':
    case 'cantPlay': {
      const seq = int(m.seq, 0, Number.MAX_SAFE_INTEGER)
      return seq === null ? null : { t, seq }
    }
    case 'seek': {
      const seq = int(m.seq, 0, Number.MAX_SAFE_INTEGER)
      const position = num(m.position, 0, MAX_SECONDS)
      return seq === null || position === null ? null : { t, seq, position }
    }
    case 'adStart': {
      const timeLeft = num(m.timeLeft, 0, 3600)
      const skippableIn = m.skippableIn === null ? null : num(m.skippableIn, 0, 3600)
      if (timeLeft === null || typeof m.skippable !== 'boolean' || (m.skippableIn !== null && skippableIn === null)) return null
      return { t, timeLeft, skippable: m.skippable, skippableIn }
    }
    default:
      return null
  }
}

export function viewFor(room: Room, memberId: string): RoomView {
  const { banned: _banned, requests, ...rest } = room
  return { ...rest, requests: can(room, memberId, 'accept') ? requests : null }
}

export const serverMessage = (m: ServerMessage): string => JSON.stringify(m)
