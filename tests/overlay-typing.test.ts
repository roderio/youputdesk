// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { keepTypingInside } from '../src/preload/overlay/typing'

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

const press = (el: Element, type = 'keydown') =>
  el.dispatchEvent(new KeyboardEvent(type, { key: 'm', bubbles: true, composed: true }))

describe('keepTypingInside', () => {
  it('keeps keys typed in a text field away from the page', () => {
    const { root, seen, cleanup } = setup('<input class="text">')
    const input = root.querySelector('input')!
    for (const t of ['keydown', 'keypress', 'keyup']) press(input, t)
    expect(seen).toEqual([])
    cleanup()
  })

  it('covers text areas and editable elements too', () => {
    const { root, seen, cleanup } = setup('<textarea></textarea><div contenteditable="true"></div>')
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
