/**
 * One model for every kind of synced lyrics: lines from LRC (LRCLIB, or Unison's line timing) and words from
 * Unison's TTML. The lyrics view draws only this, so line- and word-timed songs share one renderer.
 */
import type { LyricLine } from './lrc'

export interface RichWord {
  text: string
  /** Seconds from the start of the track. */
  begin: number
  end: number
  /** A syllable: the next word continues it with no space, so keep them on one line. */
  joinNext: boolean
}

export interface RichLine {
  begin: number
  end: number
  /** Duets: the first singer's lines sit on the left, everyone else's on the right. */
  side: 'left' | 'right'
  /** Empty for a line-timed line. */
  words: RichWord[]
  /** The whole line, for line-timed lyrics and screen readers. */
  text: string
  /** Background vocals sung with this line, shown smaller under it. */
  background?: RichLine
  /** A long wait with no singing (withBreaks), not a line of the song. */
  gap?: true
}

export interface RichLyrics {
  lines: RichLine[]
  /** At least one line has word timing. */
  wordTimed: boolean
}

/** How long the last LRC line stays current, since LRC has no end times. */
const LAST_LINE_S = 5

export function lrcToRich(lines: LyricLine[]): RichLyrics {
  return {
    wordTimed: false,
    lines: lines.map((l, i) => ({
      begin: l.time,
      end: lines[i + 1]?.time ?? l.time + LAST_LINE_S,
      side: 'left',
      words: [],
      text: l.text,
    })),
  }
}

/** Index of the last item whose begin is at or before `time`, or -1. Items must be sorted by begin. */
function lastStarted(items: { begin: number }[], time: number): number {
  let lo = 0
  let hi = items.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (items[mid].begin <= time) {
      found = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return found
}

/** The song's clock and the <video>'s are read a moment apart, so a small difference is no difference. */
const CLOCK_SLACK_S = 0.75

/**
 * What to add to the <video> element's clock to get the song's (`song`: the player's own idea of it, null if unknown).
 * Nearly always 0. But YouTube can run the next song, or an ad before it, through the same element, whose clock then
 * counts on from what came before.
 */
export function clockOffset(song: number | null, video: number): number {
  if (song === null || !Number.isFinite(song)) return 0
  return Math.abs(song - video) > CLOCK_SLACK_S ? song - video : 0
}

/** The line being sung at `time`, or -1 before the first one. */
export const lineIndexAt = (lines: RichLine[], time: number): number => lastStarted(lines, time)

/** The word of `line` being sung at `time`, or -1 before its first word. */
export const wordIndexAt = (line: RichLine, time: number): number => lastStarted(line.words, time)

/** How far down the box the line being sung sits: most of what's on screen is still to come. */
const LINE_AT = 0.25

/**
 * Where the lyrics scroll to for the active line, without ever going above the first line, so the lyrics start at the
 * top instead of under a blank strip. Before the first line, the top.
 */
export function lyricsScrollTop({ line, top, box }: { line: number; top: number; box: number }): number {
  if (line < 0) return 0
  return Math.max(0, Math.round(top - box * LINE_AT))
}

/** A wait this long without singing gets a bar that fills until the singing starts again. */
const BREAK_S = 4

/** The lyrics with their long waits marked. LRC says where singing stops with an empty or note-only line. */
export function withBreaks(rich: RichLyrics): RichLyrics {
  const lines: RichLine[] = []
  let sungUntil = 0
  for (const line of rich.lines) {
    if (!line.words.length && /^[♪♫\s]*$/.test(line.text)) continue
    if (line.begin - sungUntil >= BREAK_S) lines.push({ begin: sungUntil, end: line.begin, side: 'left', words: [], text: '', gap: true })
    lines.push(line)
    sungUntil = Math.max(sungUntil, line.end, line.background?.end ?? 0)
  }
  return { ...rich, lines }
}

/** How much of a word, or of a wait, is over at `time`: 0 to 1. */
export const fillAt = (begin: number, end: number, time: number): number =>
  end > begin ? Math.min(1, Math.max(0, (time - begin) / (end - begin))) : time >= begin ? 1 : 0
