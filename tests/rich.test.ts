import { describe, expect, it } from 'vitest'
import { parseLrc } from '../src/shared/lrc'
import { clockOffset, fillAt, lineIndexAt, lrcToRich, lyricsScrollTop, withBreaks, wordIndexAt, type RichLine } from '../src/shared/rich'

const line = (begin: number, words: [string, number, number][]): RichLine => ({
  begin, end: words.at(-1)![2], side: 'left', text: words.map((w) => w[0]).join(' '),
  words: words.map(([text, b, e]) => ({ text, begin: b, end: e, joinNext: false })),
})
const L = [line(1, [['a', 1, 1.5], ['b', 1.5, 2]]), line(3, [['c', 3, 3.5], ['d', 3.5, 4]])]

describe('lineIndexAt', () => {
  it('finds the line being sung', () => {
    expect(lineIndexAt(L, 0.5)).toBe(-1)
    expect(lineIndexAt(L, 1)).toBe(0)
    expect(lineIndexAt(L, 2.9)).toBe(0)
    expect(lineIndexAt(L, 3.6)).toBe(1)
    expect(lineIndexAt(L, 99)).toBe(1)
  })
})

describe('wordIndexAt', () => {
  it('finds the word being sung', () => {
    expect(wordIndexAt(L[1], 2.9)).toBe(-1)
    expect(wordIndexAt(L[1], 3.2)).toBe(0)
    expect(wordIndexAt(L[1], 3.7)).toBe(1)
  })
  it('after seeking back un-sings later words', () => {
    expect(wordIndexAt(L[1], 3.7)).toBe(1)
    expect(wordIndexAt(L[1], 3.1)).toBe(0)
  })
})

describe('lrcToRich', () => {
  it('turns LRC lines into line-timed lines', () => {
    const r = lrcToRich(parseLrc('[00:01.00] one\n[00:04.00] two'))
    expect(r.wordTimed).toBe(false)
    expect(r.lines.map((l) => [l.begin, l.end, l.text, l.words.length, l.side])).toEqual([[1, 4, 'one', 0, 'left'], [4, 9, 'two', 0, 'left']])
  })
})

describe('lyricsScrollTop', () => {
  // The panel used to start with a blank strip a third of its height. The lyrics start at the top, and a line further
  // down is held a quarter of the way down, so most of what's on screen is still to come.
  it('keeps the first lines where they are instead of leaving a gap above them', () => {
    expect(lyricsScrollTop({ line: 0, top: 0, box: 400 })).toBe(0)
    expect(lyricsScrollTop({ line: 2, top: 80, box: 400 })).toBe(0)
  })
  it('holds a line further down a quarter of the way from the top', () => {
    expect(lyricsScrollTop({ line: 20, top: 900, box: 400 })).toBe(800)
  })
  it('goes back to the top before the first line, as when a song restarts', () => {
    expect(lyricsScrollTop({ line: -1, top: 900, box: 400 })).toBe(0)
  })
})

describe('withBreaks', () => {
  const shape = (lines: RichLine[]) => withBreaks({ lines, wordTimed: true }).lines.map((l) => (l.gap ? [l.begin, l.end] : l.text))

  it('marks a long wait before the first line and between lines', () => {
    expect(shape([line(6, [['a', 6, 7]]), line(20, [['b', 20, 21]])])).toEqual([[0, 6], 'a', [7, 20], 'b'])
  })
  it('leaves short gaps alone', () => {
    expect(shape([line(1, [['a', 1, 2]]), line(5, [['b', 5, 6]])])).toEqual(['a', 'b'])
  })
  it('waits for the background vocals to finish', () => {
    const sung = { ...line(0, [['a', 0, 1]]), background: line(1, [['ooh', 1, 9]]) }
    expect(shape([sung, line(10, [['b', 10, 11]])])).toEqual(['a', 'b'])
  })
  it('reads the empty and note-only lines of an LRC file as where the singing stops', () => {
    const lrc = lrcToRich(parseLrc('[00:00.00]a\n[00:04.00]\n[00:12.00]b\n[00:15.00]♪\n[00:16.00]c'))
    expect(shape(lrc.lines)).toEqual(['a', [4, 12], 'b', 'c'])
  })
})

describe('fillAt', () => {
  it('says how much of a word or a break is over', () => {
    expect(fillAt(10, 12, 9)).toBe(0)
    expect(fillAt(10, 12, 11)).toBe(0.5)
    expect(fillAt(10, 12, 13)).toBe(1)
  })
  it('fills a word with no length at once', () => {
    expect(fillAt(10, 10, 10)).toBe(1)
  })
})

describe('clockOffset', () => {
  // YouTube can run the next song, or an ad stitched in before it, through the same <video>. Its clock then counts on
  // from what came before, which put the lyrics on their last line for the whole song.
  it('takes out what the video element played before this song', () => {
    expect(clockOffset(5, 207)).toBe(-202)
    expect(lineIndexAt(L, 207 + clockOffset(5, 207))).toBe(1)
    expect(lineIndexAt(L, 202 + clockOffset(0, 202))).toBe(-1)
  })
  it('leaves the smooth video clock alone when the two agree, give or take a read', () => {
    expect(clockOffset(60, 60.2)).toBe(0)
    expect(clockOffset(60.4, 60)).toBe(0)
  })
  it('is 0 when the player has no time to give', () => {
    expect(clockOffset(null, 60)).toBe(0)
    expect(clockOffset(NaN, 60)).toBe(0)
  })
})
