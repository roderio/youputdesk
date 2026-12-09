/**
 * Listening Rooms: what a click on YouTube Music's page would start, read from its elements' data. The function runs
 * in the page's main world (page.ts passes it to executeInMainWorld), so it's serialised: self-contained, no imports.
 */

/** Rows, cards and queue items: a click on one (not on a control inside it) starts its song, if it has one. */
export const CLICK_ROWS = 'ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer, ytmusic-player-queue-item'
/** Things a click inside a row can land on that aren't the row: they do their own thing (⋮, like, a menu item). */
export const CLICK_CONTROLS = 'button, [role="button"], a, yt-icon-button, tp-yt-paper-icon-button, tp-yt-paper-item, tp-yt-paper-checkbox, yt-button-shape'
/** Past these, a click's data is about the whole page, not what was clicked. */
export const CLICK_BOUNDARY =
  'ytmusic-shelf-renderer, ytmusic-carousel-shelf-renderer, ytmusic-section-list-renderer, ytmusic-player-bar, ytmusic-player-queue, ytmusic-nav-bar'
/**
 * YouTube Music's popup menus, and the room's own item in them. Their clicks always go ahead, so the menu does its
 * thing and closes: a song one starts (Start radio, Shuffle play) is caught once it plays, like any other missed click.
 */
export const CLICK_MENUS = 'tp-yt-iron-dropdown, ytmusic-menu-popup-renderer'
export const CLICK_MARK = 'data-youputdesk-click'

/** Main world: reads the endpoint the clicked element's data carries. Self-contained (serialised). */
export function clickTargetInPage(
  mark: string, rows: string, controls: string, boundary: string, menus: string,
): { videoId?: string; playlistId?: string } | null {
  const VIDEO = /^[\w-]{11}$/
  const LIST = /^[\w-]{1,128}$/
  type Obj = Record<string, any> | null | undefined
  const unwrap = (e: Obj): Obj => (e && typeof e === 'object' && e.innertubeCommand ? e.innertubeCommand : e)
  const dataOf = (el: Element): Obj => (el as unknown as { data?: Obj }).data
  /**
   * `list`: a watch endpoint with a playlist plays that list ('auto': unless it's a radio, which starts from a song).
   * A playlist play endpoint is always a list.
   */
  const target = (raw: Obj, list: boolean | 'auto'): { videoId?: string; playlistId?: string } | null => {
    const e = unwrap(raw)
    if (!e || typeof e !== 'object') return null
    const pl = e.watchPlaylistEndpoint?.playlistId
    if (typeof pl === 'string' && LIST.test(pl)) return { playlistId: pl }
    const w = e.watchEndpoint
    if (!w || typeof w !== 'object') return null
    const wl = typeof w.playlistId === 'string' && LIST.test(w.playlistId) ? (w.playlistId as string) : null
    const v = typeof w.videoId === 'string' && VIDEO.test(w.videoId) ? (w.videoId as string) : null
    if (wl && (list === true || (list === 'auto' && !wl.startsWith('RD')))) return { playlistId: wl }
    if (v) return { videoId: v }
    return wl ? { playlistId: wl } : null
  }
  const start = document.querySelector(`[${mark}]`)
  // Before any data: a menu item's endpoint is the menu's to carry out.
  if (!start || start.closest(menus)) return null
  let control = false
  for (let el: Element | null = start; el && el !== document.body; el = el.parentElement) {
    if (el.tagName === 'A' && el.getAttribute('href')) {
      // A link to a song plays it; a link anywhere else (an artist, an album page) just goes there.
      let url: URL
      try {
        url = new URL(el.getAttribute('href') ?? '', location.href)
      } catch {
        return null
      }
      if (url.pathname !== '/watch') return null
      const v = url.searchParams.get('v')
      const pl = url.searchParams.get('list')
      if (v && VIDEO.test(v)) return { videoId: v }
      return pl && LIST.test(pl) ? { playlistId: pl } : null
    }
    if (el.matches('ytmusic-play-button-renderer')) {
      // On a card or row that opens an album or playlist page, the play button plays the list.
      const row = el.closest(rows)
      return target(dataOf(el)?.playNavigationEndpoint, !!unwrap(row ? dataOf(row)?.navigationEndpoint : null)?.browseEndpoint)
    }
    if (el.matches(rows)) return control ? null : target(dataOf(el)?.navigationEndpoint, false)
    if (el.matches(controls)) control = true
    const d = dataOf(el)
    if (d && typeof d === 'object') {
      const t = target(d.playNavigationEndpoint, 'auto') ?? target(d.navigationEndpoint, 'auto') ?? target(d.command, 'auto')
      if (t) return t
      // The control's own renderer doesn't start a song (⋮, like, subscribe): the click is that control's.
      if (control && el.tagName.endsWith('-RENDERER')) return null
    }
    if (el.matches(boundary)) return null
  }
  return null
}
