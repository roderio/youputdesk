import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import { PARTITION, YTM_URL } from '../shared/config'
import { openSignIn } from './auth'
import { isLinux, windowIconName } from '../shared/platform'
import { asset, ctx, isOnScreen } from './context'
import { openExternal } from './external'
import { m } from './language'
import { isGoogleSignIn, isMainAllowed } from './navigation'
import { setupOfflineScreen } from './offline'
import { closeSplash } from './splash'
import { store } from './store'
import { setupTaskbar } from './taskbar'
import { showTrayHint } from './tray'

/** Saved bounds, or undefined if they no longer fit on any connected display. */
function restoredBounds() {
  const bounds = store.get('window.bounds')
  return bounds && isOnScreen(bounds) ? bounds : undefined
}

/**
 * YouTube Music normally draws within a few seconds. When it hasn't by now the connection is stuck or very slow:
 * show the window anyway, or the app looks like it never opened.
 */
const STALLED_MS = 10_000

// With the updater window up at launch, the main window loads hidden and appears once both it
// and the update check are done.
let ready = false
let released = true

// maximize() on a hidden window shows it on Windows, so it waits until the window may appear.
function present(win: BrowserWindow): void {
  if (store.get('window.maximized')) win.maximize()
  win.show()
  closeSplash()
}

/** Lets a deferred main window appear: right away if it has loaded, else as soon as it has. */
export function revealMainWindow(): void {
  released = true
  if (ready && ctx.main) present(ctx.main)
}

export function createMainWindow(opts: { deferShow?: boolean } = {}): BrowserWindow {
  released = !opts.deferShow
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    ...restoredBounds(),
    minWidth: 720,
    minHeight: 480,
    show: false,
    backgroundColor: '#030303',
    title: 'YouputDesk',
    // Same design as the tray icon.
    icon: asset(windowIconName(process.platform)),
    autoHideMenuBar: true,
    webPreferences: {
      partition: PARTITION,
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // Music keeps playing (and the EQ keeps running) while the window is hidden or minimised.
      backgroundThrottling: false,
      // The EQ's AudioContext must start without waiting for a click.
      autoplayPolicy: 'no-user-gesture-required',
    },
  })

  const appear = () => {
    clearTimeout(stalled)
    if (ready) return
    ready = true
    if (released) present(win)
  }
  win.once('ready-to-show', appear)
  const stalled = setTimeout(() => {
    offline.stalled()
    appear()
  }, STALLED_MS)
  win.once('closed', () => clearTimeout(stalled))

  let saveTimer: NodeJS.Timeout | undefined
  const saveBounds = () => {
    clearTimeout(saveTimer)
    store.set('window.maximized', win.isMaximized())
    if (!win.isMaximized() && !win.isMinimized()) store.set('window.bounds', win.getBounds())
  }
  const saveBoundsSoon = () => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(saveBounds, 500)
  }
  win.on('resize', saveBoundsSoon)
  win.on('move', saveBoundsSoon)

  // Closing hides to the tray so music keeps playing; Quit lives in the tray menu.
  win.on('close', (e) => {
    saveBounds()
    if (ctx.quitting || !store.get('tray.closeToTray')) return
    e.preventDefault()
    win.hide()
    if (!store.get('tray.trayHintShown')) {
      store.set('tray.trayHintShown', true)
      const t = m().tray
      showTrayHint(t.hintTitle, isLinux() ? t.hintLinux : t.hintWindows)
    }
  })

  // Once music has played, YTM adds a "Leave site?" beforeunload guard. Electron shows no dialog for
  // it and silently cancels the close instead, which would block Quit (and installing updates on
  // quit). There's nothing unsaved to lose, so always let the page go.
  win.webContents.on('will-prevent-unload', (e) => e.preventDefault())

  setupTaskbar(win)

  // Sign-in goes to the preload-free auth window; anything outside YouTube goes to the default browser.
  const route = (url: string): boolean => {
    if (isGoogleSignIn(url)) {
      openSignIn(url, win)
      return false
    }
    if (isMainAllowed(url)) return true
    openExternal(url)
    return false
  }

  win.webContents.on('will-navigate', (event, url) => {
    if (!route(url)) event.preventDefault()
  })
  win.webContents.on('will-redirect', (event, url) => {
    if (!route(url)) event.preventDefault()
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    route(url)
    return { action: 'deny' }
  })

  // Without a connection, a local page says so and reconnects; the rejected load needs nothing more.
  const offline = setupOfflineScreen(win)
  win.loadURL(YTM_URL).catch(() => {})
  return win
}
