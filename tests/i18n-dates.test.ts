import { describe, expect, it } from 'vitest'
import { formatDate } from '../src/shared/i18n'

const TUESDAY = new Date(2026, 11, 22, 12).getTime()

describe('formatDate', () => {
  it('writes dates in English, Turkish and Arabic with Western digits', () => {
    expect(formatDate('en', TUESDAY, 'weekday')).toBe('Tue')
    expect(formatDate('en', TUESDAY, 'month')).toBe('Dec')
    expect(formatDate('tr', TUESDAY, 'dayMonth')).toBe('22 Aralık')
    expect(formatDate('ar', TUESDAY, 'monthYear')).toMatch(/ديسمبر.*2026/)
  })
  // Chromium has no Sorani dates and would fall back to English, so the app has its own.
  it('writes Sorani dates from its own names', () => {
    expect(formatDate('ckb', TUESDAY, 'weekday')).toBe('سێشەممە')
    expect(formatDate('ckb', TUESDAY, 'dayMonth')).toBe('22ی کانوونی یەکەم')
    expect(formatDate('ckb', TUESDAY, 'monthYear')).toBe('کانوونی یەکەمی 2026')
  })
  it('numbers months in the charts where names are too long, and gives plain days', () => {
    expect(formatDate('ckb', TUESDAY, 'month')).toBe('12')
    expect(formatDate('ar', TUESDAY, 'month')).toBe('12')
    expect(formatDate('ckb', TUESDAY, 'day')).toBe('22')
  })
})
