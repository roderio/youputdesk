/** Invite links: a web page anyone can open, which hands the room to YouputDesk through a youputdesk:// link. */

export const ROOM_ID = /^[A-Za-z0-9_-]{22}$/

/** The room ID goes after #, so GitHub Pages never sees it. */
export const inviteUrl = (roomId: string): string => `https://roderio.github.io/youputdesk/join#${roomId}`
