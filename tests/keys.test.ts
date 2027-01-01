// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  ipcRenderer: { invoke: () => Promise.resolve(null), send: () => {}, on: () => {} },
  contextBridge: { executeInMainWorld: () => null },
}))

import { setupKeys } from '../src/preload/keys'
import { IDLE_ROOM } from '../src/preload/room'
import { getState, initState, type UiState } from '../src/preload/store'
import { DEFAULT_SETTINGS } from '../src/shared/settings'

setupKeys()
beforeEach(() => initState({
  settings: DEFAULT_SETTINGS, player: null, ad: { active: false, skippable: false }, panel: null, fullLyrics: true, fullPanel: 'search',
  cheatSheet: false, welcome: false, whatsNew: false, toasts: [], failedShortcuts: [], discord: { enabled: false, connected: false } as unknown as UiState['discord'],
  palette: null, draftTheme: null, recording: false, version: '1.2.3', room: IDLE_ROOM, signedIn: true, language: 'en',
}))
const escape = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))

describe('Escape in full screen', () => {
  it('closes the panel first, then full screen', () => {
    escape()
    expect([getState().fullPanel, getState().fullLyrics]).toEqual([null, true])
    escape()
    expect(getState().fullLyrics).toBe(false)
  })
})
