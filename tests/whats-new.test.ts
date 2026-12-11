import { describe, expect, it } from 'vitest'
import { compareVersions, localText, notesHistory, RELEASE_NOTES, shouldShowNotes, unseenNotes, type ReleaseNote } from '../src/shared/whats-new'

const note = (version: string, fixes = false): ReleaseNote => ({ version, fixes, items: [{ icon: 'sparkle', title: { en: version }, text: { en: '' } }] })
const NOTES = [note('0.6.0'), note('0.5.0'), note('0.4.0')]

describe('compareVersions', () => {
  it('compares numerically, not as text', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBeGreaterThan(0)
    expect(compareVersions('0.5.0', '0.5.0')).toBe(0)
    expect(compareVersions('0.4.2', '0.5.0')).toBeLessThan(0)
    expect(compareVersions('1.0.0', '0.99.99')).toBeGreaterThan(0)
  })
})

describe('unseenNotes', () => {
  it('shows what came out since the version someone last saw', () => {
    expect(unseenNotes(NOTES, '0.6.0', '0.4.0').map((n) => n.version)).toEqual(['0.6.0', '0.5.0'])
  })
  it('shows nothing once they have seen this version', () => {
    expect(unseenNotes(NOTES, '0.6.0', '0.6.0')).toEqual([])
  })
  it('shows only this version to people upgrading from before the window existed', () => {
    expect(unseenNotes(NOTES, '0.6.0', '').map((n) => n.version)).toEqual(['0.6.0'])
  })
  it('stays quiet for a version without notes (a small fix)', () => {
    expect(unseenNotes(NOTES, '0.6.1', '0.6.0')).toEqual([])
  })
  it('never shows notes for a version newer than the one running', () => {
    expect(unseenNotes(NOTES, '0.5.0', '0.4.0').map((n) => n.version)).toEqual(['0.5.0'])
  })
})

describe('shouldShowNotes', () => {
  const notes = [note('0.6.1', true), note('0.6.0'), note('0.5.1', true), note('0.5.0')]
  it('opens after an update with new features', () => {
    expect(shouldShowNotes(notes, '0.6.0', '0.5.0')).toBe(true)
  })
  it('stays closed after an update with only fixes', () => {
    expect(shouldShowNotes(notes, '0.6.1', '0.6.0')).toBe(false)
  })
  it('opens when fixes and features piled up since the last update', () => {
    expect(shouldShowNotes(notes, '0.6.1', '0.5.0')).toBe(true)
  })
  it('stays closed once this version has been seen', () => {
    expect(shouldShowNotes(notes, '0.6.1', '0.6.1')).toBe(false)
  })
})

describe('notesHistory', () => {
  const notes = [note('0.6.1', true), note('0.6.0'), note('0.5.1', true), note('0.5.0'), note('0.4.0')]
  const versions = (list: ReleaseNote[]) => list.map((n) => n.version)
  it('lists everything since the old version as new, and the rest as earlier', () => {
    const { fresh, earlier } = notesHistory(notes, '0.6.1', '0.5.0')
    expect(versions(fresh)).toEqual(['0.6.1', '0.6.0', '0.5.1'])
    expect(versions(earlier)).toEqual(['0.5.0', '0.4.0'])
  })
  it('shows the whole history, none of it new, when opened again later', () => {
    const { fresh, earlier } = notesHistory(notes, '0.6.1', '0.6.1')
    expect(fresh).toEqual([])
    expect(versions(earlier)).toEqual(['0.6.1', '0.6.0', '0.5.1', '0.5.0', '0.4.0'])
  })
  it('never lists versions newer than the one running', () => {
    expect(versions(notesHistory(notes, '0.6.0', '0.5.0').fresh)).toEqual(['0.6.0', '0.5.1'])
  })
})

describe('RELEASE_NOTES', () => {
  it('lists versions newest first, each with something to say', () => {
    const versions = RELEASE_NOTES.map((n) => n.version)
    expect(versions.every((v) => /^\d+\.\d+\.\d+$/.test(v))).toBe(true)
    expect([...versions].sort((a, b) => compareVersions(b, a))).toEqual(versions)
    expect(RELEASE_NOTES.every((n) => n.items.length > 0)).toBe(true)
  })
  it('has English for every title and text, and no language left empty', () => {
    for (const item of RELEASE_NOTES.flatMap((n) => n.items)) {
      for (const t of [item.title, item.text]) {
        expect(t.en.trim()).not.toBe('')
        for (const value of Object.values(t)) expect(value?.trim()).not.toBe('')
      }
    }
  })
  it('points menu paths with ← in right-to-left text, where → would point back against the reading order', () => {
    for (const item of RELEASE_NOTES.flatMap((n) => n.items)) {
      for (const t of [item.title, item.text]) {
        expect(t.ckb ?? '').not.toContain('→')
        expect(t.ar ?? '').not.toContain('→')
      }
    }
  })
  it('has Turkish, Sorani and Arabic for every release up to 0.6.1', () => {
    const translated = RELEASE_NOTES.filter((n) => compareVersions(n.version, '0.6.1') <= 0)
    expect(translated).toHaveLength(10)
    for (const item of translated.flatMap((n) => n.items)) {
      for (const t of [item.title, item.text]) expect(Object.keys(t).sort()).toEqual(['ar', 'ckb', 'en', 'tr'])
    }
  })
})

describe('localText', () => {
  it('picks the language when the note has it', () => {
    expect(localText({ en: 'A', tr: 'B' }, 'tr')).toBe('B')
  })
  it('falls back to English when the language is missing', () => {
    expect(localText({ en: 'A' }, 'ar')).toBe('A')
  })
  it('gives English for English', () => {
    expect(localText({ en: 'A', tr: 'B' }, 'en')).toBe('A')
  })
})
