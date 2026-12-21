/**
 * Listening stats: keeps the history of what was played, in one file on this PC (a line of JSON per play). Only while
 * the person has switched it on. The page gets totals to show, never the history itself.
 */
import { app, net } from 'electron'
import { appendFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { parsePlay, PlayTracker, type Play } from '../shared/plays'
import { allows } from '../shared/settings'
import { isPeriod, summarize, type Stats } from '../shared/stats'
import { isArtworkUrl } from './navigation'
import { player } from './player'
import { store } from './store'

const file = (): string => join(app.getPath('userData'), 'listening-history.jsonl')
const enabled = (): boolean => allows(store.store, 'stats')

/** The history, read from disk the first time it's needed. */
let history: Play[] | null = null

function load(): Play[] {
  if (history) return history
  let text = ''
  try {
    text = readFileSync(file(), 'utf8')
  } catch (err) {
    // No file yet is the usual case. Anything else may pass (a locked file), so read it again next time.
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') return []
  }
  history = text.split('\n').map(parsePlay).filter((p) => p !== null)
  return history
}

function save(play: Play): void {
  load().push(play)
  try {
    // The line break goes first, so a line cut short by a crash can't spoil the one after it.
    appendFileSync(file(), `\n${JSON.stringify(play)}`)
  } catch (err) {
    console.warn('[YouputDesk] could not save the listening history', err)
  }
}

const tracker = new PlayTracker(save)

/** Saves the song playing now, if it counts. */
export const saveNow = (): void => tracker.flush()

export function getStats(period: unknown): Stats | null {
  if (!isPeriod(period)) return null
  const now = tracker.current()
  return summarize(now ? [...load(), now] : load(), period, Date.now())
}

export function clearStats(): void {
  tracker.drop()
  rmSync(file(), { force: true })
  history = []
}

/** A cover for the recap card. The page can't read other sites' images into a picture of its own; main can. */
export async function statsCover(url: unknown): Promise<Uint8Array | null> {
  if (typeof url !== 'string' || !isArtworkUrl(url)) return null
  try {
    const res = await net.fetch(url)
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null
  } catch {
    return null
  }
}

export function setupStats(): void {
  player.on('state', (s) => {
    if (enabled()) tracker.update(s, Date.now())
  })
  store.onDidChange('privacy', () => {
    if (!enabled()) tracker.flush()
  })
  app.on('before-quit', saveNow)
}
