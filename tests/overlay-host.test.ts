// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../src/shared/settings'

vi.mock('electron', () => ({ ipcRenderer: { invoke: () => Promise.resolve(), send: () => {}, on: () => {} } }))

import { mountOverlay, shadowRoots } from '../src/preload/overlay/mount'
import { initState, setState, type UiState } from '../src/preload/store'

const initial = (language: UiState['language']): UiState => ({
  settings: DEFAULT_SETTINGS, player: null, ad: { active: false, skippable: false }, panel: null, fullLyrics: false, fullPanel: null,
  cheatSheet: false, welcome: false, whatsNew: false, toasts: [], failedShortcuts: [], discord: { enabled: false, connected: false },
  palette: null, draftTheme: null, recording: false, version: '1.2.3', room: {} as UiState['room'], signedIn: null, language,
})

describe('overlay host direction', () => {
  it('follows the app language, not the page', async () => {
    class Sheet {
      replaceSync() {}
    }
    vi.stubGlobal('CSSStyleSheet', Sheet)
    Object.defineProperty(ShadowRoot.prototype, 'adoptedStyleSheets', { value: [], writable: true, configurable: true })
    initState(initial('ar'))
    mountOverlay()
    const host = shadowRoots[0].host as HTMLElement
    expect(host.dir).toBe('rtl')
    expect(host.lang).toBe('ar')
    setState({ language: 'en' })
    await new Promise((r) => setTimeout(r, 20))
    expect(host.dir).toBe('ltr')
    expect(host.lang).toBe('en')
  })
})
