/**
 * Keys typed in our text fields must stay ours. The overlay lives in closed shadow roots, so when a key event leaves
 * one, the page sees it come from the host element, not from a text field, and YouTube Music's own hotkeys fire:
 * typing "m" in a name mutes the song, "f" goes full screen. Stop those events at the shadow root.
 */
const TEXT_INPUT = /^(text|search|email|url|tel|password|number)$/

const isTextField = (el: EventTarget | undefined): boolean => {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true
  return el instanceof HTMLInputElement && TEXT_INPUT.test(el.type)
}

export function keepTypingInside(root: ShadowRoot): void {
  const stop = (e: Event) => {
    if (isTextField(e.composedPath()[0])) e.stopPropagation()
  }
  for (const type of ['keydown', 'keypress', 'keyup']) root.addEventListener(type, stop)
}
