// Must be first: picks the profile folder before anything reads userData.
import './profile'
import { app, Menu } from 'electron'
import { isLinux } from '../shared/platform'
import { ctx, showMainWindow } from './context'
import { confirmDeleteAllData } from './data'
import { setupDiscord } from './discord'
import { setupIpc } from './ipc'
import { m, onLanguage, setupLanguage } from './language'
import { handleSecondInstance, setupLinks } from './links'
import { appMenuTemplate } from './menu-template'
import { setupMiniPlayer } from './mini'
import { setupNotifications } from './notifications'
import { setupPalette } from './palette'
import { setupRoom } from './room'
import { setupSandboxNotice } from './sandbox'
import { setupSecurity } from './security'
import { setupShortcuts, teardownShortcuts } from './shortcuts'
import { focusSplash, isSplashOpen, setupSplash } from './splash'
import { setupStats } from './stats'
import { store } from './store'
import { setupTray } from './tray'
import { applyIdentity, setupIdentity } from './ua'
import { checkForUpdatesNow, runLaunchUpdate, setupUpdater, updatesEnabled } from './updater'
import { createMainWindow, revealMainWindow } from './window'

if (isLinux()) {
  // On Wayland, global shortcuts go through the desktop's GlobalShortcuts portal. Where the desktop
  // doesn't offer it, registering fails and the Shortcuts panel says so.
  app.commandLine.appendSwitch('enable-features', 'GlobalShortcutsPortal')
} else {
  // Toasts need an app identity on Windows. The installer registers this one; in development
  // Windows only shows toasts for the running executable's path.
  app.setAppUserModelId(app.isPackaged ? 'com.youputdesk.app' : process.execPath)
}

function buildMenu(): void {
  // Hidden by default (autoHideMenuBar); press Alt to show it. Everyday features live in the in-page toolbar.
  const menu = Menu.buildFromTemplate(
    appMenuTemplate(m().menu, {
      identity: store.get('auth.identity'),
      setIdentity: (id) => {
        store.set('auth.identity', id)
        applyIdentity(id)
      },
      deleteData: confirmDeleteAllData,
      checkUpdates: checkForUpdatesNow,
      quit: () => {
        ctx.quitting = true
        app.quit()
      },
    }),
  )
  Menu.setApplicationMenu(menu)
}

setupSecurity()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // While the updater window is up, the app isn't ready to show yet.
  app.on('second-instance', (_e, argv) => {
    if (handleSecondInstance(argv)) return
    if (isSplashOpen()) focusSplash()
    else showMainWindow()
  })

  app.whenReady().then(() => {
    setupIdentity()
    setupLanguage()
    buildMenu()
    onLanguage(buildMenu)
    setupIpc()
    setupSplash()
    setupUpdater()
    // With updates on, check behind the updater window while YouTube Music loads hidden.
    const launchUpdate = updatesEnabled()
    ctx.main = createMainWindow({ deferShow: launchUpdate })
    // Without the main window there's nothing to play or show. Quit, or a hidden mini player would keep a
    // windowless app alive that relaunching can't bring back (it holds the single-instance lock).
    ctx.main.on('closed', () => {
      ctx.main = null
      ctx.quitting = true
      app.quit()
    })
    if (launchUpdate) runLaunchUpdate(revealMainWindow)
    setupSandboxNotice(ctx.main)
    setupTray()
    setupMiniPlayer()
    setupShortcuts()
    setupNotifications()
    setupPalette()
    setupDiscord()
    setupStats()
    setupRoom()
    setupLinks()
  })

  app.on('before-quit', () => (ctx.quitting = true))
  app.on('will-quit', teardownShortcuts)
  app.on('window-all-closed', () => app.quit())
}
