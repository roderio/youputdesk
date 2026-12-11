// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { messages } from '../src/shared/i18n'
import { en } from '../src/shared/i18n/en'
import type { PlayerState } from '../src/shared/ipc'
import { applyText as applyMini, setPinned, setPlayback } from '../src/renderer/mini/text'
import { applyText as applyOffline } from '../src/renderer/offline/text'
import { applyText as applyUpdater, quipText, statusText } from '../src/renderer/updater/text'

const load = (win: string): void => {
  document.documentElement.innerHTML = readFileSync(join(__dirname, `../src/renderer/${win}/index.html`), 'utf8')
  document.documentElement.removeAttribute('dir')
  document.documentElement.lang = 'en'
}
const text = (id: string): string | null => document.getElementById(id)!.textContent

describe('offline window', () => {
  beforeEach(() => load('offline'))

  it('follows an RTL language', () => {
    applyOffline('ar')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('ar')
    expect(text('heading')).toBe(messages('ar').offline.heading)
    expect(text('line')).toBe(messages('ar').offline.line)
    expect(text('retry')).toBe(messages('ar').offline.retry)
  })

  it('follows an LTR language and the retry state', () => {
    applyOffline('tr', true)
    expect(document.documentElement.dir).toBe('ltr')
    expect(text('retry')).toBe(messages('tr').offline.connecting)
    expect(text('status')).toBe(messages('tr').offline.connectingStatus)
  })

  it('keeps the English wording in English', () => {
    applyOffline('en')
    expect(text('heading')).toBe('You’re offline')
    expect(text('retry')).toBe('Try again')
  })
})

const song = (over: Partial<PlayerState> = {}): PlayerState =>
  ({ videoId: 'abc', title: 'Song', artist: 'Band', playing: true, repeat: 'none', shuffle: false, duration: 100, position: 0, ad: false, ...over }) as PlayerState

describe('mini player window', () => {
  beforeEach(() => load('mini'))

  it('says nothing is playing in the language, right to left for Arabic', () => {
    applyMini('ar')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('ar')
    expect(text('title')).toBe(messages('ar').mini.nothingPlaying)
    expect(text('artist')).toBe(messages('ar').mini.startSong)
    expect(document.getElementById('open')!.title).toBe(messages('ar').mini.open)
  })

  it('labels the play, repeat and pin buttons from the state', () => {
    applyMini('en')
    setPlayback(song({ playing: true, repeat: 'all' }))
    expect(document.getElementById('play')!.getAttribute('aria-label')).toBe(en.mini.pause)
    expect(document.getElementById('repeat')!.title).toBe(en.mini.repeat.all)
    setPinned(true)
    expect(document.getElementById('pin')!.title).toBe(en.mini.keepOpenOn)
    // A language change relabels without a new state.
    applyMini('tr')
    expect(document.getElementById('play')!.getAttribute('aria-label')).toBe(messages('tr').mini.pause)
    expect(document.getElementById('pin')!.title).toBe(messages('tr').mini.keepOpenOn)
  })

  it('shows the song as it is, and the ad notice in the language', () => {
    applyMini('en')
    setPlayback(song())
    expect(text('title')).toBe('Song')
    expect(text('artist')).toBe('Band')
    setPlayback(song({ ad: true }))
    expect(text('title')).toBe('Ad playing')
  })
})

describe('updater window', () => {
  beforeEach(() => load('updater'))

  it('sets language, direction and the static text', () => {
    applyUpdater('ckb')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.documentElement.lang).toBe('ckb')
    expect(text('skip')).toBe(messages('ckb').updater.skip)
  })

  it('words each phase from the table', () => {
    expect(statusText('en', 'checking')).toBe('Checking for updates…')
    expect(statusText('en', 'downloading', '1.2.3')).toBe('Downloading YouputDesk 1.2.3')
    expect(statusText('en', 'installing', '1.2.3')).toBe('Installing YouputDesk 1.2.3…')
    expect(statusText('en', 'downloading')).toBe('Downloading YouputDesk')
    expect(quipText('en', 0)).toBe(en.updater.quips.bass)
  })
})
