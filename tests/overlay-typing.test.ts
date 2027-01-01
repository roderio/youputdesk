// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { isTyping, keepTypingInside } from '../src/preload/overlay/typing'

/** A closed shadow root like the overlay's, with a listener on the page standing in for YouTube Music's hotkeys. */
function setup(markup: string) {
  const host = document.createElement('div')
  document.body.append(host)
  const root = host.attachShadow({ mode: 'closed' })
  root.innerHTML = markup
  keepTypingInside(root)
  const seen: string[] = []
  const onPage = (e: Event) => seen.push(e.type)
  for (const t of ['keydown', 'keypress', 'keyup']) document.addEventListener(t, onPage)
  const cleanup = () => {
    for (const t of ['keydown', 'keypress', 'keyup']) document.removeEventListener(t, onPage)
    host.remove()
  }
  return { root, seen, cleanup }
}

/** A key pressed on an element, which has the focus: that's where the browser sends keys. */
const press = (el: HTMLElement, type = 'keydown') => {
  el.focus()
  el.dispatchEvent(new KeyboardEvent(type, { key: 'm', bubbles: true, composed: true }))
}

describe('keepTypingInside', () => {
  it('keeps keys typed in a text field away from the page', () => {
    const { root, seen, cleanup } = setup('<input class="text">')
    const input = root.querySelector('input')!
    for (const t of ['keydown', 'keypress', 'keyup']) press(input, t)
    expect(seen).toEqual([])
    cleanup()
  })

  it('covers text areas and editable elements too', () => {
    const { root, seen, cleanup } = setup('<textarea></textarea><div contenteditable="true" tabindex="0"></div>')
    press(root.querySelector('textarea')!)
    const editable = root.querySelector('div')!
    // jsdom doesn't compute isContentEditable.
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    press(editable)
    expect(seen).toEqual([])
    cleanup()
  })

  it('lets keys from buttons and sliders through, so the page shortcuts still work there', () => {
    const { root, seen, cleanup } = setup('<button>Play</button><input type="range">')
    press(root.querySelector('button')!)
    press(root.querySelector('input')!)
    expect(seen).toEqual(['keydown', 'keydown'])
    cleanup()
  })
})

describe('isTyping', () => {
  /** What the app's shortcuts see: a capturing listener on the window, outside the closed shadow root. */
  const heard = (focus: HTMLElement) => {
    let typing: boolean | null = null
    const onKey = (e: KeyboardEvent) => (typing = isTyping(e))
    window.addEventListener('keydown', onKey, true)
    press(focus)
    window.removeEventListener('keydown', onKey, true)
    return typing
  }

  it("sees typing in the overlay's own fields, which the page can't look into", () => {
    const { root, cleanup } = setup('<input class="text"><button>Play</button><input type="range"><select></select>')
    expect(heard(root.querySelector('input')!)).toBe(true)
    expect(heard(root.querySelector('button')!)).toBe(false)
    expect(heard(root.querySelector('select')!)).toBe(true)
    // A slider only takes the arrows: after moving the song, the shortcuts still work.
    expect(heard(root.querySelector('[type=range]')!)).toBe(false)
    cleanup()
  })

  it("sees typing in the page's fields, and not a key pressed anywhere else", () => {
    document.body.innerHTML = '<input id="search"><button id="b"></button>'
    expect(heard(document.querySelector<HTMLElement>('#search')!)).toBe(true)
    expect(heard(document.querySelector<HTMLElement>('#b')!)).toBe(false)
    document.body.innerHTML = ''
  })
})

describe("YouTube Music's hotkeys, which listen before the overlay does", () => {
  /** What a capturing listener on the page's document hears of a key pressed in the overlay. */
  const heardByPage = (focus: HTMLElement): string[] => {
    const types: string[] = []
    const onKey = (e: Event) => void types.push(e.type)
    for (const type of ['keydown', 'keypress', 'keyup']) document.addEventListener(type, onKey, true)
    focus.focus()
    for (const type of ['keydown', 'keypress', 'keyup']) {
      focus.dispatchEvent(new KeyboardEvent(type, { key: ' ', bubbles: true, composed: true, cancelable: true }))
    }
    for (const type of ['keydown', 'keypress', 'keyup']) document.removeEventListener(type, onKey, true)
    return types
  }

  it('hear nothing typed in a text field, so a space stays a space', () => {
    const { root, cleanup } = setup('<input class="text"><button>Play</button>')
    expect(heardByPage(root.querySelector('input')!)).toEqual([])
    expect(heardByPage(root.querySelector('button')!)).toEqual(['keydown', 'keypress', 'keyup'])
    cleanup()
  })
})
