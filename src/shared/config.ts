export const YTM_URL = 'https://music.youtube.com/'

/** Persistent session partition shared by the main and auth windows so cookies carry over. */
export const PARTITION = 'persist:ytm'

/** Discord application used for Rich Presence. */
export const DISCORD_CLIENT_ID = '1555010141626044466'

/**
 * The Listening Rooms relay (relay/ in this repo). TODO(maintainer): after `npx wrangler deploy`, put the address it
 * prints here, with wss:// in place of https://. Until then rooms say they aren't available in this build.
 * Development builds can point elsewhere with YOUPUTDESK_ROOM_RELAY.
 */
export const ROOM_RELAY_URL = ''
