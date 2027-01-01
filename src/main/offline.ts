/**
 * Offline screen: when YouTube Music can't load for lack of a connection, the main window would stay blank.
 * Instead a small local page covers it, says so, and loads YouTube Music again once the connection is back
 * (when the system reports it, on a timer, or from the Try again button).
 *
 * It follows the system's light or dark setting. YouTube Music itself only comes in dark, so this is the one
 * screen of the main window that can.
 */
import { ipcMain, nativeTheme, WebContentsView, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { YTM_URL } from '../shared/config'
import { IPC, type OfflineStatus } from '../shared/ipc'
import { retryDelay, showsOfflineScreen } from '../shared/offline'
import { currentLanguage, onLanguage } from './language'
import { isMainAllowed } from './navigation'

/** Matches each theme's page background, so the view never flashes the other colour while it loads. */
const background = (): string => (nativeTheme.shouldUseDarkColors ? '#030303' : '#f6f6f7')

/** A load that hasn't answered by now probably never will: start it over. */
const HUNG_MS = 30_000

export function setupOfflineScreen(win: BrowserWindow): {
  /** The first load is taking too long: say so over the blank window, while the load carries on. */
  stalled(): void
} {
  const page = win.webContents
  let view: WebContentsView | null = null
  /** The page to load again: the one that failed, if the main window may show it. */
  let url = YTM_URL
  /** The load in progress (or the last one) failed for lack of a connection. */
  let failed = false
  let retrying = false
  /** Up because the page is slow, not because it failed: goes away as soon as there is something to see. */
  let waiting = false
  let attempt = 0
  let timer: NodeJS.Timeout | undefined

  const status = (): OfflineStatus => ({ retrying, language: currentLanguage() })
  const send = () => {
    if (view && !view.webContents.isLoading()) view.webContents.send(IPC.offlineStatus, status())
  }

  const layout = () => {
    if (!view) return
    const [width, height] = win.getContentSize()
    view.setBounds({ x: 0, y: 0, width, height })
  }
  const recolour = () => view?.setBackgroundColor(background())

  function show(): void {
    if (view) return
    const v = new WebContentsView({
      webPreferences: {
        preload: join(import.meta.dirname, '../preload/offline.cjs'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    })
    view = v
    v.setBackgroundColor(background())
    // A local page: it never navigates anywhere.
    v.webContents.on('will-navigate', (e) => e.preventDefault())
    // isLoading() is still true during did-finish-load, so send() would skip it and the screen would stay in
    // English until the first retry. The page's listener is ready by now: send straight away.
    v.webContents.on('did-finish-load', () => v.webContents.send(IPC.offlineStatus, status()))
    win.contentView.addChildView(v)
    layout()
    if (process.env.ELECTRON_RENDERER_URL) v.webContents.loadURL(`${process.env.ELECTRON_RENDERER_URL}/offline/index.html`)
    else v.webContents.loadFile(join(import.meta.dirname, '../renderer/offline/index.html'))
    // Keyboard focus moves to the Try again button, if the window has focus.
    if (win.isFocused()) v.webContents.focus()
  }

  function hide(): void {
    clearTimeout(timer)
    attempt = 0
    waiting = false
    const v = view
    view = null
    if (!v) return
    win.contentView.removeChildView(v)
    v.webContents.close()
    if (win.isFocused()) page.focus()
  }

  function retry(): void {
    clearTimeout(timer)
    if (retrying || !view) return
    retrying = true
    send()
    timer = setTimeout(() => {
      retrying = false
      retry()
    }, HUNG_MS)
    // The offline screen handles a failure; the rejection carries nothing more.
    page.loadURL(url).catch(() => {})
  }

  function scheduleRetry(): void {
    clearTimeout(timer)
    timer = setTimeout(retry, retryDelay(attempt++))
  }

  page.on('did-start-loading', () => {
    failed = false
  })
  page.on('did-fail-load', (_e, code, _description, failedUrl, isMainFrame) => {
    if (!isMainFrame || !showsOfflineScreen(code, !!view)) return
    failed = true
    url = isMainAllowed(failedUrl) ? failedUrl : YTM_URL
    show()
  })
  page.on('dom-ready', () => {
    if (waiting && !failed) hide()
  })
  page.on('did-stop-loading', () => {
    retrying = false
    if (!failed) {
      hide()
      return
    }
    send()
    scheduleRetry()
  })

  ipcMain.on(IPC.offlineRetry, (e) => {
    if (!view || e.sender !== view.webContents) return
    // Asked for by the user (or the system says the connection is back): start the backoff over.
    attempt = 0
    retry()
  })

  onLanguage(send)
  win.on('resize', layout)
  win.on('maximize', layout)
  win.on('unmaximize', layout)
  win.on('enter-full-screen', layout)
  win.on('leave-full-screen', layout)
  nativeTheme.on('updated', recolour)
  win.on('closed', () => {
    clearTimeout(timer)
    nativeTheme.off('updated', recolour)
  })

  return {
    stalled() {
      if (view) return
      waiting = true
      show()
      timer = setTimeout(retry, HUNG_MS)
    },
  }
}
