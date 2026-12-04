import { describe, expect, it } from 'vitest'
import { compareVersions, notesToShow, RELEASE_NOTES, unseenNotes, type ReleaseNote } from '../src/shared/whats-new'

const note = (version: string): ReleaseNote => ({ version, items: [{ icon: 'sparkle', title: version, text: '' }] })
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

describe('notesToShow', () => {
  it('shows the unseen notes when there are any', () => {
    expect(notesToShow(NOTES, '0.6.0', '0.5.0').map((n) => n.version)).toEqual(['0.6.0'])
  })
  it('shows the history up to this version when opened again later', () => {
    expect(notesToShow(NOTES, '0.5.0', '0.5.0').map((n) => n.version)).toEqual(['0.5.0', '0.4.0'])
  })
})

describe('RELEASE_NOTES', () => {
  it('lists versions newest first, each with something to say', () => {
    const versions = RELEASE_NOTES.map((n) => n.version)
    expect(versions.every((v) => /^\d+\.\d+\.\d+$/.test(v))).toBe(true)
    expect([...versions].sort((a, b) => compareVersions(b, a))).toEqual(versions)
    expect(RELEASE_NOTES.every((n) => n.items.length > 0 && n.items.every((i) => i.title && i.text))).toBe(true)
  })
})
