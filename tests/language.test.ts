import { describe, expect, it } from 'vitest'
import { cleanHl, LanguageTracker } from '../src/shared/i18n/tracker'

describe('cleanHl', () => {
  it('keeps a locale tag', () => {
    expect(cleanHl('tr-TR')).toBe('tr-TR')
    expect(cleanHl('ckb')).toBe('ckb')
  })
  it('drops anything else', () => {
    expect(cleanHl('<script>')).toBe('')
    expect(cleanHl(42)).toBe('')
    expect(cleanHl('x'.repeat(40))).toBe('')
  })
})

describe('LanguageTracker', () => {
  it('reports a language only when it changes', () => {
    const t = new LanguageTracker()
    expect(t.update({ setting: 'auto', hl: '', system: ['tr-TR'] })).toBe('tr')
    expect(t.update({ setting: 'auto', hl: '', system: ['tr-TR'] })).toBeNull()
    expect(t.update({ setting: 'auto', hl: 'ar', system: ['tr-TR'] })).toBe('ar')
    expect(t.update({ setting: 'ckb', hl: 'ar', system: [] })).toBe('ckb')
    expect(t.update({ setting: 'ckb', hl: 'en', system: [] })).toBeNull()
  })
  it('starts in English, so English is no change', () => {
    expect(new LanguageTracker().update({ setting: 'auto', hl: '', system: [] })).toBeNull()
  })
  it('knows the current language', () => {
    const t = new LanguageTracker()
    expect(t.current).toBe('en')
    t.update({ setting: 'tr', hl: '', system: [] })
    expect(t.current).toBe('tr')
  })
})
