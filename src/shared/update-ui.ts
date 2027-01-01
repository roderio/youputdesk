/** Text for the updater window. Pure, so it's shared with tests. */
import { messages, type Lang, type Messages } from './i18n'
import { en } from './i18n/en'

/** The English lines while an update downloads, to keep the wait light. */
export const QUIPS: readonly string[] = Object.values(en.updater.quips)

/** The rotating lines in a language (English fills what a translation lacks). */
export const quipsFor = (lang: Lang): string[] => Object.values(messages(lang).updater.quips)

/** A size in MB with one decimal, in the language's separators and Western digits. */
const mb = (lang: Lang, bytes: number): string =>
  new Intl.NumberFormat(`${lang}-u-nu-latn`, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bytes / 1_048_576)

/** "12.4 / 38.0 MB · 4.1 MB/s"; parts are left out when unknown. */
export function formatProgress(transferred: number, total?: number, bytesPerSecond?: number, lang: Lang = 'en'): string {
  const t = messages(lang).updater
  const size = total && total > 0 ? t.megabytesOf(mb(lang, transferred), mb(lang, total)) : t.megabytes(mb(lang, transferred))
  return bytesPerSecond && bytesPerSecond > 0 ? `${size} · ${t.perSecond(mb(lang, bytesPerSecond))}` : size
}

/** The status line for a phase. `version` is the update's, once known. */
export function phaseText(t: Messages['updater'], phase: 'checking' | 'downloading' | 'installing' | 'opening', version?: string): string {
  if (phase === 'checking') return t.checking
  if (phase === 'opening') return t.opening
  return phase === 'downloading' ? t.downloading(version ?? '') : t.installing(version ?? '')
}
