/** The updater window's wording, in the app's language. Pure DOM code, so tests can load the page without the preload. */
import { isRtl, messages, type Lang } from '../../shared/i18n'
import { phaseText, quipsFor } from '../../shared/update-ui'

const $ = (id: string) => document.getElementById(id) as HTMLElement

/** Sets the language, the direction and the text that doesn't depend on the phase. */
export function applyText(lang: Lang): void {
  const t = messages(lang).updater
  document.documentElement.lang = lang
  document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr'
  $('card').setAttribute('aria-label', t.cardLabel)
  $('skip').textContent = t.skip
}

/** The status line for a phase. */
export const statusText = (lang: Lang, phase: 'checking' | 'downloading' | 'installing' | 'opening', version?: string): string =>
  phaseText(messages(lang).updater, phase, version)

/** The rotating line at `index` (wrapping round). */
export function quipText(lang: Lang, index: number): string {
  const quips = quipsFor(lang)
  return quips[((index % quips.length) + quips.length) % quips.length]
}

export const quipCount = (lang: Lang): number => quipsFor(lang).length

export const backSoon = (lang: Lang): string => messages(lang).updater.backSoon
