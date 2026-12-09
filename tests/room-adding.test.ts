import { describe, expect, it } from 'vitest'
import { addedText, AddInFlight, parseNote, pickBatch } from '../src/shared/room/adding'
import type { NewItem } from '../src/shared/room/types'

const song = (n: number, duration = 200): NewItem => ({ videoId: `vid${n}`.padEnd(11, 'x'), title: `Song ${n}`, artist: 'Band', duration })
const songs = (count: number) => Array.from({ length: count }, (_, i) => song(i + 1))
const titles = (items: NewItem[]) => items.map((i) => i.title)

describe('pickBatch', () => {
  it('pickBatch skips duplicates within the batch and unplayable songs', () => {
    const source = [song(1), song(2), song(1), song(3, 0), song(4), song(2), song(5)]
    const r = pickBatch(source, new Set(), 0, 3)
    expect(titles(r.items)).toEqual(['Song 1', 'Song 2', 'Song 4'])
    expect(r.next).toBe(5)
  })

  it('leaves out songs still waiting in the queue and reaches further to fill the batch', () => {
    const r = pickBatch(songs(60), new Set([song(2).videoId, song(3).videoId]), 0)
    expect(r.items).toHaveLength(50)
    expect(titles(r.items)).not.toContain('Song 2')
    expect(r.items.at(-1)!.title).toBe('Song 52')
    expect(r.next).toBe(52)
  })

  it('pickBatch picks up where it left off and wraps after the end', () => {
    const source = songs(120)
    const first = pickBatch(source, new Set(), 0)
    expect([first.items[0].title, first.items.at(-1)!.title, first.next]).toEqual(['Song 1', 'Song 50', 50])
    const second = pickBatch(source, new Set(), first.next)
    expect([second.items[0].title, second.items.at(-1)!.title, second.next]).toEqual(['Song 51', 'Song 100', 100])
    const third = pickBatch(source, new Set(), second.next)
    expect([third.items.length, third.items[0].title, third.next]).toEqual([20, 'Song 101', 120])
    const again = pickBatch(source, new Set(), third.next)
    expect([again.items[0].title, again.items.at(-1)!.title, again.next]).toEqual(['Song 1', 'Song 50', 50])
  })

  it('returns nothing when every song left is already waiting', () => {
    const source = songs(3)
    expect(pickBatch(source, new Set(source.map((s) => s.videoId)), 0)).toEqual({ items: [], next: 3 })
    expect(pickBatch([], new Set(), 0)).toEqual({ items: [], next: 0 })
  })
})

describe('addedText', () => {
  const list = (from: number, reachedEnd: boolean, count = 50) => ({ kind: 'list' as const, title: 'Road trip', from, reachedEnd, count })
  const r = (added: number, skipped = 0, full = false) => ({ added, skipped, full })

  it('names a single song', () => {
    expect(addedText({ kind: 'song', title: 'Come Together', from: 0, reachedEnd: true, count: 1 }, r(1))).toBe('Added Come Together to the room.')
  })

  it('counts a list that went in whole, or one with no name', () => {
    expect(addedText(list(0, true, 24), r(24))).toBe('Added 24 songs to the room.')
    expect(addedText({ ...list(50, false), title: '' }, r(50))).toBe('Added 50 songs to the room.')
    expect(addedText(list(0, true, 1), r(1))).toBe('Added 1 song to the room.')
  })

  it('says which part of a long playlist went in', () => {
    expect(addedText(list(0, false), r(50))).toBe('Added the first 50 songs of Road trip.')
    expect(addedText(list(50, false), r(50))).toBe('Added the next 50 songs of Road trip.')
    expect(addedText(list(100, true, 20), r(20))).toBe('Added the last 20 songs of Road trip.')
  })

  it('says when the queue filled up part way, or was already full', () => {
    expect(addedText(list(0, false), r(12, 0, true))).toBe("Added 12 of 50 songs: the room's queue is full (200 songs).")
    expect(addedText(list(0, false), r(0, 0, true))).toBe("The room's queue is full (200 songs).")
    expect(addedText({ kind: 'song', title: 'Something', from: 0, reachedEnd: true, count: 1 }, r(0, 0, true))).toBe("The room's queue is full (200 songs).")
  })

  it('says when every song was already waiting', () => {
    expect(addedText(list(0, false), r(0, 50))).toBe("Those songs are already in the room's queue.")
    expect(addedText({ kind: 'song', title: 'Something', from: 0, reachedEnd: true, count: 1 }, r(0, 1))).toBe("Those songs are already in the room's queue.")
  })
})

describe('parseNote', () => {
  it('takes progress for a playlist or My queue, and the Up next copy', () => {
    expect(parseNote('list:PLabc_-1', { from: 50 })).toEqual({ from: 50 })
    expect(parseNote('queue', { from: 0, extra: 'x' })).toEqual({ from: 0 })
    expect(parseNote('upnext', { mine: [song(1)], picks: [song(2)] })).toEqual({ mine: [song(1)], picks: [song(2)] })
  })

  it('refuses unknown keys and odd values', () => {
    expect(parseNote('other', { from: 1 })).toBeNull()
    expect(parseNote('list:bad id', { from: 1 })).toBeNull()
    expect(parseNote('list:PLabc', { from: -1 })).toBeNull()
    expect(parseNote('list:PLabc', { from: 1.5 })).toBeNull()
    expect(parseNote('queue', null)).toBeNull()
    expect(parseNote('upnext', { from: 1 })).toBeNull()
    expect(parseNote('upnext', { mine: [{ ...song(1), videoId: 'short' }], picks: [] })).toBeNull()
    expect(parseNote('upnext', { mine: songs(1001), picks: [] })).toBeNull()
  })
})

describe('AddInFlight', () => {
  const setup = () => {
    let now = 1_000
    const adds = new AddInFlight<string>(() => now)
    return { adds, tick: (ms: number) => (now += ms) }
  }

  it('refuses an add while the room is reconnecting or not joined yet', () => {
    const { adds } = setup()
    expect(adds.start('A', 'reconnecting')).toBe('offline')
    expect(adds.start('A', 'connecting')).toBe('offline')
    expect(adds.answer()).toBeNull()
    expect(adds.start('A', 'in')).toBe('ok')
  })

  it("pairs the answer with the add in flight, and only once", () => {
    const { adds } = setup()
    adds.start('A', 'in')
    expect(adds.answer()).toBe('A')
    expect(adds.answer()).toBeNull()
  })

  it('drops the add in flight on an error from the relay, so the next answer is not taken for it', () => {
    const { adds } = setup()
    adds.start('A', 'in')
    adds.error()
    expect(adds.start('B', 'in')).toBe('ok')
    expect(adds.answer()).toBe('B')
  })

  it("refuses a second add while one is in flight, so it can't steal the first one's answer", () => {
    const { adds } = setup()
    adds.start('A', 'in')
    expect(adds.start('B', 'in')).toBe('busy')
    expect(adds.answer()).toBe('A')
    expect(adds.start('B', 'in')).toBe('ok')
  })

  it('gives up on an add with no answer after 15 s', () => {
    const { adds, tick } = setup()
    adds.start('A', 'in')
    tick(14_999)
    expect(adds.start('B', 'in')).toBe('busy')
    tick(2)
    expect(adds.start('B', 'in')).toBe('ok')
    expect(adds.answer()).toBe('B')
    adds.start('C', 'in')
    tick(15_001)
    // A late answer for an add given up on pairs with nothing.
    expect(adds.answer()).toBeNull()
  })

  it('forgets the add in flight when the connection drops or the room is left', () => {
    const { adds } = setup()
    adds.start('A', 'in')
    adds.clear()
    expect(adds.answer()).toBeNull()
    expect(adds.start('B', 'in')).toBe('ok')
  })
})
