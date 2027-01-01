// @vitest-environment jsdom
import { h, render } from 'preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const clock = vi.hoisted(() => {
  const clock = { ahead: 0 }
  const now = Date.now.bind(Date)
  Date.now = () => now() + clock.ahead
  return clock
})
const sent: unknown[][] = []
const notes: Record<string, unknown> = {}
vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (_channel: string, key: string) => Promise.resolve(notes[key] ?? null),
    send: (...args: unknown[]) => void sent.push(args),
    on: () => {},
  },
  // The page's own world is this one.
  contextBridge: { executeInMainWorld: ({ func, args }: { func: (...a: unknown[]) => unknown; args: unknown[] }) => func(...args) },
}))

import { FullPanel } from '../src/preload/overlay/FullPanel'
import { RoomPanel } from '../src/preload/overlay/RoomPanel'
import { IDLE_ROOM } from '../src/preload/room'
import { getState, initState, setState, type FullPanel as Which, type UiState } from '../src/preload/store'
import type { RoomView } from '../src/shared/room/protocol'
import type { QueueItem } from '../src/shared/room/types'
import { DEFAULT_SETTINGS } from '../src/shared/settings'

const item = (n: number, addedBy = 'sam'): QueueItem => ({ uid: `u${n}`, videoId: `vid${n}`.padEnd(11, 'x'), title: `Song ${n}`, artist: 'Band', duration: 187, addedBy })
const member = (id: string, name: string, role: 'host' | 'member') => ({ id, name, role, connected: true, solo: false, ad: null })

const view = (o: Partial<RoomView> = {}): RoomView => ({
  id: 'room1', inviteKey: 'key', mode: 'invite', everyoneControls: false, voting: true, repeat: 'off',
  members: [member('sam', 'Sam', 'host'), member('me', 'Mo', 'member')],
  votes: { skip: [], continue: {} }, queue: [item(1), item(2, 'me')], recent: [item(7), item(8, 'me')], requests: null, playedCount: 2,
  playback: { item: item(0), seq: 3, playing: true, position: 0, at: 0 },
  ...o,
} as unknown as RoomView)

const initial = (o: Partial<UiState> = {}): UiState => ({
  settings: { ...DEFAULT_SETTINGS, privacy: { ...DEFAULT_SETTINGS.privacy, consented: true, rooms: true } },
  player: null, ad: { active: false, skippable: false }, panel: null, fullLyrics: true, fullPanel: 'queue', cheatSheet: false, welcome: false,
  whatsNew: false, toasts: [], failedShortcuts: [], discord: { enabled: false, connected: false } as unknown as UiState['discord'], palette: null, draftTheme: null,
  recording: false, version: '1.2.3', room: IDLE_ROOM, signedIn: true, language: 'en', ...o,
})
const inRoom = (v = view(), o: Partial<UiState['room']> = {}): Partial<UiState> => ({ room: { ...IDLE_ROOM, phase: 'in', you: 'me', view: v, ...o } })

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))
let host: HTMLElement
async function show(panel: Which, o: Partial<UiState> = {}) {
  initState(initial({ ...o, fullPanel: panel }))
  render(h(FullPanel, { panel }), host)
  await settle()
}
const button = (label: string) => [...host.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === label)!
const titles = (root: Element = host) => [...root.querySelectorAll('.song-title')].map((e) => e.textContent)
const adds = () => sent.filter((s) => JSON.stringify(s).includes('"t":"addMany"'))

/** YouTube Music's queue as the page has it: the song that's playing and three after it, the last one its own pick. */
function pageQueue() {
  const removed: string[] = []
  const played: string[] = []
  const queue = document.createElement('ytmusic-player-queue') as HTMLElement & { queue?: unknown }
  queue.queue = { removeItem: (id: string) => void removed.push(id) }
  const automix = document.createElement('div')
  automix.id = 'automix-contents'
  for (const n of [1, 2, 3, 4]) {
    const row = document.createElement('ytmusic-player-queue-item') as HTMLElement & { data?: unknown }
    row.data = {
      videoId: `vid${n}`.padEnd(11, 'x'), title: { runs: [{ text: `Mine ${n}` }] }, shortBylineText: { runs: [{ text: 'Me' }] }, lengthText: { runs: [{ text: '3:07' }] }, selected: n === 1,
      menu: { menuRenderer: { items: [{ menuServiceItemRenderer: { serviceEndpoint: { removeFromQueueEndpoint: { itemId: `id${n}` } } } }] } },
    }
    const play = document.createElement('ytmusic-play-button-renderer')
    play.addEventListener('click', () => played.push(`Mine ${n}`))
    row.append(play)
    ;(n === 4 ? automix : queue).append(row)
  }
  queue.append(automix)
  document.body.append(queue)
  return { queue, removed, played }
}

beforeEach(() => {
  // Later than the test before, past the wait for an answer to an add, which gets none here.
  clock.ahead += 20_000
  sent.length = 0
  for (const k of Object.keys(notes)) delete notes[k]
  host = document.createElement('div')
  document.body.append(host)
})
afterEach(() => {
  render(null, host)
  document.body.innerHTML = ''
})

describe('the queue in full screen, outside a room', () => {
  it('shows what is playing and what comes next, with no switch', async () => {
    pageQueue()
    await show('queue')
    expect(titles()).toEqual(['Mine 1', 'Mine 2', 'Mine 3', 'Mine 4'])
    expect(host.textContent).toContain('Up next · 3 songs')
    expect(host.querySelector('[role=group]')).toBeNull()
  })

  it('jumps to a song, and takes one out by its own number', async () => {
    const page = pageQueue()
    await show('queue')
    button('Play Mine 3').click()
    button('Remove Mine 4').click()
    expect(page.played).toEqual(['Mine 3'])
    expect(page.removed).toEqual(['id4'])
  })

  it('follows the queue as it changes', async () => {
    const page = pageQueue()
    await show('queue')
    page.queue.querySelectorAll('ytmusic-player-queue-item')[1].remove()
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(titles()).toEqual(['Mine 1', 'Mine 3', 'Mine 4'])
  })

  it('says so when a song has moved instead of playing another one', async () => {
    const page = pageQueue()
    await show('queue')
    page.queue.querySelector('ytmusic-player-queue-item')!.remove()
    button('Play Mine 3').click()
    expect(page.played).toEqual([])
    expect(getState().toasts.map((t) => t.text)).toEqual(["That song isn't in your queue any more."])
  })

  it('says what to do with an empty queue', async () => {
    await show('queue')
    expect(host.textContent).toContain('Nothing is queued.')
  })
})

describe('the queue in full screen, in a room', () => {
  it("opens on the room's queue, with the last songs closed above what is playing", async () => {
    await show('queue', inRoom())
    expect(button("Room's queue").getAttribute('aria-pressed')).toBe('true')
    expect(titles()).toEqual(['Song 0', 'Song 1', 'Song 2'])
    const last = button('Last 2 songs')
    expect(last.getAttribute('aria-expanded')).toBe('false')
    last.click()
    await settle()
    expect(titles()).toEqual(['Song 7', 'Song 8', 'Song 0', 'Song 1', 'Song 2'])
    expect(host.textContent).toContain('Band · added by Sam')
  })

  it('adds a last song again, without its old place or who added it', async () => {
    await show('queue', inRoom())
    button('Last 2 songs').click()
    await settle()
    button("Add Song 7 to the room's queue").click()
    await settle()
    expect(adds()).toHaveLength(1)
    const text = JSON.stringify(adds()[0])
    expect(text).toContain('"videoId":"vid7xxxxxxx"')
    expect(text).not.toContain('uid')
    expect(text).not.toContain('addedBy')
  })

  it('has no such line with an older relay, which does not send it, or before the second song', async () => {
    await show('queue', inRoom(view({ recent: undefined })))
    expect(host.textContent).not.toMatch(/Last/)
    await show('queue', inRoom(view({ recent: [] })))
    expect(host.textContent).not.toMatch(/Last/)
  })

  it('takes out only songs you may', async () => {
    await show('queue', inRoom())
    expect(button('Remove Song 1')).toBeUndefined()
    button('Remove Song 2').click()
    expect(JSON.stringify(sent)).toContain('"t":"remove","uid":"u2"')
  })

  it('switches to your own songs, with "Add all to the room" above them', async () => {
    notes.upnext = { mine: [item(11), item(12)], picks: [item(13)] }
    await show('queue', inRoom())
    button('Your queue').click()
    await vi.waitFor(() => expect(titles()).not.toContain('Song 0'))
    await vi.waitFor(() => expect(titles()).not.toEqual([]))
    expect(titles()).toEqual(['Song 11', 'Song 12'])
    expect(host.textContent).toContain('Saved when you joined · 2 songs')
    const all = button('Add all to the room')
    expect(all.compareDocumentPosition(host.querySelector('.room-song')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    button("Add Song 12 to the room's queue").click()
    await settle()
    expect(adds()).toHaveLength(1)
  })

  it('opens on your own queue, as the page has it now, while you listen on your own', async () => {
    pageQueue()
    await show('queue', inRoom(view(), { away: 'own' }))
    expect(button('Your queue').getAttribute('aria-pressed')).toBe('true')
    expect(titles()).toEqual(['Mine 1', 'Mine 2', 'Mine 3', 'Mine 4'])
  })
})

describe('the last songs in the Room panel', () => {
  it('are there too, above what is playing', async () => {
    initState(initial({ ...inRoom(), fullLyrics: false, fullPanel: null, panel: 'room' }))
    render(h(RoomPanel, {}), host)
    await settle()
    button('Last 2 songs').click()
    await settle()
    expect(titles()).toEqual(['Song 7', 'Song 8', 'Song 0', 'Song 1', 'Song 2'])
  })
})

describe('the room in full screen', () => {
  it('has the people and the vote, and leaves the queue to its own button', async () => {
    await show('room', inRoom(view({ members: [member('sam', 'Sam', 'host'), member('me', 'Mo', 'member'), member('aya', 'Aya', 'member')] } as Partial<RoomView>)))
    expect(host.textContent).toContain('Sam')
    expect(host.textContent).toMatch(/Vote to skip/)
    expect(titles()).toEqual([])
  })

  it('offers to start a room outside one', async () => {
    await show('room')
    expect(button('Start a room')).toBeTruthy()
  })
})

describe('search in full screen', () => {
  const answers: Record<string, unknown> = {}
  const asked: { url: string; body: Record<string, unknown> }[] = []
  beforeEach(async () => {
    const { readFileSync } = await import('node:fs')
    const read = (n: string) => JSON.parse(readFileSync(`tests/fixtures/ytm/${n}.json`, 'utf8'))
    Object.assign(answers, { all: read('search-artist'), songs: read('search-songs-only'), own: read('own-playlists'), list: read('playlist-page') })
    asked.length = 0
    vi.stubGlobal('ytcfg', { get: (k: string) => ({ INNERTUBE_API_KEY: 'k', INNERTUBE_CONTEXT: {} })[k] })
    vi.stubGlobal('fetch', async (url: string, o: { body: string }) => {
      const body = JSON.parse(o.body)
      asked.push({ url, body })
      const json = url.includes('/search') ? (body.params ? answers.songs : answers.all) : body.browseId === 'FEmusic_liked_playlists' ? answers.own : answers.list
      return { ok: json !== null, json: async () => json }
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  const type = async (text: string) => {
    const input = host.querySelector('input')!
    input.value = text
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 450))
  }

  it('shows your playlists until you type, then songs, albums and playlists', async () => {
    await show('search')
    await settle()
    expect(titles()[0]).toBe('The Hit List')
    await type('daft')
    expect(titles()).toContain('Instant Crush (feat. Julian Casablancas)')
    expect(titles()).toContain('Random Access Memories')
    expect(titles()).not.toContain('The Hit List')
    expect(asked.filter((a) => a.url.includes('/search')).map((a) => a.body.query)).toEqual(['daft', 'daft'])
  })

  it('asks once you stop typing, not for every letter', async () => {
    await show('search')
    const input = host.querySelector('input')!
    for (const text of ['gar', 'gard', 'garde']) {
      input.value = text
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await settle()
    }
    await type('garden')
    expect([...new Set(asked.filter((a) => a.url.includes('/search')).map((a) => a.body.query))]).toEqual(['garden'])
  })

  it("adds a found song to the room's queue, and asks before playing when you may not control it", async () => {
    await show('search', inRoom())
    await type('crush')
    button("Add Veridis Quo to the room's queue").click()
    await settle()
    expect(JSON.stringify(adds()[0])).toContain('qe8Q7mjxjig')
    button('Play Veridis Quo').click()
    await settle()
    expect(getState().room.songPrompt).toMatchObject({ videoId: 'qe8Q7mjxjig' })
  })

  it('plays it for everyone when you do have control, and says so on the button', async () => {
    await show('search', inRoom(view(), { you: 'sam' }))
    await type('crush again')
    button('Play Veridis Quo for everyone').click()
    await settle()
    expect(JSON.stringify(sent)).toContain('"t":"playNow"')
  })

  it('opens a playlist and comes back', async () => {
    await show('search')
    await settle()
    await type('')
    button('Open The Hit List').click()
    await settle()
    await settle()
    expect(button('Shuffle')).toBeTruthy()
    expect(titles().length).toBeGreaterThan(0)
    button('Back').click()
    await settle()
    expect(titles()[0]).toBe('The Hit List')
  })

  it('asks you to sign in for your playlists', async () => {
    await show('search', { signedIn: false })
    await type('')
    expect(host.textContent).toContain('Sign in to see your playlists here.')
  })

  it('says when nothing was found, and when YouTube Music did not answer', async () => {
    const none = { contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [] } } } }] } } }
    Object.assign(answers, { all: none, songs: none })
    await show('search')
    await type('zzzz')
    expect(host.textContent).toContain('Nothing found for “zzzz”')
    Object.assign(answers, { all: null, songs: null })
    await type('zzzzz')
    expect(host.textContent).toContain("Couldn't get this from YouTube Music.")
    expect(button('Try again')).toBeTruthy()
  })
})

describe('the buttons that open the panel', () => {
  it('a room invite or the room shortcut uses the panel while full screen is open', async () => {
    const { openPanel } = await import('../src/preload/store')
    initState(initial({ fullPanel: null }))
    openPanel('room')
    expect([getState().panel, getState().fullPanel]).toEqual([null, 'room'])
    setState({ fullLyrics: false, fullPanel: null })
    openPanel('room')
    expect([getState().panel, getState().fullPanel]).toEqual(['room', null])
  })
})
