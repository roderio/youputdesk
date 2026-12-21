import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ dir: '', on: true, change: (() => {}) as () => void }))
vi.mock('electron', () => ({ app: { getPath: () => h.dir, on: () => {} }, net: {} }))
vi.mock('../src/main/store', () => ({
  store: {
    get store() { return { privacy: { consented: true, stats: h.on } } },
    onDidChange: (_k: string, f: () => void) => { h.change = f },
  },
}))

const FILE = 'listening-history.jsonl'
const state = (videoId: string, position: number) => ({
  videoId, title: videoId, artist: 'X', album: '', artwork: '', duration: 200, position, playing: true, volume: 1,
  liked: 'none' as const, shuffle: null, repeat: 'none' as const, ad: false,
})

async function load() {
  vi.resetModules()
  const stats = await import('../src/main/stats')
  const { player } = await import('../src/main/player')
  stats.setupStats()
  const listen = (id: string, seconds = 60) => {
    for (let i = 0; i <= seconds; i++) {
      player.update(state(id, i))
      vi.advanceTimersByTime(1000)
    }
  }
  return { ...stats, listen }
}

beforeEach(() => {
  h.dir = mkdtempSync(join(tmpdir(), 'ypd-stats-'))
  h.on = true
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] })
})

describe('listening history on disk', () => {
  it('saves finished songs, and shows the one playing now too', async () => {
    const m = await load()
    m.listen('one')
    m.listen('two')
    expect(readFileSync(join(h.dir, FILE), 'utf8').trim().split('\n')).toHaveLength(1)
    expect(m.getStats('week')).toMatchObject({ plays: 2 })
  })

  it('picks up where it left off after a restart, skipping damaged lines', async () => {
    const first = await load()
    first.listen('one')
    first.saveNow()
    writeFileSync(join(h.dir, FILE), readFileSync(join(h.dir, FILE), 'utf8') + '\n{"broken')
    const second = await load()
    expect(second.getStats('week')).toMatchObject({ plays: 1 })
    // The next song must not end up glued to the damaged line.
    second.listen('two')
    second.saveNow()
    expect((await load()).getStats('week')).toMatchObject({ plays: 2 })
  })

  it('records nothing while switched off', async () => {
    h.on = false
    const m = await load()
    m.listen('one')
    m.saveNow()
    expect(existsSync(join(h.dir, FILE))).toBe(false)
  })

  it('stops at once when switched off, keeping what was already heard', async () => {
    const m = await load()
    m.listen('one')
    h.on = false
    h.change()
    m.listen('one')
    m.saveNow()
    expect(m.getStats('week')?.plays).toBe(1)
    expect(m.getStats('week')?.seconds).toBeLessThan(62)
  })

  it('erases everything, including the song playing now', async () => {
    const m = await load()
    m.listen('one')
    m.listen('two')
    m.clearStats()
    m.saveNow()
    expect(existsSync(join(h.dir, FILE))).toBe(false)
    expect(m.getStats('all')).toMatchObject({ any: false, plays: 0 })
  })

  it('refuses a period it does not know', async () => {
    expect((await load()).getStats('nonsense')).toBeNull()
  })
})
