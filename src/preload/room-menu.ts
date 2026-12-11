/**
 * Listening Rooms: an item at the top of YouTube Music's right-click and ⋮ menus that adds the song, album or playlist
 * to the room. This only touches the page's DOM, and only our own items; what a menu would add is read through
 * `hooks.readTarget` (from the page's main world in the app, where the menu's data lives).
 */
import type { Messages } from '../shared/i18n'
import { en } from '../shared/i18n/en'
import { SEL } from '../shared/selectors'

export interface MenuTarget {
  videoId?: string
  playlistId?: string
}

export interface MenuHooks {
  /** What the menu's own "Add to queue" would add, or null when there's nothing the room can take. */
  readTarget(popup: Element): MenuTarget | null
  inRoom(): boolean
  /** The playlist is partly in the room already, so the item offers the next 50. */
  hasProgress(playlistId: string): Promise<boolean>
  /** `title`: the name on the row the menu was opened from, for albums the data API gives no name. */
  add(target: MenuTarget, opts: { again: boolean; title?: string }): void
  closeMenu(popup: Element): void
  /** The text for our items; English when not given. */
  messages?(): Messages['room']
}

const MARK = 'data-youputdesk-room-item'
const STYLE_MARK = 'data-youputdesk-room-menu'
/** A row clicked longer ago than this didn't open the menu showing now. */
const OPENER_MS = 1_500

const ICONS = {
  people: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
  again: 'M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
}

/** Our items live in YouTube Music's page, outside the overlay, so they get a page-level copy of its menu item look. */
const CSS = `
[${MARK}] {
  display: flex; align-items: center; gap: 16px; box-sizing: border-box; min-height: 48px; padding: 0 24px 0 16px;
  color: var(--ytmusic-text-primary, #fff); font-family: Roboto, "Noto Naskh Arabic UI", Arial, sans-serif;
  font-size: 14px; line-height: 20px; font-weight: 400; white-space: nowrap; cursor: pointer; outline: none; user-select: none;
}
[${MARK}]:hover, [${MARK}]:focus-visible { background: var(--ytmusic-menu-item-hover-background-color, rgba(255, 255, 255, 0.1)); }
[${MARK}] svg { width: 24px; height: 24px; flex: none; fill: currentColor; }
`

const ours = (n: Node): boolean => n instanceof Element && n.hasAttribute(MARK)

/** YouTube Music keeps its dropdown after a menu closes, hidden. */
function isOpen(popup: Element): boolean {
  if (!popup.isConnected) return false
  const dropdown = popup.closest<HTMLElement>(SEL.menuDropdown)
  return !dropdown || (dropdown.getAttribute('aria-hidden') !== 'true' && dropdown.style.display !== 'none')
}

function icon(path: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const p = document.createElementNS(ns, 'path')
  p.setAttribute('d', path)
  svg.append(p)
  return svg
}

/** Watch `container` (YouTube Music's popup container) for menus, and add the room's items to them. Returns a stop. */
export function watchMenus(container: Element, hooks: MenuHooks): () => void {
  let shown: { popup: Element; key: string } | null = null
  /** Bumped whenever our items go, so an add still waiting on hasProgress doesn't land in a closed menu. */
  let gen = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let opener: { el: Element; at: number } | null = null

  const style = document.createElement('style')
  style.setAttribute(STYLE_MARK, '')
  style.textContent = CSS
  document.head.append(style)

  const removeItems = () => {
    gen++
    shown = null
    container.querySelectorAll(`[${MARK}]`).forEach((el) => el.remove())
  }

  const openerTitle = (): string | undefined => {
    if (!opener || Date.now() - opener.at > OPENER_MS) return undefined
    const text = opener.el.closest(SEL.menuOpenerRow)?.querySelector(SEL.menuOpenerTitle)?.textContent?.trim()
    return text ? text.slice(0, 200) : undefined
  }

  const item = (label: string, path: string, run: () => void): HTMLElement => {
    const el = document.createElement('div')
    el.setAttribute(MARK, '')
    el.setAttribute('role', 'menuitem')
    el.tabIndex = 0
    const text = document.createElement('span')
    text.textContent = label
    el.append(icon(path), text)
    // Keep YouTube Music's listbox from taking our item for one of its own.
    const swallow = (e: Event) => e.stopPropagation()
    for (const t of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'tap']) el.addEventListener(t, swallow)
    el.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
      run()
    })
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      e.stopPropagation()
      run()
    })
    return el
  }

  const refresh = async () => {
    const popup = [...container.querySelectorAll(SEL.menuPopup)].find(isOpen)
    const list = popup?.querySelector(SEL.menuList)
    if (!popup || !list || !hooks.inRoom()) {
      if (shown) removeItems()
      return
    }
    // Read every time: a menu reused for another row changes only its position, and the key check stops needless redraws.
    const target = hooks.readTarget(popup)
    const key = target ? `${target.videoId ?? ''}|${target.playlistId ?? ''}` : ''
    if (shown?.popup === popup && shown.key === key) return
    removeItems()
    shown = { popup, key }
    if (!target) return
    const title = target.playlistId ? openerTitle() : undefined
    const g = gen
    const progress = target.playlistId ? await hooks.hasProgress(target.playlistId).catch(() => false) : false
    if (g !== gen || !isOpen(popup)) return
    const run = (again: boolean) => () => {
      // The menu's target as it is now, not as it was when the item was drawn.
      const now = hooks.readTarget(popup)
      removeItems()
      hooks.closeMenu(popup)
      if (!now) return
      hooks.add(now, { again, ...(title ? { title } : {}) })
    }
    const text = (hooks.messages?.() ?? en.room).menu
    const items = progress
      ? [item(text.next50, ICONS.people, run(false)), item(text.first50Again, ICONS.again, run(true))]
      : [item(text.add, ICONS.people, run(false))]
    list.prepend(...items)
  }

  // After the mutation's task: YouTube Music fills the menu's items in a microtask of its own.
  const schedule = () => {
    if (timer !== undefined) return
    timer = setTimeout(() => {
      timer = undefined
      void refresh()
    }, 0)
  }

  const observer = new MutationObserver((records) => {
    // Our own items coming and going isn't a new menu.
    const menuChanged = records.some((r) => r.type === 'childList' && ![...r.addedNodes, ...r.removedNodes].every(ours))
    if (menuChanged || records.some((r) => r.type === 'attributes')) schedule()
  })
  observer.observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-hidden', 'style'] })

  const noteOpener = (e: Event) => {
    const el = e.composedPath()[0]
    if (el instanceof Element && !ours(el)) opener = { el, at: Date.now() }
  }
  document.addEventListener('contextmenu', noteOpener, true)
  document.addEventListener('click', noteOpener, true)

  return () => {
    observer.disconnect()
    clearTimeout(timer)
    timer = undefined
    document.removeEventListener('contextmenu', noteOpener, true)
    document.removeEventListener('click', noteOpener, true)
    removeItems()
    style.remove()
  }
}
