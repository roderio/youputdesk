// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { CLICK_BOUNDARY, CLICK_CONTROLS, CLICK_MARK, CLICK_MENUS, CLICK_ROWS, clickTargetInPage } from '../src/preload/room-click'

const VID = 'dQw4w9WgXcQ'
const radio = { watchEndpoint: { videoId: VID, playlistId: `RDAMVM${VID}` } }

/** Clicks `el` as the app does: marks it, then asks what it would start. */
function clickOn(el: Element) {
  el.setAttribute(CLICK_MARK, '')
  try {
    return clickTargetInPage(CLICK_MARK, CLICK_ROWS, CLICK_CONTROLS, CLICK_BOUNDARY, CLICK_MENUS)
  } finally {
    el.removeAttribute(CLICK_MARK)
  }
}
const withData = <T extends Element>(el: T, data: unknown): T => Object.assign(el, { data })

afterEach(() => {
  document.body.innerHTML = ''
})

describe('clickTargetInPage', () => {
  it("lets YouTube Music's own menu items through, even ones that start a song", () => {
    document.body.innerHTML = `
      <tp-yt-iron-dropdown><ytmusic-menu-popup-renderer><tp-yt-paper-listbox>
        <ytmusic-menu-navigation-item-renderer><a href="watch?v=${VID}&list=RDAMVM${VID}"><tp-yt-paper-item>Start radio</tp-yt-paper-item></a></ytmusic-menu-navigation-item-renderer>
        <ytmusic-menu-navigation-item-renderer id="shuffle"><tp-yt-paper-item>Shuffle play</tp-yt-paper-item></ytmusic-menu-navigation-item-renderer>
        <div data-youputdesk-room-item>Add to room queue</div>
      </tp-yt-paper-listbox></ytmusic-menu-popup-renderer></tp-yt-iron-dropdown>`
    const items = document.querySelectorAll('ytmusic-menu-navigation-item-renderer')
    withData(items[0], { navigationEndpoint: radio })
    withData(items[1], { navigationEndpoint: { watchPlaylistEndpoint: { playlistId: 'PLabc' } } })
    expect(clickOn(items[0].querySelector('tp-yt-paper-item')!)).toBeNull()
    expect(clickOn(items[0].querySelector('a')!)).toBeNull()
    expect(clickOn(items[1].querySelector('tp-yt-paper-item')!)).toBeNull()
    // The room's own item in the same popup keeps working.
    expect(clickOn(document.querySelector('[data-youputdesk-room-item]')!)).toBeNull()
  })

  it('stops the same endpoint on a song row outside a menu', () => {
    document.body.innerHTML = `<ytmusic-shelf-renderer><ytmusic-responsive-list-item-renderer>
      <div class="cell"><span id="t">Song</span></div>
    </ytmusic-responsive-list-item-renderer></ytmusic-shelf-renderer>`
    withData(document.querySelector('ytmusic-responsive-list-item-renderer')!, { navigationEndpoint: radio })
    expect(clickOn(document.getElementById('t')!)).toEqual({ videoId: VID })
  })
})
