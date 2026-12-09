/**
 * youputdesk:// links. The join page on the website hands an invite to the app through one; Windows and Linux pass it
 * on the command line, to a fresh launch or (through the single-instance lock) to the copy already running.
 */
import { app } from 'electron'
import { APP_SCHEME, findLinkInArgv, linkHandlerPath, parseAppLink } from '../shared/room/links'
import { showMainWindow } from './context'
import { openInvite } from './room'
import { isSplashOpen } from './splash'

function linkedRoom(argv: string[]): { roomId: string; key?: string } | null {
  const link = findLinkInArgv(argv)
  return link ? parseAppLink(link) : null
}

/** A link opened while the app was already running. True when the arguments carried one. */
export function handleSecondInstance(argv: string[]): boolean {
  const linked = linkedRoom(argv)
  if (!linked) return false
  openInvite(linked.roomId, linked.key)
  // While the updater window is up, the invite waits for the page; the window shows when the update check is done.
  if (!isSplashOpen()) showMainWindow()
  return true
}

/** Register the scheme and take the link this launch came with. Call once the main window exists. */
export function setupLinks(): void {
  // Development runs are electron.exe plus a path; registering that would point the OS at a dev build.
  if (app.isPackaged) {
    app.setAsDefaultProtocolClient(APP_SCHEME, linkHandlerPath(process.execPath, process.env.PORTABLE_EXECUTABLE_FILE))
  }
  // The window shows itself as this launch finishes loading; the page picks the invite up then.
  const linked = linkedRoom(process.argv)
  if (linked) openInvite(linked.roomId, linked.key)
}
