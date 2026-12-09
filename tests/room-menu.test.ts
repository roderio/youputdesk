// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchMenus, type MenuHooks, type MenuTarget } from '../src/preload/room-menu'

/** YouTube Music's popup: a dropdown holding the menu renderer and its listbox, with its own items. */
const MENU = `
  <div id="contentWrapper">
    <ytmusic-menu-popup-renderer>
      <tp-yt-paper-listbox>
        <ytmusic-menu-service-item-renderer>Play next</ytmusic-menu-service-item-renderer>
        <ytmusic-menu-service-item-renderer>Add to queue</ytmusic-menu-service-item-renderer>
      </tp-yt-paper-listbox>
    </ytmusic-menu-popup-renderer>
  </div>`

/** The menu code waits a tick after a change (YouTube Music fills its menu in a microtask), then asks about progress. */
const settle = async () => {
  for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0))
}

let cleanup: (() => void) | null = null
afterEach(() => {
  cleanup?.()
  cleanup = null
  document.body.innerHTML = ''
})

function setup(opts: { target?: MenuTarget | null; inRoom?: boolean; progress?: boolean } = {}) {
  const container = document.createElement('ytmusic-popup-container')
  document.body.append(container)
  const add = vi.fn()
  const closeMenu = vi.fn()
  const hooks: MenuHooks = {
    readTarget: () => (opts.target === undefined ? { videoId: 'abcdefghijk' } : opts.target),
    inRoom: () => opts.inRoom ?? true,
    hasProgress: async () => opts.progress ?? false,
    add,
    closeMenu,
  }
  const stop = watchMenus(container, hooks)
  cleanup = () => {
    stop()
    container.remove()
  }
  const open = async () => {
    let dropdown = container.querySelector<HTMLElement>('tp-yt-iron-dropdown')
    if (dropdown) {
      dropdown.removeAttribute('aria-hidden')
      dropdown.style.display = ''
    } else {
      dropdown = document.createElement('tp-yt-iron-dropdown')
      dropdown.innerHTML = MENU
      container.append(dropdown)
    }
    await settle()
    return dropdown
  }
  const labels = () => [...container.querySelectorAll('tp-yt-paper-listbox > *')].map((e) => e.textContent!.trim())
  const item = (label: string) => [...container.querySelectorAll<HTMLElement>('tp-yt-paper-listbox > *')].find((e) => e.textContent!.trim() === label)!
  return { container, add, closeMenu, open, labels, item, stop, opts }
}

describe('the room item in YouTube Music menus', () => {
  it('adds Add to room queue to a song menu in a room', async () => {
    const t = setup({ target: { videoId: 'abcdefghijk' } })
    await t.open()
    expect(t.labels()).toEqual(['Add to room queue', 'Play next', 'Add to queue'])
    expect(document.querySelectorAll('style[data-youputdesk-room-menu]')).toHaveLength(1)
    t.item('Add to room queue').click()
    expect(t.add).toHaveBeenCalledWith({ videoId: 'abcdefghijk' }, { again: false })
    expect(t.closeMenu).toHaveBeenCalledTimes(1)
    expect(t.labels()).toEqual(['Play next', 'Add to queue'])
  })

  it('re-reads the target when the open menu is moved to another row', async () => {
    const t = setup({ target: { videoId: 'aaaaaaaaaaa' } })
    const dropdown = await t.open()
    t.opts.target = { videoId: 'bbbbbbbbbbb' }
    dropdown.style.top = '300px'
    await settle()
    t.item('Add to room queue').click()
    expect(t.add).toHaveBeenCalledWith({ videoId: 'bbbbbbbbbbb' }, { again: false })
  })

  it('adds what the menu is for at click time', async () => {
    const t = setup({ target: { videoId: 'aaaaaaaaaaa' } })
    await t.open()
    t.opts.target = { videoId: 'ccccccccccc' }
    t.item('Add to room queue').click()
    expect(t.add).toHaveBeenCalledWith({ videoId: 'ccccccccccc' }, { again: false })
  })

  it('offers next 50 and first 50 again for a playlist with progress', async () => {
    const t = setup({ target: { playlistId: 'PLabc' }, progress: true })
    await t.open()
    expect(t.labels()).toEqual(['Add the next 50', 'Add the first 50 again', 'Play next', 'Add to queue'])
    t.item('Add the first 50 again').click()
    expect(t.add).toHaveBeenCalledWith({ playlistId: 'PLabc' }, { again: true })
  })

  it('offers one item for a playlist with no progress yet', async () => {
    const t = setup({ target: { playlistId: 'PLabc' }, progress: false })
    await t.open()
    expect(t.labels()).toEqual(['Add to room queue', 'Play next', 'Add to queue'])
    t.item('Add to room queue').click()
    expect(t.add).toHaveBeenCalledWith({ playlistId: 'PLabc' }, { again: false })
  })

  it('ignores a menu without a queue target', async () => {
    const t = setup({ target: null })
    await t.open()
    expect(t.labels()).toEqual(['Play next', 'Add to queue'])
  })

  it('adds nothing outside a room', async () => {
    const t = setup({ inRoom: false })
    await t.open()
    expect(t.labels()).toEqual(['Play next', 'Add to queue'])
  })

  it('removes its items when the menu closes', async () => {
    const t = setup()
    const dropdown = await t.open()
    expect(t.labels()[0]).toBe('Add to room queue')
    // How YouTube Music's dropdown closes: hidden, kept for the next menu.
    dropdown.setAttribute('aria-hidden', 'true')
    dropdown.style.display = 'none'
    await settle()
    expect(t.labels()).toEqual(['Play next', 'Add to queue'])
    // The same dropdown opening again gets the item again.
    await t.open()
    expect(t.labels()).toEqual(['Add to room queue', 'Play next', 'Add to queue'])
    t.stop()
    expect(t.labels()).toEqual(['Play next', 'Add to queue'])
  })
})
