// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { h, render } from 'preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PRESETS, presetName } from '../src/shared/eq'
import { en } from '../src/shared/i18n/en'
import { DEFAULT_SETTINGS } from '../src/shared/settings'
import { ACTION_IDS, ACTIONS } from '../src/shared/shortcuts'
import { BUILT_IN_THEMES, themeName } from '../src/shared/themes'

vi.mock('electron', () => ({ ipcRenderer: { invoke: () => Promise.resolve(), send: () => {}, on: () => {} } }))
// A stand-in Turkish table: the real one is filled in later, and this test is about the wiring.
vi.mock('../src/shared/i18n/tr', () => ({
  tr: { settings: { playback: { title: 'TR-PLAYBACK', smooth: { title: 'TR-SMOOTH' } }, language: { title: 'TR-LANGUAGE' } } },
}))

import { SettingsPanel } from '../src/preload/overlay/SettingsPanel'
import { fill } from '../src/preload/overlay/ui'
import { initState, setState, type UiState } from '../src/preload/store'

const initial = (language: UiState['language']): UiState => ({
  settings: DEFAULT_SETTINGS,
  player: null,
  ad: { active: false, skippable: false },
  panel: 'settings',
  fullLyrics: false,
  fullPanel: null,
  cheatSheet: false,
  welcome: false,
  whatsNew: false,
  toasts: [],
  failedShortcuts: [],
  discord: { enabled: false, connected: false },
  palette: null,
  draftTheme: null,
  recording: false,
  version: '1.2.3',
  room: {} as UiState['room'],
  signedIn: null,
  language,
})

const mounted: HTMLElement[] = []
async function show(language: UiState['language']): Promise<HTMLElement> {
  initState(initial(language))
  const host = document.createElement('div')
  document.body.append(host)
  mounted.push(host)
  render(h(SettingsPanel, null), host)
  await Promise.resolve()
  return host
}
afterEach(() => mounted.splice(0).forEach((h) => h.remove()))

describe('overlay text follows the language', () => {
  it('shows the Turkish table where it has text, and English where it does not', async () => {
    const host = await show('tr')
    const text = host.textContent ?? ''
    expect(text).toContain('TR-PLAYBACK')
    expect(text).toContain('TR-SMOOTH')
    expect(text).toContain('TR-LANGUAGE')
    expect(text).toContain('Fade out')
  })

  it('shows English for English', async () => {
    const host = await show('en')
    expect(host.textContent).toContain('Smooth transitions')
    expect(host.textContent).not.toContain('TR-')
  })

  it('switches when the language changes', async () => {
    const host = await show('en')
    setState({ language: 'tr' })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(host.textContent).toContain('TR-SMOOTH')
  })

  it('offers Auto and every language by its own name', async () => {
    const host = await show('en')
    const select = host.querySelector<HTMLSelectElement>('select[aria-label="Language"]')!
    expect([...select.options].map((o) => o.textContent)).toEqual(["YouTube Music's language", 'English', 'Türkçe', 'کوردی', 'العربية'])
  })
})

describe('the English table covers what the code keys it by', () => {
  it('names every action, group, built-in theme and built-in preset', () => {
    expect(Object.keys(en.shortcuts.actions).sort()).toEqual([...ACTION_IDS].sort())
    expect(Object.keys(en.shortcuts.groups).sort()).toEqual([...new Set(ACTION_IDS.map((id) => ACTIONS[id].group))].sort())
    expect(Object.keys(en.themes.names).sort()).toEqual(BUILT_IN_THEMES.map((t) => t.id).sort())
    expect(Object.keys(en.eq.presetNames).sort()).toEqual(Object.keys(PRESETS).sort())
  })

  it('shows your own themes and presets under the name you gave them', () => {
    const mine = { ...BUILT_IN_THEMES[0], id: 'custom-1', name: 'Mine' }
    expect(themeName(mine, { 'custom-1': 'nope' })).toBe('Mine')
    expect(themeName(BUILT_IN_THEMES[3], { midnight: 'Gece yarısı' })).toBe('Gece yarısı')
    expect(presetName('Mine', { Mine: 'nope' })).toBe('Mine')
    expect(presetName('Rock', { Rock: 'Rok' })).toBe('Rok')
  })

  it('fills a sentence around its parts, wherever the language puts them', () => {
    expect(fill('a {x} b {x}', { x: 'K' })).toEqual(['a ', 'K', ' b ', 'K', ''])
    expect(fill('{x} first', { x: 'K' })).toEqual(['', 'K', ' first'])
  })
})

// --- Source scan: no language is written into the overlay's components ---

/** Words that are not language, so they stay as they are in every language. */
const NOT_LANGUAGE = [
  'YouputDesk', // the app's name
  'YouTube Music', // YouTube's product name
  'Discord', // a service's name
  'LRCLIB', // a lyrics service's name
  'Unison', // a lyrics service's name
  'AMOLED', // the name of a screen technology
  'dB', // a unit
  'Hz', // a unit
  'px', // a unit
  'kHz', // a unit
  '%', // a symbol
]

/** The source without comments and with the lines kept, so positions still count lines. */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

/** Every place a component writes words a person reads: JSX text, text and label attributes, and toasts. */
function findEnglish(file: string): string[] {
  return findEnglishIn(readFileSync(file, 'utf8'), basename(file))
}

function findEnglishIn(code: string, name: string): string[] {
  const source = withoutComments(code).replace(/^import .*$/gm, '')
  const found: string[] = []
  const line = (at: number) => source.slice(0, at).split('\n').length
  const check = (text: string, at: number, what: string) => {
    let rest = text
    for (const word of NOT_LANGUAGE) rest = rest.split(word).join('')
    if (/[A-Za-z]/.test(rest)) found.push(`${name}:${line(at)} ${what} ${JSON.stringify(text.trim())}`)
  }
  // title="…", aria-label={'…'} and the like.
  for (const m of source.matchAll(/\b(title|aria-label|aria-valuetext|placeholder|data-tip|alt|label|hint|text|tip|subtitle|aside|description)=(?:"([^"]*)"|\{\s*(?:'([^']*)'|"([^"]*)"|`([^`$]*)`)\s*\})/g)) {
    check(m[2] ?? m[3] ?? m[4] ?? m[5] ?? '', m.index!, m[1])
  }
  // Text between tags and braces: `>Save<`, `</b> and more {x}`.
  for (const m of source.matchAll(/(?<![=-])[>}]([^<>{}]*)(?=[<{])/g)) {
    const text = m[1]
    // Code between two blocks (a comparison's `>`, a generic's `>`, an arrow), not words on screen.
    // A `}` also ends an attribute's value, so what follows may be the next attribute's name.
    if (/[;`[\]]|&&|\|\||=>|[\w-]=|\w\s*[!=<>]?=+\s*\w|\s[?:]\s|^\s*([:)]|(return|const|let|if|else|function|export|case|from|interface|type|catch|class)\b)|[(,]\s*$/.test(text)) continue
    check(text, m.index!, 'text')
  }
  // {'a string'} written straight into the markup.
  for (const m of source.matchAll(/[>}]\s*\{\s*(?:'([^']*)'|"([^"]*)"|`([^`$]*)`)\s*\}/g)) check(m[1] ?? m[2] ?? m[3] ?? '', m.index!, 'text')
  // toast('a string') and toast(`a ${template}`).
  for (const m of source.matchAll(/\btoast\(\s*(['"`])((?:(?!\1)[^\\])*)\1/g)) check(m[2], m.index!, 'toast')
  return found
}

describe('the overlay has no English written into its components', () => {
  const dir = join(__dirname, '../src/preload/overlay')
  const files = readdirSync(dir).filter((f) => f.endsWith('.tsx'))
  it('scans the overlay files', () => expect(files).toContain('Modals.tsx'))
  it('catches English in the components\' own text props, and lets names and units through', () => {
    const sample = [
      '<IconButton icon="close" label="Close" />',
      '<Row title={t.a} hint="Some words" />',
      '<Section aside={\'Only words\'} title="Fine">{c}</Section>',
      '<p>Hello there</p>',
      '<Row title="YouputDesk" hint="20 Hz" />',
    ].join('\n')
    expect(findEnglishIn(sample, 'sample.tsx').map((f) => f.split(' ')[1])).toEqual(['label', 'hint', 'aside', 'title', 'text'])
  })
  it.each(files)('%s: all text comes from the language table', (file) => {
    expect(findEnglish(join(dir, file))).toEqual([])
  })
})
