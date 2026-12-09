// Offline-screen preload: our own page, so a tiny API on window is fine here.
// Type-only imports from shared code (see the note in mini.ts).
import { contextBridge, ipcRenderer } from 'electron'
import type { IPC as Channels, OfflineStatus } from '../shared/ipc'

const STATUS: (typeof Channels)['offlineStatus'] = 'offline:status'
const RETRY: (typeof Channels)['offlineRetry'] = 'offline:retry'

const api = {
  onStatus: (cb: (s: OfflineStatus) => void) => ipcRenderer.on(STATUS, (_e, s: OfflineStatus) => cb(s)),
  /** Load YouTube Music again now. */
  retry: () => ipcRenderer.send(RETRY),
}

export type OfflineApi = typeof api

contextBridge.exposeInMainWorld('offline', api)
