/**
 * Asks YouTube Music's data API (innertube) for a playlist's or a song's details, from the page's main world, the way
 * YouTube Music's own requests go: its API key, client context and sign-in header, so private playlists and Liked songs
 * work. Only fetches; ../shared/room/ytm.ts reads the answers. Resolves null when anything goes wrong.
 */
import { contextBridge } from 'electron'

/** Long enough for a slow connection, short enough that a stuck lookup doesn't leave the add hanging. */
const TIMEOUT_MS = 15_000

/** Runs in the main world, so it's serialised: everything it uses is inside it. */
async function innertubeInPage(endpoint: string, body: Record<string, unknown>, timeoutMs: number): Promise<unknown> {
  try {
    const cfg = (window as unknown as { ytcfg?: { get?: (k: string) => unknown } }).ytcfg
    const get = (k: string) => cfg?.get?.(k)
    const key = get('INNERTUBE_API_KEY')
    const context = get('INNERTUBE_CONTEXT')
    if (typeof key !== 'string' || typeof context !== 'object' || context === null) return null

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Origin': location.origin,
      'X-Goog-AuthUser': String(get('SESSION_INDEX') ?? 0),
    }
    const pageId = get('DELEGATED_SESSION_ID')
    if (typeof pageId === 'string' && pageId) headers['X-Goog-PageId'] = pageId // a brand account's playlists
    // Signed in: the same SAPISIDHASH YouTube Music sends, sha1 of "<time> <SAPISID> <origin>".
    const cookie = (name: string) => document.cookie.split('; ').find((c) => c.startsWith(name + '='))?.slice(name.length + 1)
    const sapisid = cookie('SAPISID') ?? cookie('__Secure-3PAPISID')
    if (sapisid) {
      const ts = Math.floor(Date.now() / 1000)
      const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${ts} ${sapisid} ${location.origin}`))
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
      headers.Authorization = `SAPISIDHASH ${ts}_${hex}`
    }

    const res = await fetch(`/youtubei/v1/${endpoint}?key=${encodeURIComponent(key)}&prettyPrint=false`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({ context, ...body }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    return res.ok ? await res.json() : null
  } catch {
    return null
  }
}

function innertube(endpoint: string, body: Record<string, unknown>): Promise<unknown> {
  try {
    const p = contextBridge.executeInMainWorld({ func: innertubeInPage, args: [endpoint, body, TIMEOUT_MS] }) as Promise<unknown>
    return Promise.resolve(p).catch(() => null)
  } catch {
    return Promise.resolve(null)
  }
}

/**
 * One page of a playlist's songs (albums too, by their OLAK5uy_ playlist ID): the first page, or the one after
 * `continuation`. One page at a time so the caller can stop once it has the next 50.
 */
export function fetchPlaylistPage(playlistId: string, continuation: string | null): Promise<unknown> {
  const browseId = playlistId.startsWith('VL') ? playlistId : `VL${playlistId}`
  return innertube('browse', continuation ? { continuation } : { browseId })
}

/** A song's details, from the same `player` request YouTube Music makes for it. */
export function fetchSong(videoId: string): Promise<unknown> {
  return innertube('player', { videoId })
}

/** YouTube Music's own "Songs" filter for a search. */
const SONGS_ONLY = 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D'

/** A search: everything YouTube Music finds, or songs alone (more of them, and with their lengths). */
export function fetchSearch(query: string, songsOnly: boolean): Promise<unknown> {
  return innertube('search', songsOnly ? { query, params: SONGS_ONLY } : { query })
}

/** The signed-in person's playlists. */
export const fetchOwnPlaylists = (): Promise<unknown> => innertube('browse', { browseId: 'FEmusic_liked_playlists' })

/** A song as an entry for the end of the queue; `params` comes from the queue itself (page.ts, queueParams). */
export function fetchQueueEntry(videoId: string, params: string): Promise<unknown> {
  return innertube('music/get_queue', { queueContextParams: params, queueInsertPosition: 'INSERT_AT_END', videoIds: [videoId] })
}
