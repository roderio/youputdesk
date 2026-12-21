/** "Delete all my data": everything YouputDesk keeps on this PC, gone in one step. */
import { app, dialog, session } from 'electron'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { PARTITION } from '../shared/config'
import { ctx } from './context'
import { m } from './language'
import { clearStats } from './stats'
import { store } from './store'

export async function deleteAllData(): Promise<void> {
  for (const s of [session.fromPartition(PARTITION), session.defaultSession]) {
    // Cookies (the Google sign-in), local storage, IndexedDB, service workers, cache.
    await s.clearStorageData().catch(() => {})
    await s.clearCache().catch(() => {})
    await s.clearAuthCache().catch(() => {})
  }
  for (const dir of ['lyrics-cache-v2', 'lyrics-cache-v3']) {
    await rm(join(app.getPath('userData'), dir), { recursive: true, force: true }).catch(() => {})
  }
  try {
    clearStats()
  } catch (err) {
    // A locked file mustn't stop the rest from being erased.
    console.warn('[YouputDesk] could not erase the listening history', err)
  }
  store.clear()
  ctx.quitting = true
  app.relaunch()
  app.exit(0)
}

/** From the App menu, which has no in-page confirmation of its own. */
export async function confirmDeleteAllData(): Promise<void> {
  const t = m().dialogs.deleteData
  const options: Electron.MessageBoxOptions = {
    type: 'warning',
    title: t.title,
    message: t.message,
    detail: t.detail,
    buttons: [t.confirm, m().common.cancel],
    defaultId: 1,
    cancelId: 1,
  }
  const { response } = ctx.main ? await dialog.showMessageBox(ctx.main, options) : await dialog.showMessageBox(options)
  if (response === 0) await deleteAllData()
}
