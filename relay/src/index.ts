/**
 * The Worker routes `GET /rooms/<id>` WebSocket upgrades to that room's Durable Object. The object keeps the room in
 * storage and uses hibernatable WebSockets, so a quiet room costs nothing while everyone is just listening.
 */
import { DurableObject } from 'cloudflare:workers'
import { createHmac } from 'node:crypto'
import type { Room } from '../../src/shared/room/types'
import { Hub, type Conn } from './hub'

interface Env {
  ROOM: DurableObjectNamespace<RoomObject>
}

/** 16 random bytes, base64url: unguessable, and the same shape the app makes. */
const ROOM_ID = /^[A-Za-z0-9_-]{22}$/
/** Messages per connection per window before it's cut off. */
const RATE = { max: 60, windowMs: 10_000 }

interface Attachment extends Conn {
  connId: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/') return new Response('YouputDesk rooms relay\n', { headers: { 'content-type': 'text/plain' } })
    const match = /^\/rooms\/([^/]+)$/.exec(url.pathname)
    if (!match || !ROOM_ID.test(match[1])) return new Response('Not found\n', { status: 404 })
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket\n', { status: 426 })
    return env.ROOM.get(env.ROOM.idFromName(match[1])).fetch(request)
  },
}

export class RoomObject extends DurableObject<Env> {
  private hub: Hub
  private sockets = new Map<string, WebSocket>()
  private rate = new Map<string, { start: number; count: number }>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.hub = new Hub({
      send: (connId, data) => {
        try {
          this.sockets.get(connId)?.send(data)
        } catch {
          // The socket is already closing; its close event tidies up.
        }
      },
      close: (connId) => {
        const ws = this.sockets.get(connId)
        this.sockets.delete(connId)
        try {
          ws?.close(1000, 'bye')
        } catch {
          // Already closed.
        }
      },
      save: (room) => void (room ? this.ctx.storage.put('room', room) : this.ctx.storage.deleteAll()),
      setAlarm: (at) => void (at === null ? this.ctx.storage.deleteAlarm() : this.ctx.storage.setAlarm(at)),
      now: () => Date.now(),
      uid: () => crypto.randomUUID(),
      newKey: () => crypto.randomUUID(),
      // Keyed by the room: one app gets unrelated IDs in different rooms, and the ID can't be turned back into the secret.
      remember: (connId, conn) => this.sockets.get(connId)?.serializeAttachment({ connId, ...conn } satisfies Attachment),
      memberId: (secret, roomId) => createHmac('sha256', roomId).update(secret).digest('base64url').slice(0, 22),
    })
    // Waking from hibernation: sockets that stayed open come back with what we attached to them.
    ctx.blockConcurrencyWhile(async () => {
      const live: string[] = []
      for (const ws of this.ctx.getWebSockets()) {
        const a = ws.deserializeAttachment() as Attachment | null
        if (!a) continue
        this.sockets.set(a.connId, ws)
        this.hub.reattach(a.connId, { memberId: a.memberId, pending: a.pending, openedAt: a.openedAt })
        if (a.memberId && !a.pending) live.push(a.memberId)
      }
      this.hub.restore((await this.ctx.storage.get<Room>('room')) ?? null, live)
    })
  }

  async fetch(request: Request): Promise<Response> {
    const roomId = new URL(request.url).pathname.split('/').pop()!
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    const connId = crypto.randomUUID()
    this.sockets.set(connId, server)
    this.hub.open(roomId, connId)
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const connId = this.connOf(ws)
    if (!connId) return
    if (typeof message !== 'string' || this.overLimit(connId)) {
      this.hub.closed(connId)
      this.sockets.delete(connId)
      ws.close(1008, 'too many messages')
      return
    }
    this.hub.message(connId, message)
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.gone(ws)
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.gone(ws)
  }

  async alarm(): Promise<void> {
    this.hub.alarm()
  }

  private gone(ws: WebSocket): void {
    const connId = this.connOf(ws)
    if (!connId) return
    this.sockets.delete(connId)
    this.rate.delete(connId)
    this.hub.closed(connId)
  }

  private connOf(ws: WebSocket): string | null {
    return (ws.deserializeAttachment() as Attachment | null)?.connId ?? null
  }

  private overLimit(connId: string): boolean {
    const now = Date.now()
    const r = this.rate.get(connId)
    if (!r || now - r.start > RATE.windowMs) {
      this.rate.set(connId, { start: now, count: 1 })
      return false
    }
    r.count++
    return r.count > RATE.max
  }
}
