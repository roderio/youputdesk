/**
 * Pauses YouTube Music's loading spinners while nobody can see them. It leaves spinners turning under lists that
 * have finished loading (most playlists) and inside the hidden now-playing page, and an endless animation makes the
 * browser draw a new frame every refresh, which slowed long pages to a few frames a second.
 * The pausing itself is CSS (SPINNER_CSS in shared/themes.ts); this only marks which spinners are out of sight.
 */
const SPINNERS = 'tp-yt-paper-spinner, tp-yt-paper-spinner-lite'
const SCAN_MS = 1000

export function pauseOffscreenSpinners(): void {
  /** Spinners we watch, and whether each is inside the window. */
  const inView = new Map<Element, boolean>()
  // Off screen, or on screen but hidden (YouTube Music hides some with visibility rather than removing them).
  const mark = (el: Element) => {
    const unseen = !inView.get(el) || getComputedStyle(el).visibility === 'hidden'
    if (el.hasAttribute('ypd-offscreen') !== unseen) el.toggleAttribute('ypd-offscreen', unseen)
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      inView.set(e.target, e.isIntersecting)
      mark(e.target)
    }
  })
  const scan = () => {
    for (const el of inView.keys()) {
      if (!el.isConnected) {
        io.unobserve(el)
        inView.delete(el)
      } else {
        mark(el)
      }
    }
    for (const el of document.querySelectorAll(SPINNERS)) {
      if (!inView.has(el)) {
        inView.set(el, false)
        io.observe(el)
      }
    }
  }
  scan()
  setInterval(scan, SCAN_MS)
}
