import { ar } from './ar'
import { ckb } from './ckb'
import { en } from './en'
import type { Lang } from './format'
import { tr } from './tr'

export { formatDate } from './dates'
export { formatNumber, formatSigned, plural, type Lang } from './format'

/** The language setting: one of ours, or 'auto' to follow YouTube Music, then the system. */
export type LanguageSetting = 'auto' | Lang

/** Each language under its own name, so people can find theirs whatever the app is showing. */
export const LANGUAGES: readonly { id: Lang; name: string; rtl: boolean }[] = [
  { id: 'en', name: 'English', rtl: false },
  { id: 'tr', name: 'Türkçe', rtl: false },
  { id: 'ckb', name: 'کوردی', rtl: true },
  { id: 'ar', name: 'العربية', rtl: true },
]

export const isRtl = (lang: Lang): boolean => LANGUAGES.some((l) => l.id === lang && l.rtl)

/** Our language for a locale tag such as 'tr-TR' or 'ckb-IQ'. Only the language part counts. */
export function toLang(tag: string | undefined | null): Lang | null {
  const parts = (tag ?? '').toLowerCase().split(/[-_]/)
  // Windows names Central Kurdish 'ku-Arab-IQ'. Plain 'ku', 'ku-Latn' and 'kmr' are Northern Kurdish, which we don't have.
  if (parts[0] === 'ku') return parts.includes('arab') ? 'ckb' : null
  const primary = parts[0]
  return LANGUAGES.find((l) => l.id === primary)?.id ?? null
}

/** A stored language setting, read defensively: anything but 'auto' or a language we have is 'auto'. */
export const languageSetting = (stored: unknown): LanguageSetting =>
  LANGUAGES.some((l) => l.id === stored) ? (stored as Lang) : 'auto'

/** The setting if it names a language, else YouTube Music's language, else the first system language we have, else English. */
export function resolveLanguage(setting: LanguageSetting, ytmHl: string, system: readonly string[]): Lang {
  if (setting !== 'auto') return setting
  return toLang(ytmHl) ?? system.map(toLang).find((l) => l !== null) ?? 'en'
}

/** The shape of `en` with every string leaf widened to `string`, and functions keeping their parameters. */
type Widen<T> = T extends string ? string : T extends (...args: infer A) => string ? (...args: A) => string : { [K in keyof T]: Widen<T[K]> }
export type Messages = Widen<typeof en>

export type DeepPartial<T> = T extends (...args: never[]) => unknown ? T : { [K in keyof T]?: DeepPartial<T[K]> }
/** What a language file supplies: any part of Messages. Missing parts show in English. */
export type Translation = DeepPartial<Messages>

const isTable = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** `partial` laid over `base`, group by group. Neither argument is changed. */
export function mergeMessages<T>(base: T, partial: DeepPartial<T>): T {
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [key, value] of Object.entries(partial as Record<string, unknown>)) {
    if (value === undefined) continue
    const current = out[key]
    out[key] = isTable(current) && isTable(value) ? mergeMessages(current, value as DeepPartial<typeof current>) : value
  }
  return out as T
}

const TRANSLATIONS: Record<Exclude<Lang, 'en'>, Translation> = { tr, ckb, ar }
const cache = new Map<Lang, Messages>()

/** All the text for a language, with English filling anything it lacks. */
export function messages(lang: Lang): Messages {
  let found = cache.get(lang)
  if (!found) {
    const table = lang === 'en' ? undefined : TRANSLATIONS[lang]
    // A language with no table (a stale value) shows English rather than throwing.
    found = table ? mergeMessages<Messages>(en as Messages, table) : (en as Messages)
    cache.set(lang, found)
  }
  return found
}
