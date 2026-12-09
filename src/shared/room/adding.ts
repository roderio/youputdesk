/** Adding many songs at once: which ones go next, and what the toast says afterwards. Pure. */
import { parseItem } from './protocol'
import { MAX_ADD, MAX_QUEUE } from './types'
import type { NewItem } from './types'

/**
 * The next batch from `source`, starting at `from` (back at the top once `from` is past the end). Leaves out songs
 * still waiting in the room's queue, repeats within the batch, and songs with no length (the relay refuses them, so
 * they'd only take a slot). `next` is where the following add carries on; it equals `source.length` when this batch
 * reached the end.
 */
export function pickBatch(source: NewItem[], waiting: Set<string>, from: number, max = MAX_ADD): { items: NewItem[]; next: number } {
  let i = from >= 0 && from < source.length ? Math.floor(from) : 0
  const items: NewItem[] = []
  const seen = new Set<string>()
  for (; i < source.length && items.length < max; i++) {
    const s = source[i]
    if (!(s.duration > 0) || waiting.has(s.videoId) || seen.has(s.videoId)) continue
    seen.add(s.videoId)
    items.push(s)
  }
  return { items, next: i }
}

export interface AddedWhat {
  kind: 'song' | 'list'
  /** The song's title, or the playlist's name ('' when there's none to show, like My queue). */
  title: string
  /** Where in the list this batch started. */
  from: number
  /** This batch went to the end of the list. */
  reachedEnd: boolean
  /** Songs sent, for "Added 12 of 50 songs" when the queue fills part way. */
  count: number
}

const songs = (n: number) => `${n} ${n === 1 ? 'song' : 'songs'}`

/** The toast after an add, from the relay's answer. */
export function addedText(what: AddedWhat, r: { added: number; skipped: number; full: boolean }): string {
  const fullText = `the room's queue is full (${MAX_QUEUE} songs)`
  if (r.added === 0) return r.full ? `The room's queue is full (${MAX_QUEUE} songs).` : "Those songs are already in the room's queue."
  if (r.full) return `Added ${r.added} of ${songs(what.count)}: ${fullText}.`
  const title = what.title.trim()
  if (what.kind === 'song') return `Added ${title} to the room.`
  // A list that went in whole in one go doesn't need its parts named.
  if (!title || (what.from === 0 && what.reachedEnd)) return `Added ${songs(r.added)} to the room.`
  const part = what.from === 0 ? 'first' : what.reachedEnd ? 'last' : 'next'
  return `Added the ${part} ${songs(r.added)} of ${title}.`
}

/** How far a playlist (`list:<playlistId>`) or My queue (`queue`) has been added: where the next add starts. */
export interface Progress {
  from: number
}
/** Up next as it was on joining (`upnext`): the person's own songs, and YouTube Music's picks. */
export interface UpNext {
  mine: NewItem[]
  picks: NewItem[]
}

const PROGRESS_KEY = /^(queue|list:[\w-]{1,128})$/
/** Most songs kept from each part of Up next: far more than anyone adds while in one room. */
export const MAX_UP_NEXT = 1000

/** A room note main can keep, checked and copied; null for an unknown key or a value that doesn't fit it. */
export function parseNote(key: unknown, value: unknown): Progress | UpNext | null {
  if (typeof key !== 'string' || typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  if (PROGRESS_KEY.test(key)) {
    return Number.isInteger(v.from) && (v.from as number) >= 0 && (v.from as number) <= 1_000_000 ? { from: v.from as number } : null
  }
  if (key !== 'upnext') return null
  const list = (a: unknown): NewItem[] | null => {
    if (!Array.isArray(a) || a.length > MAX_UP_NEXT) return null
    const out = a.map(parseItem)
    return out.every((it) => it !== null) ? (out as NewItem[]) : null
  }
  const mine = list(v.mine)
  const picks = list(v.picks)
  return mine && picks ? { mine, picks } : null
}

/** An add with no answer by now never got one (lost to a dropped connection, say). */
export const ADD_ANSWER_MS = 15_000

/**
 * The add waiting for the relay's answer. The answer (and an error) names no add, so only one is ever in flight:
 * then an answer can only be for it, and an error while it's out can only be what became of it, or a sign to stop
 * waiting. Until it's answered, refused or given up on, further adds are refused.
 */
export class AddInFlight<T> {
  private current: { add: T; at: number } | null = null

  constructor(private readonly now: () => number = Date.now) {}

  /** 'offline': not in the room right now (main drops what it can't send, and the relay refuses it before a welcome). */
  start(add: T, phase: string): 'ok' | 'offline' | 'busy' {
    if (phase !== 'in') return 'offline'
    if (this.current && this.now() - this.current.at <= ADD_ANSWER_MS) return 'busy'
    this.current = { add, at: this.now() }
    return 'ok'
  }

  /** The add an `added` answer is for, or null when none is waiting (or the one waiting was given up on). */
  answer(): T | null {
    const c = this.current
    this.current = null
    return c && this.now() - c.at <= ADD_ANSWER_MS ? c.add : null
  }

  /** The relay refused a command: if it was the add, it won't be answered; if not, waiting on it is still unsafe. */
  error(): void {
    this.current = null
  }

  clear(): void {
    this.current = null
  }
}
