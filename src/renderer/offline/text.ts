/** The offline screen's wording, in the app's language. Pure DOM code, so tests can load the page without the preload. */
import { isRtl, messages, type Lang } from '../../shared/i18n'

const $ = (id: string) => document.getElementById(id) as HTMLElement

/** Sets the language, the direction and every text; `retrying` picks the button's and the status line's wording. */
export function applyText(lang: Lang, retrying = false): void {
  const t = messages(lang).offline
  document.documentElement.lang = lang
  document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr'
  $('heading').textContent = t.heading
  $('line').textContent = t.line
  $('retry').textContent = retrying ? t.connecting : t.retry
  $('status').textContent = retrying ? t.connectingStatus : ''
}
