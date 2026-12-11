import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '../src/shared/i18n/ar'
import { ckb } from '../src/shared/i18n/ckb'
import { en } from '../src/shared/i18n/en'
import { tr } from '../src/shared/i18n/tr'

/** The languages whose tables are complete. */
const COMPLETE = { tr, ckb, ar } as const
/** The complete right-to-left tables: menu paths there use ← (U+2190), never → (U+2192), which points back in RTL text. */
const RTL_COMPLETE = { ckb, ar } as const

type Table = Record<string, unknown>
type Leaf = { path: string; en: unknown; other: unknown }

const isTable = (v: unknown): v is Table => typeof v === 'object' && v !== null

/** Every leaf of `en` beside the same leaf of `other`, plus the paths that differ in shape. */
function walk(a: Table, b: unknown, path: string, leaves: Leaf[], problems: string[]): void {
  if (!isTable(b)) {
    problems.push(`${path || '(root)'}: expected a group`)
    return
  }
  for (const key of Object.keys(b)) if (!(key in a)) problems.push(`${path}${key}: extra key`)
  for (const [key, value] of Object.entries(a)) {
    const here = `${path}${key}`
    if (!(key in b)) {
      problems.push(`${here}: missing`)
      continue
    }
    if (isTable(value)) walk(value, b[key], `${here}.`, leaves, problems)
    else leaves.push({ path: here, en: value, other: b[key] })
  }
}

function leavesOf(other: unknown): { leaves: Leaf[]; problems: string[] } {
  const leaves: Leaf[] = []
  const problems: string[] = []
  walk(en as Table, other, '', leaves, problems)
  return { leaves, problems }
}

const placeholders = (text: string): string[] => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort()
const numbersIn = (text: string): string[] => [...new Set(text.match(/\d+/g) ?? [])].sort()
const COUNTS = [0, 1, 2, 3, 11, 100]
const NAMES = ['Ayşe', 'Mehmet Ali', 'Song: Title (Live)', 'Zeynep']

type Fn = (...args: unknown[]) => unknown
/** What each English parameter takes, read from its name: counts are numbers, `is…` flags are booleans, the rest text. */
const NUMBER_PARAMS = new Set(['n', 'count', 'needed', 'max', 'added', 'everySeconds', 'times'])
/** Formatters that take an already-formatted number as text (`n: string`), found by the last segment of their key. */
const TEXT_NUMBER_KEYS = new Set(['percent', 'seconds', 'secondsSpoken', 'megabytes', 'perSecond'])
const isTextNumber = (path: string): boolean => TEXT_NUMBER_KEYS.has(path.split('.').pop() ?? '')
function paramKinds(fn: Fn, path = ''): ('number' | 'numberText' | 'boolean' | 'string')[] {
  const list = /^\(?([^)=]*)\)?\s*=>/.exec(fn.toString())?.[1] ?? ''
  return list.split(',').map((p) => p.trim()).filter(Boolean).map((name) => (name === 'n' && isTextNumber(path) ? 'numberText' : NUMBER_PARAMS.has(name) ? 'number' : /^is[A-Z]/.test(name) ? 'boolean' : 'string'))
}
/** Arguments for a call: `count` for every number, a different name for every text, `flag` for every boolean. */
function argsFor(fn: Fn, path: string, count: number | number[], flag: boolean): unknown[] {
  let numbers = 0
  let names = 0
  return paramKinds(fn, path).map((kind) => {
    if (kind === 'number' || kind === 'numberText') {
      const v = Array.isArray(count) ? count[numbers++] : count
      return kind === 'number' ? v : String(v)
    }
    return kind === 'boolean' ? flag : NAMES[names++]
  })
}

describe.each(Object.entries(COMPLETE))('%s table', (_lang, table) => {
  const { leaves, problems } = leavesOf(table)
  const strings = leaves.filter((l) => typeof l.en === 'string')
  const functions = leaves.filter((l) => typeof l.en === 'function')

  it('has exactly the keys of English', () => {
    expect(problems).toEqual([])
  })

  it('has a non-empty string wherever English has a string', () => {
    const bad = strings.filter((l) => typeof l.other !== 'string' || l.other.trim() === '').map((l) => l.path)
    expect(bad).toEqual([])
  })

  it('can read the parameters of every English function, so the checks below pass the right kinds', () => {
    const bad = functions.filter((l) => paramKinds(l.en as Fn, l.path).length !== (l.en as Fn).length).map((l) => l.path)
    expect(bad).toEqual([])
  })

  it('has a function wherever English has one, taking the same number of values', () => {
    const bad = functions.filter((l) => typeof l.other !== 'function' || (l.other as Fn).length !== (l.en as Fn).length).map((l) => l.path)
    expect(bad).toEqual([])
  })

  it('keeps the same {placeholders} as English', () => {
    const bad = strings
      .filter((l) => typeof l.other === 'string' && placeholders(l.other).join() !== placeholders(l.en as string).join())
      .map((l) => `${l.path}: ${placeholders(l.en as string).join()} vs ${placeholders(l.other as string).join()}`)
    expect(bad).toEqual([])
  })

  it('gives a non-empty string from every function for 0, 1, 2, 3, 11 and 100', () => {
    const bad: string[] = []
    for (const l of functions) {
      for (const n of COUNTS) {
        for (const flag of [false, true]) {
          const args = argsFor(l.en as Fn, l.path, n, flag)
          const out = (l.other as Fn)(...args)
          if (typeof out !== 'string' || out.trim() === '' || /undefined|NaN|null/.test(out)) bad.push(`${l.path}(${args.join(', ')}) → ${String(out)}`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  it('shows the same numbers as English', () => {
    const bad: string[] = []
    for (const l of functions) {
      // A different number for each count, so a swapped or dropped value shows.
      const args = argsFor(l.en as Fn, l.path, [11, 100, 3, 2], true)
      const want = numbersIn((l.en as Fn)(...args) as string)
      const got = numbersIn((l.other as Fn)(...args) as string)
      if (want.join() !== got.join()) bad.push(`${l.path}: ${want.join()} vs ${got.join()}`)
    }
    expect(bad).toEqual([])
  })

  it('shows every name and text it is given, where English does', () => {
    const bad: string[] = []
    for (const l of functions) {
      for (const flag of [false, true]) {
        const args = argsFor(l.en as Fn, l.path, 3, flag)
        const enOut = (l.en as Fn)(...args) as string
        const out = (l.other as Fn)(...args) as string
        for (const name of NAMES) if (enOut.includes(name) && !out.includes(name)) bad.push(`${l.path}(…, ${flag}): lost "${name}"`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe.each(Object.entries(RTL_COMPLETE))('%s table (right to left)', (_lang, table) => {
  it('never uses → (menu paths take ←), in strings or in what its functions return', () => {
    const { leaves } = leavesOf(table)
    const bad: string[] = []
    for (const l of leaves) {
      if (typeof l.other === 'string' && l.other.includes('→')) bad.push(l.path)
      if (typeof l.other === 'function') {
        for (const n of COUNTS) {
          for (const flag of [false, true]) {
            const out = (l.other as Fn)(...argsFor(l.en as Fn, l.path, n, flag))
            if (typeof out === 'string' && out.includes('→')) bad.push(`${l.path}(${n}, ${flag})`)
          }
        }
      }
    }
    expect([...new Set(bad)]).toEqual([])
  })
})

describe('Arabic counts', () => {
  // Arabic words a count six ways (zero, one, two, few, many, other): 1 أغنية واحدة, 2 أغنيتان, 3 أغانٍ, 11 أغنية.
  it.each([
    ['room.adding.queueFull', (n: number) => ar.room.adding.queueFull(n)],
    ['room.inRoom.head', (n: number) => ar.room.inRoom.head(n)],
    ['room.errors.full', (n: number) => ar.room.errors.full(n)],
  ])('%s takes a different noun form for 1, 2, 3 and 11', (_key, fn) => {
    const words = [1, 2, 3, 11].map((n) => fn(n).replace(/\d+/g, '#'))
    expect(new Set(words).size).toBe(4)
  })
})

describe('table sources', () => {
  // Bidi controls (LRM, RLM, embeddings, overrides, isolates) are invisible in an editor, so the sources write them as
  // escapes such as ‎. A raw one can't be reviewed, and can't be told apart from no character at all.
  const BIDI_CONTROL = /[‎‏‪-‮⁦-⁩]/
  it.each(['en', 'tr', 'ckb', 'ar'])('%s.ts writes bidi controls as escapes, never raw', (lang) => {
    const source = readFileSync(new URL(`../src/shared/i18n/${lang}.ts`, import.meta.url), 'utf8')
    const bad = source.split('\n').flatMap((line, i) => (BIDI_CONTROL.test(line) ? [`line ${i + 1}`] : []))
    expect(bad).toEqual([])
  })
})
