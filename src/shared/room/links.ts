/** Invite links: a web page anyone can open, which hands the room to YouputDesk through a youputdesk:// link. */

export const ROOM_ID = /^[A-Za-z0-9_-]{22}$/

/** The room ID goes after #, so GitHub Pages never sees it. */
export const inviteUrl = (roomId: string): string => `https://roderio.github.io/youputdesk/join#${roomId}`

/** The app's own link scheme, registered with the OS. */
export const APP_SCHEME = 'youputdesk'

/** youputdesk://join/<id>, with the trailing slash some browsers add. Matched whole: nothing else may ride along. */
const JOIN_LINK = /^youputdesk:\/\/join\/([A-Za-z0-9_-]{22})\/?$/i

export function parseAppLink(arg: string): { roomId: string } | null {
  const m = JOIN_LINK.exec(arg)
  return m ? { roomId: m[1] } : null
}

/** The app link among command-line arguments (how Windows and Linux hand one to the app), if any. */
export function findLinkInArgv(argv: string[]): string | null {
  return argv.find((a) => a.toLowerCase().startsWith(`${APP_SCHEME}://`)) ?? null
}
