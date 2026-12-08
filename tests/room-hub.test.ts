import { beforeEach, describe, expect, it } from 'vitest'
import { Hub, type HubIO } from '../relay/src/hub'
import type { Room } from '../src/shared/room/types'

const ID = 'AAAAAAAAAAAAAAAAAAAAAA'
const item = { videoId: 'dQw4w9WgXcQ', title: 'A song', artist: 'Someone', duration: 212 }

class FakeIO implements HubIO {
  t = 1_000_000
  sent: { conn: string; msg: any }[] = []
  closed: string[] = []
  saved: (Room | null)[] = []
  alarm: number | null = null
  private n = 0
  send = (conn: string, data: string) => void this.sent.push({ conn, msg: JSON.parse(data) })
  close = (conn: string) => void this.closed.push(conn)
  save = (room: Room | null) => void this.saved.push(room === null ? null : structuredClone(room))
  setAlarm = (at: number | null) => void (this.alarm = at)
  now = () => this.t
  uid = () => `u${++this.n}`
  to = (conn: string) => this.sent.filter((s) => s.conn === conn).map((s) => s.msg)
  last = (conn: string) => this.to(conn).at(-1)
  clear = () => void (this.sent = [])
}

const say = (hub: Hub, conn: string, m: object) => hub.message(conn, JSON.stringify(m))
const hello = (clientId: string, name: string, create = false) => ({ t: 'hello', v: 1, clientId, name, ...(create ? { create } : {}) })

let io: FakeIO
let hub: Hub
beforeEach(() => {
  io = new FakeIO()
  hub = new Hub(io)
})

/** Host "h" on connection c1 creates the room. */
function started(): void {
  hub.open(ID, 'c1')
  say(hub, 'c1', hello('h', 'Host', true))
}

describe('joining', () => {
  it('creates the room for the first hello with create', () => {
    started()
    const w = io.last('c1')
    expect(w).toMatchObject({ t: 'welcome', you: 'h', serverNow: io.t })
    expect(w.view.members.map((m: any) => m.id)).toEqual(['h'])
    expect(io.saved.at(-1)?.id).toBe(ID)
  })

  it('says the room has ended when joining one that does not exist', () => {
    hub.open(ID, 'c1')
    say(hub, 'c1', hello('s', 'Sam'))
    expect(io.last('c1')).toMatchObject({ t: 'error', error: 'room-not-found' })
    expect(io.closed).toContain('c1')
  })

  it('makes a newcomer wait for approval, then welcomes them', () => {
    started()
    hub.open(ID, 'c2')
    say(hub, 'c2', hello('s', 'Sam'))
    expect(io.last('c2')).toMatchObject({ t: 'pending' })
    expect(io.last('c1').view.requests).toEqual([{ id: 's', name: 'Sam', at: io.t }])
    say(hub, 'c1', { t: 'accept', id: 's' })
    expect(io.last('c2')).toMatchObject({ t: 'welcome', you: 's' })
    expect(io.last('c1').view.members.map((m: any) => m.id)).toEqual(['h', 's'])
  })

  it('tells a denied person and closes their connection', () => {
    started()
    hub.open(ID, 'c2')
    say(hub, 'c2', hello('s', 'Sam'))
    say(hub, 'c1', { t: 'deny', id: 's' })
    expect(io.last('c2')).toMatchObject({ t: 'error', error: 'not-allowed' })
    expect(io.closed).toContain('c2')
  })

  it('drops the request when the person waiting gives up', () => {
    started()
    hub.open(ID, 'c2')
    say(hub, 'c2', hello('s', 'Sam'))
    hub.closed('c2')
    expect(io.last('c1').view.requests).toEqual([])
  })

  it('refuses an app speaking another protocol version', () => {
    started()
    hub.open(ID, 'c2')
    say(hub, 'c2', { t: 'hello', v: 2, clientId: 's', name: 'Sam' })
    expect(io.last('c2')).toMatchObject({ t: 'error', error: 'version' })
    expect(io.closed).toContain('c2')
  })

  // Review Focus 5: the same person opening the app twice, or reconnecting before the old socket notices.
  it('replaces the old connection when the same person connects again', () => {
    started()
    hub.open(ID, 'c9')
    say(hub, 'c9', hello('h', 'Host'))
    expect(io.closed).toContain('c1')
    expect(io.last('c9')).toMatchObject({ t: 'welcome', you: 'h' })
    expect(io.last('c9').view.members).toHaveLength(1)
    // The old connection closing late doesn't mark the host as gone.
    hub.closed('c1')
    expect(io.last('c9').view.members[0].connected).toBe(true)
  })
})

describe('in the room', () => {
  function withSam(): void {
    started()
    say(hub, 'c1', { t: 'setMode', mode: 'public' })
    hub.open(ID, 'c2')
    say(hub, 'c2', hello('s', 'Sam'))
    io.clear()
  }

  it('sends everyone the new view after a change', () => {
    withSam()
    say(hub, 'c2', { t: 'add', item })
    for (const c of ['c1', 'c2']) expect(io.last(c).view.playback.item).toMatchObject({ uid: 'u1', addedBy: 's' })
  })

  // Review Focus 4.
  it('answers a bad message with an error to the sender only, and changes nothing', () => {
    withSam()
    const before = io.saved.length
    hub.message('c2', '{"t":"add","item":{"videoId":"<bad>"}}')
    expect(io.sent).toEqual([{ conn: 'c2', msg: { t: 'error', error: 'bad-input', serverNow: io.t } }])
    expect(io.saved.length).toBe(before)
  })

  it('answers a refused action with an error to the sender only', () => {
    withSam()
    say(hub, 'c2', { t: 'setMode', mode: 'invite' })
    expect(io.sent).toEqual([{ conn: 'c2', msg: { t: 'error', error: 'not-allowed', serverNow: io.t } }])
  })

  it('tells a kicked member, closes them, and refuses them later', () => {
    withSam()
    say(hub, 'c1', { t: 'kick', id: 's' })
    expect(io.last('c2')).toEqual({ t: 'kicked' })
    expect(io.closed).toContain('c2')
    hub.open(ID, 'c3')
    say(hub, 'c3', hello('s', 'Sam'))
    expect(io.last('c3')).toMatchObject({ t: 'error', error: 'banned' })
  })

  it('marks a dropped member as reconnecting and removes them after 30 seconds', () => {
    withSam()
    hub.closed('c2')
    expect(io.last('c1').view.members[1]).toMatchObject({ id: 's', connected: false })
    expect(io.alarm).toBe(io.t + 30_000)
    io.t += 30_000
    hub.alarm()
    expect(io.last('c1').view.members.map((m: any) => m.id)).toEqual(['h'])
  })

  it('sets an alarm for the end of a load hold', () => {
    withSam()
    say(hub, 'c1', { t: 'playNow', item })
    expect(io.alarm).toBe(io.t + 5_000)
  })

  it('deletes the room when the last member leaves', () => {
    started()
    say(hub, 'c1', { t: 'leave' })
    expect(io.saved.at(-1)).toBeNull()
    expect(io.closed).toContain('c1')
  })

  it('answers pings', () => {
    withSam()
    say(hub, 'c2', { t: 'ping' })
    expect(io.sent).toEqual([{ conn: 'c2', msg: { t: 'pong', serverNow: io.t } }])
  })
})

// Review Focus 2: a deploy or eviction restarts the relay mid-room.
describe('restarting', () => {
  it('picks the room up again from what it saved', () => {
    started()
    say(hub, 'c1', { t: 'add', item })
    say(hub, 'c1', { t: 'add', item: { ...item, title: 'Next' } })
    const saved = io.saved.at(-1)!
    const io2 = new FakeIO()
    io2.t = io.t + 1000
    const hub2 = new Hub(io2)
    hub2.restore(structuredClone(saved))
    hub2.open(ID, 'c5')
    say(hub2, 'c5', hello('h', 'Host'))
    const w = io2.last('c5')
    expect(w).toMatchObject({ t: 'welcome', you: 'h' })
    expect(w.view.playback.item.title).toBe('A song')
    expect(w.view.queue.map((q: any) => q.title)).toEqual(['Next'])
  })

  it('treats everyone as reconnecting after a restart until they come back', () => {
    started()
    const hub2 = new Hub(io)
    hub2.restore(structuredClone(io.saved.at(-1)!))
    expect(io.alarm).toBe(io.t + 30_000)
  })
})

describe('waking from hibernation', () => {
  it('keeps members whose connections are still open', () => {
    started()
    say(hub, 'c1', { t: 'setMode', mode: 'public' })
    hub.open(ID, 'c2')
    say(hub, 'c2', hello('s', 'Sam'))
    const hub2 = new Hub(io)
    hub2.reattach('c1', { clientId: 'h', pending: false })
    hub2.restore(structuredClone(io.saved.at(-1)!), ['h'])
    io.clear()
    say(hub2, 'c1', { t: 'ping' })
    hub2.alarm()
    // Sam has no open connection, so only Sam is reconnecting.
    io.t += 30_000
    hub2.alarm()
    expect(io.last('c1').view.members.map((m: any) => m.id)).toEqual(['h'])
  })
})
