// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ contextBridge: { executeInMainWorld: vi.fn() } }))
const { readToggles } = await import('../src/preload/page')

/** The new player bar: shuffle and repeat are its only controls with aria-pressed. */
function newBar(shuffle: boolean, repeatLabel: string, repeatPressed: boolean) {
  document.body.innerHTML = `
    <ytmusic-wiz-player-controls>
      <button aria-label="Shuffle" aria-pressed="${shuffle}"></button>
      <button aria-label="Previous"></button>
      <button aria-label="${repeatLabel}" aria-pressed="${repeatPressed}"></button>
    </ytmusic-wiz-player-controls>`
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('readToggles on the new player bar', () => {
  it('reads repeat one from its label', () => {
    newBar(false, 'Repeat one', true)
    expect(readToggles()).toEqual({ shuffle: false, repeat: 'one' })
  })

  it('reads repeat all, and shuffle on', () => {
    newBar(true, 'Repeat all', true)
    expect(readToggles()).toEqual({ shuffle: true, repeat: 'all' })
  })

  it('reads repeat off when the button is not pressed', () => {
    newBar(false, 'Repeat off', false)
    expect(readToggles().repeat).toBe('none')
  })

  it("doesn't take a word that merely contains \"one\" for repeat one", () => {
    newBar(false, 'Repeat everyone', true)
    expect(readToggles().repeat).toBe('all')
  })
})

describe('readToggles on the classic player bar', () => {
  it('reads repeat from its repeat-mode attribute, and has no shuffle state', () => {
    document.body.innerHTML = `<ytmusic-player-bar repeat-mode="ONE"><yt-icon-button class="shuffle"></yt-icon-button></ytmusic-player-bar>`
    expect(readToggles()).toEqual({ shuffle: null, repeat: 'one' })
  })
})
