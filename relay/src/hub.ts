/**
 * One room's switchboard: connections in, room changes through the shared state machine, views out. It knows nothing
 * about Cloudflare; the Durable Object in index.ts hands it connections, storage and an alarm.
 */
import { accept, deny, disconnect, expire, findMember, join, kick, leave, newRoom, requestJoin, setEveryoneControls, setMode, setRole } from '../../src/shared/room/members'
import { add, adEnd, adStart, cantPlay, continueWithout, ended, loaded, move, pause, play, playNow, remove, seek, skip, tick } from '../../src/shared/room/playback'
import { parseClientMessage, PROTOCOL_VERSION, serverMessage, viewFor, type ClientMessage, type ServerMessage } from '../../src/shared/room/protocol'
import { GRACE_MS, type Result, type Room, type RoomError } from '../../src/shared/room/types'

export interface HubIO {
  send(connId: string, data: string): void
  close(connId: string): void
  /** Persist the room; null when it has ended. */
  save(room: Room | null): void
  /** When the hub next needs alarm() called, or null for never. */
  setAlarm(at: number | null): void
  now(): number
  /** A fresh ID for a queued song. */
  uid(): string
}

export interface Conn {
  /** Set once the hello is accepted. */
  clientId: string | null
  /** Waiting for the host to let them in. */
  pending: boolean
}

export class Hub {
  private room: Room | null = null
  private roomId = ''
  private conns = new Map<string, Conn>()

  constructor(private io: HubIO) {}

  /**
   * After a restart: the room as saved. Members without a live connection (`live`, from connections still open after
   * hibernation) get the usual time to come back.
   */
  restore(room: Room | null, live: string[] = []): void {
    if (!room) return
    const now = this.io.now()
    this.roomId = room.id
    let r = room
    for (const m of room.members) if (!live.includes(m.id) && m.connected) r = disconnect(r, m.id, now)
    this.room = r
    this.io.setAlarm(this.nextAlarm())
  }

  /** After the Durable Object wakes from hibernation: connections that are still open. */
  reattach(connId: string, conn: Conn): void {
    this.conns.set(connId, conn)
  }

  connInfo(connId: string): Conn | undefined {
    return this.conns.get(connId)
  }

  open(roomId: string, connId: string): void {
    this.roomId ||= roomId
    this.conns.set(connId, { clientId: null, pending: false })
  }

  message(connId: string, raw: string): void {
    const conn = this.conns.get(connId)
    if (!conn) return
    const m = parseClientMessage(raw)
    if (!m) return this.error(connId, 'bad-input')
    if (m.t === 'ping') return this.send(connId, { t: 'pong', serverNow: this.io.now() })
    if (conn.clientId === null) return m.t === 'hello' ? this.hello(connId, conn, m) : this.error(connId, 'bad-input')
    if (conn.pending) {
      if (m.t === 'leave') this.dropRequest(connId, conn.clientId)
      else this.error(connId, 'not-allowed')
      return
    }
    this.command(connId, conn.clientId, m)
  }

  closed(connId: string): void {
    const conn = this.conns.get(connId)
    this.conns.delete(connId)
    if (!conn?.clientId || !this.room) return
    if (conn.pending) return this.dropRequest(null, conn.clientId)
    // Another connection of theirs is still open (they reconnected before this one noticed).
    if (this.connsOf(conn.clientId).length > 0) return
    if (findMember(this.room, conn.clientId)) this.commit(disconnect(this.room, conn.clientId, this.io.now()))
  }

  alarm(): number | null {
    if (this.room) this.commit(tick(expire(this.room, this.io.now()), this.io.now()))
    return this.nextAlarm()
  }

  private hello(connId: string, conn: Conn, m: Extract<ClientMessage, { t: 'hello' }>): void {
    if (m.v !== PROTOCOL_VERSION) return this.refuse(connId, 'version')
    const now = this.io.now()
    const who = { id: m.clientId, name: m.name }
    if (!this.room) {
      if (!m.create) return this.refuse(connId, 'room-not-found')
      this.bind(connId, conn, m.clientId, false)
      return this.commit(newRoom(this.roomId, who, now), connId)
    }
    const r = join(this.room, who, now)
    if (r.ok) {
      this.bind(connId, conn, m.clientId, false)
      return this.commit(r.room, connId)
    }
    if (r.error === 'needs-approval') {
      this.bind(connId, conn, m.clientId, true)
      this.send(connId, { t: 'pending', serverNow: now })
      return this.commit(requestJoin(this.room, who, now))
    }
    this.refuse(connId, r.error)
  }

  private command(connId: string, by: string, m: ClientMessage): void {
    const room = this.room
    if (!room) return this.refuse(connId, 'room-not-found')
    const now = this.io.now()
    let r: Result
    switch (m.t) {
      case 'leave':
        this.conns.delete(connId)
        this.io.close(connId)
        return this.commit(leave(room, by, now))
      case 'accept':
        r = accept(room, by, m.id, now)
        if (r.ok) for (const c of this.connsOf(m.id)) this.conns.get(c)!.pending = false
        return this.apply(connId, r, this.connsOf(m.id))
      case 'deny':
        r = deny(room, by, m.id)
        if (r.ok) for (const c of this.connsOf(m.id)) this.refuse(c, 'not-allowed')
        return this.apply(connId, r)
      case 'kick':
        r = kick(room, by, m.id)
        if (r.ok) for (const c of this.connsOf(m.id)) {
          this.send(c, { t: 'kicked' })
          this.conns.delete(c)
          this.io.close(c)
        }
        return this.apply(connId, r)
      case 'setRole':
        return this.apply(connId, setRole(room, by, m.id, m.role))
      case 'setMode':
        return this.apply(connId, setMode(room, by, m.mode))
      case 'setEveryoneControls':
        return this.apply(connId, setEveryoneControls(room, by, m.on))
      case 'add':
        return this.apply(connId, add(room, by, m.item, this.io.uid(), now))
      case 'playNow':
        return this.apply(connId, playNow(room, by, m.item, this.io.uid(), now))
      case 'remove':
        return this.apply(connId, remove(room, by, m.uid))
      case 'move':
        return this.apply(connId, move(room, by, m.uid, m.to))
      case 'play':
        return this.apply(connId, play(room, by, m.seq, now))
      case 'pause':
        return this.apply(connId, pause(room, by, m.seq, now))
      case 'seek':
        return this.apply(connId, seek(room, by, m.seq, m.position, now))
      case 'skip':
        return this.apply(connId, skip(room, by, m.seq, now))
      case 'ended':
        return this.apply(connId, ended(room, by, m.seq, now))
      case 'loaded':
        return this.apply(connId, loaded(room, by, m.seq, now))
      case 'cantPlay':
        return this.apply(connId, cantPlay(room, by, m.seq, now))
      case 'adStart':
        return this.apply(connId, adStart(room, by, { timeLeft: m.timeLeft, skippable: m.skippable, skippableIn: m.skippableIn }, now))
      case 'adEnd':
        return this.apply(connId, adEnd(room, by, now))
      case 'continueWithout':
        return this.apply(connId, continueWithout(room, by, m.id, now))
      default:
        return this.error(connId, 'bad-input')
    }
  }

  /** A result from the state machine: errors go to the sender alone; a change goes to everyone. */
  private apply(connId: string, r: Result, welcome: string[] = []): void {
    if (!r.ok) return this.error(connId, r.error)
    this.commit(r.room, ...welcome)
  }

  /** Store the new room and send every member their view. `welcomed` connections get a welcome instead. */
  private commit(next: Room, ...welcomed: string[]): void {
    const now = this.io.now()
    const room = tick(next, now)
    if (room.members.length === 0) {
      this.room = null
      this.io.save(null)
      this.io.setAlarm(null)
      for (const c of [...this.conns.keys()]) this.io.close(c)
      this.conns.clear()
      return
    }
    this.room = room
    this.io.save(room)
    this.io.setAlarm(this.nextAlarm())
    for (const [c, conn] of this.conns) {
      if (!conn.clientId || conn.pending || !findMember(room, conn.clientId)) continue
      const view = viewFor(room, conn.clientId)
      this.send(c, welcomed.includes(c) ? { t: 'welcome', you: conn.clientId, view, serverNow: now } : { t: 'view', view, serverNow: now })
    }
  }

  private nextAlarm(): number | null {
    if (!this.room) return null
    const times = this.room.members.filter((m) => m.disconnectedAt !== null).map((m) => m.disconnectedAt! + GRACE_MS)
    if (this.room.playback.loadHoldUntil !== null) times.push(this.room.playback.loadHoldUntil)
    return times.length ? Math.min(...times) : null
  }

  private bind(connId: string, conn: Conn, clientId: string, pending: boolean): void {
    // The same person on an older connection: that one is replaced.
    for (const c of this.connsOf(clientId)) {
      if (c === connId) continue
      this.conns.delete(c)
      this.io.close(c)
    }
    conn.clientId = clientId
    conn.pending = pending
  }

  private dropRequest(connId: string | null, clientId: string): void {
    if (connId) {
      this.conns.delete(connId)
      this.io.close(connId)
    }
    if (this.room) this.commit({ ...this.room, requests: this.room.requests.filter((r) => r.id !== clientId) })
  }

  private connsOf(clientId: string): string[] {
    return [...this.conns].filter(([, c]) => c.clientId === clientId).map(([id]) => id)
  }

  private send(connId: string, m: ServerMessage): void {
    this.io.send(connId, serverMessage(m))
  }

  private error(connId: string, error: RoomError): void {
    this.send(connId, { t: 'error', error, serverNow: this.io.now() })
  }

  /** Error, then hang up. */
  private refuse(connId: string, error: RoomError | 'version' | 'room-not-found'): void {
    this.send(connId, { t: 'error', error, serverNow: this.io.now() })
    this.conns.delete(connId)
    this.io.close(connId)
  }
}
