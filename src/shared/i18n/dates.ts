/** Dates in the app's language, always with Western digits. */
import type { Lang } from './format'

/** `weekday` and `month` are short, for chart labels; `day` is the number alone. */
export type DateStyle = 'weekday' | 'day' | 'month' | 'dayMonth' | 'monthYear'

const OPTIONS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  weekday: { weekday: 'short' },
  day: { day: 'numeric' },
  month: { month: 'short' },
  dayMonth: { day: 'numeric', month: 'long' },
  monthYear: { month: 'long', year: 'numeric' },
}

/** Chromium has no Sorani dates and would write them in English. Sunday first. */
const CKB_DAYS = ['یەکشەممە', 'دووشەممە', 'سێشەممە', 'چوارشەممە', 'پێنجشەممە', 'هەینی', 'شەممە']
const CKB_MONTHS = [
  'کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەمووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم',
]

export function formatDate(lang: Lang, at: number, style: DateStyle): string {
  const d = new Date(at)
  // Sorani and Arabic month names don't fit under a chart's bars.
  if (style === 'month' && (lang === 'ckb' || lang === 'ar')) return String(d.getMonth() + 1)
  if (lang === 'ckb') {
    const month = CKB_MONTHS[d.getMonth()]
    if (style === 'weekday') return CKB_DAYS[d.getDay()]
    if (style === 'day') return String(d.getDate())
    return style === 'dayMonth' ? `${d.getDate()}ی ${month}` : `${month}ی ${d.getFullYear()}`
  }
  return new Intl.DateTimeFormat(`${lang}-u-nu-latn`, OPTIONS[style]).format(d)
}
