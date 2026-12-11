import { describe, expect, it } from 'vitest'
import { messages } from '../src/shared/i18n'
import { formatProgress, phaseText, QUIPS, quipsFor } from '../src/shared/update-ui'

describe('formatProgress', () => {
  it('shows size and speed in MB', () => {
    expect(formatProgress(13_002_342, 39_845_888, 4_299_161)).toBe('12.4 / 38.0 MB · 4.1 MB/s')
  })

  it('leaves out an unknown total', () => {
    expect(formatProgress(1_048_576, undefined, 1_048_576)).toBe('1.0 MB · 1.0 MB/s')
    expect(formatProgress(1_048_576, 0)).toBe('1.0 MB')
  })

  it('leaves out a zero speed', () => {
    expect(formatProgress(0, 1_048_576, 0)).toBe('0.0 / 1.0 MB')
  })
})

describe('QUIPS', () => {
  it('are non-empty and unique', () => {
    expect(QUIPS.length).toBeGreaterThan(1)
    expect(QUIPS.every((q) => q.trim().length > 0)).toBe(true)
    expect(new Set(QUIPS).size).toBe(QUIPS.length)
  })
})

describe('in other languages', () => {
  it('formats sizes with each language’s decimal mark and Western digits', () => {
    expect(formatProgress(13_002_342, 39_845_888, 4_299_161, 'tr')).toBe('12,4 / 38,0 MB · 4,1 MB/sn')
    expect(formatProgress(13_002_342, 39_845_888, 4_299_161, 'ar')).toMatch(/^12[.,٫]4/u)
    expect(formatProgress(13_002_342, undefined, undefined, 'ar')).not.toMatch(/[٠-٩]/u)
  })

  it('has the English lines in English, and as many of its own in Turkish', () => {
    expect(quipsFor('en')).toEqual([...QUIPS])
    expect(quipsFor('tr')).toHaveLength(QUIPS.length)
    expect(quipsFor('tr')).toContain('Baslar akort ediliyor…')
  })

  it('words the phases from the messages', () => {
    const t = messages('en').updater
    expect(phaseText(t, 'checking')).toBe('Checking for updates…')
    expect(phaseText(t, 'downloading', '2.0.0')).toBe('Downloading YouputDesk 2.0.0')
    expect(phaseText(t, 'installing')).toBe('Installing YouputDesk…')
  })
})
