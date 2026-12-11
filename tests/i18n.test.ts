import { describe, expect, it } from 'vitest'
import { formatNumber, isRtl, languageSetting, mergeMessages, messages, plural, resolveLanguage, toLang, type Lang } from '../src/shared/i18n'

describe('resolveLanguage', () => {
  it('uses an explicit setting over everything else', () => {
    expect(resolveLanguage('ar', 'tr', ['en'])).toBe('ar')
  })
  it('follows the YouTube Music language when set to auto', () => {
    expect(resolveLanguage('auto', 'tr-TR', [])).toBe('tr')
    expect(resolveLanguage('auto', 'ar', ['tr'])).toBe('ar')
  })
  it('falls back to the first supported system language', () => {
    expect(resolveLanguage('auto', 'de', ['ckb-IQ', 'en'])).toBe('ckb')
  })
  it('ends at English', () => {
    expect(resolveLanguage('auto', '', ['fr'])).toBe('en')
  })
})

describe('toLang', () => {
  it('reads only the language part of a tag', () => {
    expect(toLang('tr-TR')).toBe('tr')
    expect(toLang('ckb-IQ')).toBe('ckb')
    expect(toLang('AR_EG')).toBe('ar')
    expect(toLang('de')).toBeNull()
    expect(toLang('')).toBeNull()
    expect(toLang(undefined)).toBeNull()
  })
})

describe('isRtl', () => {
  it('is true for Sorani and Arabic only', () => {
    expect(isRtl('ckb')).toBe(true)
    expect(isRtl('ar')).toBe(true)
    expect(isRtl('tr')).toBe(false)
    expect(isRtl('en')).toBe(false)
  })
})

describe('formatNumber', () => {
  it('uses Western digits in every language', () => {
    expect(formatNumber('ar', 1.5, 1)).toBe('1.5')
    expect(formatNumber('ckb', 12, 0)).toBe('12')
  })
})

describe('plural', () => {
  it('picks the form for the language and falls back to other', () => {
    expect(plural('en', 1, { one: 'song', other: 'songs' })).toBe('song')
    expect(plural('en', 2, { one: 'song', other: 'songs' })).toBe('songs')
    expect(plural('ar', 2, { other: 'x' })).toBe('x')
  })
})

describe('mergeMessages', () => {
  it('overrides what the partial has and keeps the rest, including functions', () => {
    const base = { a: 'one', group: { b: 'two', c: (n: number) => `n${n}` } }
    const merged = mergeMessages(base, { group: { b: 'iki' } })
    expect(merged.a).toBe('one')
    expect(merged.group.b).toBe('iki')
    expect(merged.group.c(3)).toBe('n3')
    expect(base.group.b).toBe('two')
  })
})

describe('messages', () => {
  it('has the shared words in every language', () => {
    for (const lang of ['en', 'tr', 'ckb', 'ar'] as const) {
      expect(messages(lang).common.close).toBeTruthy()
    }
  })
  it('gives real Turkish for Turkish', () => {
    const tr = messages('tr')
    const en = messages('en')
    expect(tr.common.close).not.toBe(en.common.close)
    expect(tr.settings.playback.title).toBe('Oynatma')
    expect(tr.toolbar.panels.settings).toBe('Ayarlar')
  })
})

describe('room queue by-line', () => {
  it('reads the same in English for others, for you and for nobody', () => {
    const { byLine } = messages('en').room.queue
    expect(byLine('Artist', 'Ayşe', false)).toBe('Artist · added by Ayşe')
    expect(byLine('Artist', 'Ayşe', true)).toBe('Artist · added by you')
    expect(byLine('Artist', '', false)).toBe('Artist')
  })
})

describe('unknown languages', () => {
  it('languageSetting turns anything unsupported into auto', () => {
    expect(languageSetting('de')).toBe('auto')
    expect(languageSetting(undefined)).toBe('auto')
    expect(languageSetting(5)).toBe('auto')
    expect(languageSetting('ar')).toBe('ar')
    expect(languageSetting('auto')).toBe('auto')
  })
  it('a stored language we do not have still resolves to a supported one', () => {
    expect(['en', 'tr', 'ckb', 'ar']).toContain(resolveLanguage(languageSetting('de'), 'tr', []))
  })
  it('messages falls back to English for a language with no table', () => {
    expect(messages('de' as Lang)).toBe(messages('en'))
  })
})

describe('Kurdish tags', () => {
  it('maps Arabic-script Kurdish to Sorani, not Latin-script', () => {
    expect(toLang('ku-Arab-IQ')).toBe('ckb')
    expect(toLang('ku-Arab')).toBe('ckb')
    expect(toLang('ku')).toBeNull()
    expect(toLang('ku-Latn')).toBeNull()
    expect(toLang('kmr')).toBeNull()
  })
})
