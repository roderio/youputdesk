/** Invite links: a web page anyone can open, which hands the room to YouputDesk through a youputdesk:// link. */

export const ROOM_ID = /^[A-Za-z0-9_-]{22}$/

/** An invite key: what the relay makes (a UUID today), checked loosely so the relay can change it. */
const KEY = '[A-Za-z0-9_-]{16,64}'

/** The room ID (and invite key, for links shared by hand) go after #, so GitHub Pages never sees them. */
export const inviteUrl = (roomId: string, key?: string): string =>
  `https://roderio.github.io/youputdesk/join#${roomId}${key ? `.${key}` : ''}`

/** The app's own link scheme, registered with the OS. */
export const APP_SCHEME = 'youputdesk'

/**
 * youputdesk://join/<id>[/<key>], with the trailing slash some browsers add. Matched whole: nothing else may ride along.
 */
const JOIN_LINK = new RegExp(`^youputdesk://join/([A-Za-z0-9_-]{22})(?:/(${KEY}))?/?$`, 'i')

export function parseAppLink(arg: string): { roomId: string; key?: string } | null {
  const m = JOIN_LINK.exec(arg)
  if (!m) return null
  return m[2] ? { roomId: m[1], key: m[2] } : { roomId: m[1] }
}

/** The app link among command-line arguments (how Windows and Linux hand one to the app), if any. */
export function findLinkInArgv(argv: string[]): string | null {
  return argv.find((a) => a.toLowerCase().startsWith(`${APP_SCHEME}://`)) ?? null
}

/**
 * The program Windows should start for a youputdesk:// link. The portable build runs from a temporary copy that is gone
 * once it closes, so it registers the portable exe itself (electron-builder's launcher sets PORTABLE_EXECUTABLE_FILE).
 */
export function linkHandlerPath(execPath: string, portableFile: string | undefined): string {
  return portableFile || execPath
}

/**
 * The relay to use, or null for none: rooms stay unavailable until a real relay is configured, so a build made before
 * the relay is deployed never sends anything anywhere. Development builds may point at a local relay.
 */
export function relayAddress(configured: string, devOverride: string | undefined, packaged: boolean): string | null {
  if (!packaged && devOverride && /^wss?:\/\/[^/?#\s]+$/.test(devOverride)) return devOverride
  return /^wss:\/\/[^/?#\s]+$/.test(configured) ? configured : null
}
