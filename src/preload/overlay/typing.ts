/**
 * Keys typed in our text fields must stay ours. The overlay lives in closed shadow roots, so when a key event leaves
 * one, the page sees it come from the host element, not from a text field, and YouTube Music's own hotkeys fire:
 * typing "m" in a name mutes the song, "f" goes full screen, and a space never arrives. Some of them listen on the
 * document before the overlay hears the key at all, so it's stopped at the window, on its way in; typing itself needs
 * no listener.
 */
const roots: ShadowRoot[] = []

const TEXT_INPUT = /^(text|search|email|url|tel|password|number)$/

const isTextField = (el: EventTarget | null | undefined): boolean => {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true
  return el instanceof HTMLInputElement && TEXT_INPUT.test(el.type)
}

/** A field of the page's that keys belong to. */
const isField = (el: EventTarget | undefined): boolean =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

/**
 * Whether a key belongs to a field, for the app's own shortcuts. Those are heard at the window, from where a key typed
 * in the overlay seems to come from its host element, so the overlay's own focus is looked up instead.
 */
export function isTyping(e: KeyboardEvent): boolean {
  const el = e.composedPath()[0]
  // Not a slider of ours: it only takes the arrows, and keeps the focus after the song was moved with it.
  return isField(el) || roots.some((r) => r.host === el && (isTextField(r.activeElement) || r.activeElement instanceof HTMLSelectElement))
}

export function keepTypingInside(root: ShadowRoot): void {
  roots.push(root)
  for (const type of ['keydown', 'keypress', 'keyup']) {
    window.addEventListener(type, (e) => {
      if (e.composedPath()[0] === root.host && isTextField(root.activeElement)) e.stopPropagation()
    }, true)
  }
}
