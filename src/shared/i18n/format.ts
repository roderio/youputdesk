/**
 * Number and plural helpers. They import no language table, so the tables themselves can use them
 * without a cycle; index.ts re-exports them for everyone else.
 */

export type Lang = 'en' | 'tr' | 'ckb' | 'ar'

/** A number in the language's grouping and decimal style, always with Western digits (the app shows 0-9 everywhere). */
export function formatNumber(lang: Lang, n: number, maxFractionDigits = 0): string {
  return new Intl.NumberFormat(`${lang}-u-nu-latn`, { maximumFractionDigits: maxFractionDigits }).format(n)
}

/** Like formatNumber with an explicit plus for positive values ("+3", "0", "-3"). Wrap the result in a left-to-right isolate (<bdi dir="ltr">) inside right-to-left text. */
export function formatSigned(lang: Lang, n: number, maxFractionDigits = 0): string {
  const text = formatNumber(lang, n, maxFractionDigits)
  return n > 0 ? `+${text}` : text
}

/** The form of a word that fits the count in this language. */
export function plural(lang: Lang, n: number, forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }): string {
  return forms[new Intl.PluralRules(lang).select(n)] ?? forms.other
}
