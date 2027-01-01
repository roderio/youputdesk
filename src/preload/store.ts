/** Overlay state: one small store shared by the toolbar, panels and background features. */
import { ipcRenderer } from 'electron'
import { useEffect, useState } from 'preact/hooks'
import { messages, type Lang, type Messages } from '../shared/i18n'
import { IPC, type AdState, type DiscordStatus, type PlayerState } from '../shared/ipc'
import type { PageWritableKey, Settings } from '../shared/settings'
import type { ActionId } from '../shared/shortcuts'
import type { Palette, Theme } from '../shared/themes'
import type { RoomUi } from './room'

export type Panel = 'eq' | 'lyrics' | 'room' | 'stats' | 'themes' | 'shortcuts' | 'settings'

/** What full screen shows beside the lyrics. */
export type FullPanel = 'queue' | 'search' | 'room'

export interface Toast {
  id: number
  text: string
  icon?: string
  /** A button on the toast, e.g. "Add". A toast with one stays up long enough to press it. */
  action?: { label: string; run: () => void }
}

export interface UiState {
  settings: Settings
  player: PlayerState | null
  ad: AdState
  panel: Panel | null
  fullLyrics: boolean
  fullPanel: FullPanel | null
  /** How many times Reload was pressed for a song's lyrics. */
  lyricsReload?: { videoId: string; times: number }
  cheatSheet: boolean
  welcome: boolean
  /** The What's new window is open. */
  whatsNew: boolean
  toasts: Toast[]
  failedShortcuts: ActionId[]
  discord: DiscordStatus
  palette: Palette | null
  /** Theme being edited; previewed live without saving. */
  draftTheme: Theme | null
  /** A shortcut field is capturing keys, so in-app shortcuts must not fire. */
  recording: boolean
  version: string
  /** Listening Rooms. */
  room: RoomUi
  /** YouTube Music has a signed-in account; null until known. */
  signedIn: boolean | null
  /** The app's language, worked out by main. */
  language: Lang
}

let state: UiState
const listeners = new Set<() => void>()

export const getState = (): UiState => state

export function initState(initial: UiState): void {
  state = initial
}

export function setState(patch: Partial<UiState>): void {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Subscribe a component to part of the state; re-renders only when that part changes. */
export function useUi<T>(select: (s: UiState) => T): T {
  const [value, setValue] = useState(() => select(state))
  useEffect(() => {
    const check = () => setValue(() => select(state))
    check()
    return subscribe(check)
  }, [])
  return value
}

/** The text in the app's language, for components. Re-renders when the language changes. */
export function useT(): Messages {
  return messages(useUi((s) => s.language))
}

/** The text in the app's language, for code outside components. */
export const currentMessages = (): Messages => messages(state.language)

/** Writes in flight per section. While a slider is dragged, main's echoes of older values must not snap it back. */
const pending = new Map<string, number>()

/** Change a settings section. Applied locally at once, then persisted by main (which echoes it back). */
export function updateSettings<K extends PageWritableKey>(key: K, patch: Partial<Settings[K]>): void {
  const next = { ...state.settings[key], ...patch } as Settings[K]
  setState({ settings: { ...state.settings, [key]: next } })
  pending.set(key, (pending.get(key) ?? 0) + 1)
  ipcRenderer.invoke(IPC.settingsSet, key, next).finally(() => pending.set(key, (pending.get(key) ?? 1) - 1))
}

/** Settings pushed by main: take them, except sections this page is still writing. */
export function receiveSettings(incoming: Settings): void {
  const merged = { ...incoming }
  for (const [key, count] of pending) {
    if (count > 0) (merged as Record<string, unknown>)[key] = state.settings[key as keyof Settings]
  }
  setState({ settings: merged })
}

let toastId = 0
export const dismissToast = (id: number): void => setState({ toasts: state.toasts.filter((x) => x.id !== id) })

export function toast(text: string, icon?: string, action?: Toast['action']): void {
  const t: Toast = { id: ++toastId, text, icon, action }
  setState({ toasts: [...state.toasts.slice(-2), t] })
  setTimeout(() => dismissToast(t.id), action ? 8000 : 2200)
}

export function openPanel(panel: Panel | null): void {
  // Full screen covers the page's panels; the room has a place of its own there.
  if (state.fullLyrics && panel === 'room') return toggleFullPanel('room')
  setState({ panel: state.panel === panel ? null : panel })
}

export const openFullScreen = (): void => setState({ fullLyrics: true, fullPanel: null, panel: null })
export const toggleFullPanel = (panel: FullPanel): void => setState({ fullPanel: state.fullPanel === panel ? null : panel })
