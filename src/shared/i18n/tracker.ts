import { resolveLanguage, type Lang, type LanguageSetting } from './index'

/** A locale tag from the page ('tr', 'tr-TR', 'zh-Hant-TW'), or '' for anything else. */
export function cleanHl(raw: unknown): string {
  return typeof raw === 'string' && /^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8}){0,2}$/.test(raw) && raw.length <= 20 ? raw : ''
}

/** Works out the app's language from its inputs and says so only when it changes. Starts in English. */
export class LanguageTracker {
  current: Lang = 'en'

  update(input: { setting: LanguageSetting; hl: string; system: readonly string[] }): Lang | null {
    const next = resolveLanguage(input.setting, input.hl, input.system)
    if (next === this.current) return null
    this.current = next
    return next
  }
}
