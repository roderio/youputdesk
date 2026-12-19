// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { barControl, LOCKED_CONTROLS, onPlayerBar, onProgressBar, SKIP_CONTROL } from '../src/preload/room-bar'

/** What a click on `el` passes through, innermost first, like composedPath(). */
function pathOf(el: Element): EventTarget[] {
  const path: EventTarget[] = []
  for (let n: Element | null = el; n; n = n.parentElement) path.push(n)
  path.push(document, window)
  return path
}

const $ = (selector: string): Element => {
  const el = document.querySelector(selector)
  if (!el) throw new Error(`no ${selector}`)
  return el
}

/** YouTube Music's new player bar, as it is on the page: each control in a wrapper with its client-ve-type. */
function newBar(): void {
  const control = (ve: number, label: string, toggle = false) =>
    `<div client-ve-type="${ve}" class="ytmusicPlayerControlsControlButton">
      <button title="${label}" aria-label="${label}"${toggle ? ' aria-pressed="false"' : ''}>
        <div class="ytSpecButtonShapeNextIcon"><span><svg><path d=""></path></svg></span></div>
      </button>
    </div>`
  document.body.innerHTML = `
    <ytmusic-miniplayer client-ve-type="50763">
      <div class="ytMusicMiniPlayerProgressBarWrapper"><input type="range" class="ytMusicMiniPlayerProgressBar"></div>
      <a class="title">Song title</a>
      <ytmusic-wiz-player-controls>
        <div class="ytmusicPlayerControlsMainControls">
          ${control(45468, 'Karıştır', true)}
          ${control(144246, '10 saniye geri sar')}
          ${control(36840, 'Önceki')}
          ${control(54213, 'Duraklat')}
          ${control(144245, '30 saniye ileri sar')}
          ${control(36841, 'Sonraki')}
          ${control(51548, 'Tekrarlama kapalı', true)}
        </div>
      </ytmusic-wiz-player-controls>
    </ytmusic-miniplayer>`
}

function classicBar(): void {
  document.body.innerHTML = `
    <ytmusic-player-bar>
      <tp-yt-paper-slider id="progress-bar"></tp-yt-paper-slider>
      <yt-icon-button class="previous-button"><button><span class="icon"></span></button></yt-icon-button>
      <tp-yt-paper-icon-button id="play-pause-button"><span class="icon"></span></tp-yt-paper-icon-button>
      <yt-icon-button class="next-button"><button><span class="icon"></span></button></yt-icon-button>
      <yt-icon-button class="rewind-button"><button></button></yt-icon-button>
      <yt-icon-button class="fast-forward-button"><button></button></yt-icon-button>
      <yt-icon-button class="shuffle"><button></button></yt-icon-button>
    </ytmusic-player-bar>
    <ytmusic-responsive-list-item-renderer><button class="row-play"></button></ytmusic-responsive-list-item-renderer>`
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('barControl on the new player bar', () => {
  it('knows Next from a click on its icon, whatever language the label is in', () => {
    newBar()
    expect(barControl(pathOf($('[client-ve-type="36841"] svg')))).toEqual({ cmd: 'next', arg: 0 })
  })

  it('knows Previous, Play/Pause, Rewind and Fast forward', () => {
    newBar()
    expect(barControl(pathOf($('[client-ve-type="36840"] button')))).toEqual({ cmd: 'previous', arg: 0 })
    expect(barControl(pathOf($('[client-ve-type="54213"] button')))).toEqual({ cmd: 'playPause', arg: 0 })
    expect(barControl(pathOf($('[client-ve-type="144246"] button')))).toEqual({ cmd: 'seekBy', arg: -10 })
    expect(barControl(pathOf($('[client-ve-type="144245"] button')))).toEqual({ cmd: 'seekBy', arg: 30 })
  })

  it('leaves shuffle and repeat to the toggles', () => {
    newBar()
    expect(barControl(pathOf($('[client-ve-type="45468"] button')))).toBeNull()
    expect(barControl(pathOf($('[client-ve-type="51548"] button')))).toBeNull()
  })

  it('finds its progress bar, and treats the whole bar as the player bar', () => {
    newBar()
    expect(onProgressBar(pathOf($('input.ytMusicMiniPlayerProgressBar')))).toBe($('input.ytMusicMiniPlayerProgressBar'))
    expect(onPlayerBar(pathOf($('a.title')))).toBe(true)
  })

  it('finds the buttons that get the locked look and the reason on hover', () => {
    newBar()
    const locked = LOCKED_CONTROLS.map((c) => document.querySelector(c.selector)?.getAttribute('aria-label'))
    expect(locked).toEqual(['Önceki', '10 saniye geri sar', '30 saniye ileri sar', null, 'Karıştır', 'Tekrarlama kapalı'])
    expect(document.querySelector(SKIP_CONTROL.selector)?.getAttribute('aria-label')).toBe('Sonraki')
  })
})

describe('barControl on the classic player bar', () => {
  it('knows its buttons as before', () => {
    classicBar()
    expect(barControl(pathOf($('.next-button .icon')))).toEqual({ cmd: 'next', arg: 0 })
    expect(barControl(pathOf($('.previous-button button')))).toEqual({ cmd: 'previous', arg: 0 })
    expect(barControl(pathOf($('#play-pause-button .icon')))).toEqual({ cmd: 'playPause', arg: 0 })
    expect(barControl(pathOf($('.rewind-button button')))).toEqual({ cmd: 'seekBy', arg: -10 })
    expect(barControl(pathOf($('.fast-forward-button button')))).toEqual({ cmd: 'seekBy', arg: 30 })
    expect(onProgressBar(pathOf($('#progress-bar')))).toBe($('#progress-bar'))
  })

  it("ignores buttons that aren't on the player bar", () => {
    classicBar()
    expect(barControl(pathOf($('.row-play')))).toBeNull()
    expect(onPlayerBar(pathOf($('.row-play')))).toBe(false)
    expect(onProgressBar(pathOf($('.row-play')))).toBeNull()
  })
})
