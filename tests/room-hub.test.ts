import { beforeEach, describe, expect, it } from 'vitest'
import { Hub, type Conn, type HubIO } from '../relay/src/hub'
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
  newKey = () => 'invite-key-0123456789'
  /** Plain by default so the tests read naturally; the member-ID tests swap in a one-way derivation. */
  memberId = (secret: string, _roomId: string) => secret
  /** What the Durable Object would have stored on each socket. */
  remembered = new Map<string, Conn>()
  remember = (conn: string, info: Conn) => void this.remembered.set(conn, structuredClone(info))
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

describe('invite key', () => {
  it('lets a hand-shared link into an invite-only room and makes a keyless one ask', () => {
    started()
    say(hub, 'c1', { t: 'setMode', mode: 'invite' })
    const key = io.last('c1').view.inviteKey
    expect(key).toBeTruthy()
    hub.open(ID, 'c2')
    say(hub, 'c2', { ...hello('s', 'Sam'), key })
    expect(io.last('c2')).toMatchObject({ t: 'welcome', you: 's' })
    hub.open(ID, 'c3')
    say(hub, 'c3', hello('x', 'Stranger'))
    expect(io.last('c3')).toMatchObject({ t: 'pending' })
  })
})

describe('limits', () => {
  it('turns away connections beyond 20 that have not said hello or are waiting to be let in', () => {
    started()
    for (let i = 0; i < 10; i++) {
      hub.open(ID, `w${i}`)
      say(hub, `w${i}`, hello(`s${i}`, `Stranger ${i}`))
    }
    for (let i = 0; i < 10; i++) hub.open(ID, `q${i}`)
    expect(io.closed).toEqual([])
    hub.open(ID, 'extra')
    expect(io.closed).toEqual(['extra'])
    // Members' own connections don't count.
    say(hub, 'c1', { t: 'accept', id: 's0' })
    hub.open(ID, 'next')
    expect(io.closed).toEqual(['extra'])
  })

  it('hangs up on a connection that says nothing for 10 seconds', () => {
    started()
    hub.open(ID, 'quiet')
    expect(io.alarm).toBe(io.t + 10_000)
    io.t += 10_000
    hub.alarm()
    expect(io.closed).toEqual(['quiet'])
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
  it('keeps a member let in by someone else, from what was stored on their socket', () => {
    started()
    hub.open(ID, 'c2')
    say(hub, 'c2', hello('s', 'Sam'))
    say(hub, 'c1', { t: 'accept', id: 's' })
    // Wake with only what each socket carried.
    const hub2 = new Hub(io)
    for (const [conn, info] of io.remembered) hub2.reattach(conn, info)
    const live = [...io.remembered.values()].filter((c) => c.memberId && !c.pending).map((c) => c.memberId!)
    hub2.restore(structuredClone(io.saved.at(-1)!), live)
    io.clear()
    say(hub2, 'c2', { t: 'add', item })
    expect(io.last('c2')).toMatchObject({ t: 'view' })
    expect(io.last('c2').view.members.map((m: any) => [m.name, m.connected])).toEqual([['Host', true], ['Sam', true]])
  })

  it('keeps members whose connections are still open', () => {
    started()
    say(hub, 'c1', { t: 'setMode', mode: 'public' })
    hub.open(ID, 'c2')
    say(hub, 'c2', hello('s', 'Sam'))
    const hub2 = new Hub(io)
    hub2.reattach('c1', { memberId: 'h', pending: false, openedAt: io.t })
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

describe('member IDs', () => {
  /** Like the relay: a one-way, per-room ID made from the app's secret. */
  const derive = (secret: string, roomId: string) => `p-${[...`${roomId}:${secret}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)}`
  beforeEach(() => {
    io.memberId = derive
  })

  it("never shows anyone an app's secret, only its member ID", () => {
    hub.open(ID, 'c1')
    say(hub, 'c1', hello('host-secret', 'Host', true))
    say(hub, 'c1', { t: 'setMode', mode: 'public' })
    hub.open(ID, 'c2')
    say(hub, 'c2', hello('sam-secret', 'Sam'))
    const all = JSON.stringify(io.sent)
    expect(all).not.toContain('host-secret')
    expect(all).not.toContain('sam-secret')
    expect(io.to('c1')[0]).toMatchObject({ t: 'welcome', you: derive('host-secret', ID) })
  })

  it("can't become the host by saying hello with the host's member ID", () => {
    hub.open(ID, 'c1')
    say(hub, 'c1', hello('host-secret', 'Host', true))
    say(hub, 'c1', { t: 'setMode', mode: 'public' })
    const hostId = io.last('c1').view.members[0].id
    hub.open(ID, 'c2')
    say(hub, 'c2', hello(hostId, 'Mallory'))
    const members = io.last('c1').view.members.map((m: any) => [m.name, m.role])
    expect(members).toEqual([['Host', 'host'], ['Mallory', 'member']])
    expect(io.closed).not.toContain('c1')
  })
})

describe('queue tools and voting', () => {
  function withTwo(): void {
    started()
    say(hub, 'c1', { t: 'setMode', mode: 'public' })
    hub.open(ID, 'c2')
    say(hub, 'c2', hello('s', 'Sam'))
    hub.open(ID, 'c3')
    say(hub, 'c3', hello('t', 'Tia'))
    io.clear()
  }
  const songs = (n: number) => Array.from({ length: n }, (_, i) => ({ ...item, videoId: `vid${String(i).padStart(8, '0')}`, title: `S${i}` }))

  it('addMany sends one view to everyone and an added answer to the sender', () => {
    withTwo()
    const saves = io.saved.length
    say(hub, 'c2', { t: 'addMany', items: songs(50) })
    expect(io.saved.length).toBe(saves + 1)
    for (const c of ['c1', 'c2', 'c3']) expect(io.to(c).filter((m) => m.t === 'view')).toHaveLength(1)
    expect(io.to('c2').filter((m) => m.t === 'added')).toEqual([{ t: 'added', added: 50, skipped: 0, full: false }])
    expect(io.to('c1').some((m) => m.t === 'added')).toBe(false)
  })

  it('answers added with nothing added when every song is already there, without a new view', () => {
    withTwo()
    say(hub, 'c1', { t: 'addMany', items: songs(3) })
    io.clear()
    say(hub, 'c2', { t: 'addMany', items: songs(3).slice(1) })
    expect(io.sent).toEqual([{ conn: 'c2', msg: { t: 'added', added: 0, skipped: 2, full: false } }])
  })

  it('answers a refused addMany with an error to the sender only', () => {
    withTwo()
    say(hub, 'c2', { t: 'addMany', items: [] })
    expect(io.sent.every((s) => s.conn === 'c2' && s.msg.t === 'error')).toBe(true)
    expect(io.sent).toHaveLength(1)
  })

  it('shuffle and setRepeat reach everyone', () => {
    withTwo()
    say(hub, 'c1', { t: 'addMany', items: songs(6) })
    io.clear()
    say(hub, 'c1', { t: 'shuffle' })
    say(hub, 'c1', { t: 'setRepeat', mode: 'queue' })
    for (const c of ['c1', 'c2', 'c3']) {
      expect(io.to(c).filter((m) => m.t === 'view')).toHaveLength(2)
      expect(io.last(c).view.repeat).toBe('queue')
    }
  })

  it('a skip vote that passes moves the room on', () => {
    withTwo()
    say(hub, 'c1', { t: 'addMany', items: songs(2) })
    const seq = io.last('c2').view.playback.seq
    say(hub, 'c2', { t: 'voteSkip', seq, on: true })
    expect(io.last('c1').view.playback.item.title).toBe('S0')
    say(hub, 'c3', { t: 'voteSkip', seq, on: true })
    expect(io.last('c1').view.playback.item.title).toBe('S1')
  })

  it('goes solo and back for the sender', () => {
    withTwo()
    say(hub, 'c2', { t: 'setSolo', on: true })
    expect(io.last('c1').view.members.find((m: any) => m.id === 's').solo).toBe(true)
  })

  it('restores an old room without the new fields', () => {
    started()
    say(hub, 'c1', { t: 'add', item })
    const old: any = structuredClone(io.saved.at(-1)!)
    for (const k of ['repeat', 'played', 'voting', 'votes']) delete old[k]
    for (const m of old.members) delete m.solo
    const io2 = new FakeIO()
    io2.t = io.t + 1000
    const hub2 = new Hub(io2)
    hub2.restore(old)
    hub2.open(ID, 'c5')
    say(hub2, 'c5', hello('h', 'Host'))
    io2.clear()
    say(hub2, 'c5', { t: 'add', item: { ...item, title: 'Next' } })
    say(hub2, 'c5', { t: 'voteSkip', seq: 1, on: true })
    expect(io2.to('c5').some((m) => m.t === 'view')).toBe(true)
    expect(() => hub2.alarm()).not.toThrow()
    expect(io2.last('c5').view.repeat).toBe('off')
  })
})
