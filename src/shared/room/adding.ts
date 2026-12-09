/** Adding many songs at once: which ones go next, and what the toast says afterwards. Pure. */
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
