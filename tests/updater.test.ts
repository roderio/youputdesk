import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The updater talks to Electron, electron-updater and the splash window; replace them so the install
// flow can run here. quitAndInstall fails the way a cancelled .deb password prompt does: it emits 'error'.
const h = vi.hoisted(() => ({
  updater: null as unknown as EventEmitter & Record<string, unknown>,
  ctx: { main: null as unknown, quitting: false },
  closeSplash: vi.fn(),
  openSplash: vi.fn(),
  sendSplash: vi.fn(),
  showMainWindow: vi.fn(),
}))

vi.mock('electron', () => ({ app: { isPackaged: true, getVersion: () => '0.3.0' }, dialog: { showMessageBox: vi.fn() } }))
vi.mock('electron-updater', async () => {
  const { EventEmitter } = await import('node:events')
  const u = new EventEmitter() as EventEmitter & Record<string, unknown>
  u.checkForUpdates = vi.fn(async () => ({ isUpdateAvailable: true, updateInfo: { version: '0.3.1' } }))
  u.quitAndInstall = vi.fn(() => u.emit('error', new Error('pkexec: Request dismissed')))
  h.updater = u
  return { default: { autoUpdater: u } }
})
vi.mock('../src/main/context', () => ({ ctx: h.ctx, showMainWindow: h.showMainWindow }))
vi.mock('../src/main/splash', () => ({ closeSplash: h.closeSplash, openSplash: h.openSplash, sendSplash: h.sendSplash }))
vi.mock('../src/main/notifications', () => ({ showUpdateDownloading: vi.fn(), showUpdateReady: vi.fn() }))
vi.mock('../src/main/store', () => ({
  store: { store: { privacy: { consented: true, updateChecks: true } }, get: vi.fn(), onDidChange: vi.fn() },
}))

const { restartToUpdate, runLaunchUpdate, setupUpdater } = await import('../src/main/updater')
setupUpdater()

describe('a failed install', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    h.ctx.quitting = false
    h.ctx.main = { hide: vi.fn() }
    vi.clearAllMocks()
  })
  afterEach(() => vi.useRealTimers())

  it('from Restart to update brings the app back instead of leaving "Installing…" up', () => {
    h.updater.emit('update-downloaded', { version: '0.3.1' })
    restartToUpdate()
    vi.advanceTimersByTime(1000)
    expect(h.updater.quitAndInstall).toHaveBeenCalled()
    expect(h.closeSplash).toHaveBeenCalled()
    expect(h.ctx.quitting).toBe(false)
    expect(h.showMainWindow).toHaveBeenCalled()
  })

  it('at launch opens the app instead of leaving "Installing…" up', () => {
    const onDone = vi.fn()
    runLaunchUpdate(onDone)
    h.updater.emit('update-available', { version: '0.3.1' })
    h.updater.emit('update-downloaded', { version: '0.3.1' })
    vi.advanceTimersByTime(1000)
    expect(h.updater.quitAndInstall).toHaveBeenCalled()
    expect(h.closeSplash).toHaveBeenCalled()
    expect(h.ctx.quitting).toBe(false)
    expect(onDone).toHaveBeenCalled()
  })
})

describe('downloading', () => {
  // Fetching only the changed pieces means hundreds of small requests, one after another, once the engine is new.
  it('fetches the whole file when the update comes with another Electron', () => {
    h.updater.emit('update-available', { version: '0.3.1', vendor: { electron: '0.0.1' } })
    expect(h.updater.disableDifferentialDownload).toBe(true)
  })

  it('fetches only what changed when Electron is the same, or the feed doesn’t say', () => {
    h.updater.emit('update-available', { version: '0.3.1', vendor: { electron: process.versions.electron } })
    expect(h.updater.disableDifferentialDownload).toBe(false)
    h.updater.emit('update-available', { version: '0.3.1' })
    expect(h.updater.disableDifferentialDownload).toBe(false)
  })
})

describe('opening the app after the check', () => {
  const argv = process.argv
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
  })
  afterEach(() => {
    vi.useRealTimers()
    process.argv = argv
  })

  it('keeps the small window up, saying so, until the main window appears', async () => {
    vi.mocked(h.updater.checkForUpdates as () => Promise<unknown>).mockResolvedValueOnce({ isUpdateAvailable: false })
    const onDone = vi.fn()
    runLaunchUpdate(onDone)
    await vi.advanceTimersByTimeAsync(300)
    expect(onDone).toHaveBeenCalledOnce()
    expect(h.sendSplash).toHaveBeenLastCalledWith({ phase: 'opening' })
    expect(h.closeSplash).not.toHaveBeenCalled()
  })

  it('doesn’t check or install again right after an update, even one that failed', async () => {
    process.argv = [...argv, '--updated']
    const onDone = vi.fn()
    runLaunchUpdate(onDone)
    expect(h.openSplash).toHaveBeenCalled()
    expect(h.sendSplash).toHaveBeenLastCalledWith({ phase: 'opening' })
    expect(onDone).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(3000)
    expect(h.updater.checkForUpdates).not.toHaveBeenCalled()
  })
})
