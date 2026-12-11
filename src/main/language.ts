/** The app's language in main: from the setting, YouTube Music's language and the system's. Pushed to every window. */
import { app, ipcMain } from 'electron'
import { languageSetting, messages, type Lang, type Messages } from '../shared/i18n'
import { cleanHl, LanguageTracker } from '../shared/i18n/tracker'
import { IPC } from '../shared/ipc'
import { broadcast, fromMain } from './context'
import { store } from './store'

export { cleanHl }

const tracker = new LanguageTracker()
const listeners = new Set<(lang: Lang) => void>()

export const currentLanguage = (): Lang => tracker.current
export const m = (): Messages => messages(tracker.current)
export const onLanguage = (cb: (lang: Lang) => void): void => void listeners.add(cb)

export function setupLanguage(): void {
  const system = app.getPreferredSystemLanguages()
  const refresh = () => {
    const lang = tracker.update({ setting: languageSetting(store.get('ui.language')), hl: store.get('ytm.language'), system })
    if (!lang) return
    broadcast(IPC.language, lang)
    for (const cb of listeners) cb(lang)
  }
  refresh()
  store.onDidChange('ui', refresh)
  store.onDidChange('ytm', refresh)

  ipcMain.on(IPC.ytmLanguage, (e, raw: unknown) => {
    const hl = cleanHl(raw)
    if (fromMain(e) && hl && hl !== store.get('ytm.language')) store.set('ytm.language', hl)
  })
}
