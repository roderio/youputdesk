import type { OfflineStatus } from '../../shared/ipc'
import type { OfflineApi } from '../../preload/offline'
import { applyText } from './text'

declare global {
  interface Window {
    offline: OfflineApi
  }
}

const button = document.getElementById('retry') as HTMLButtonElement

let busy = false

function render({ retrying, language }: OfflineStatus): void {
  busy = retrying
  // aria-disabled rather than disabled, which would drop keyboard focus from the button.
  button.setAttribute('aria-disabled', String(retrying))
  applyText(language, retrying)
}

window.offline.onStatus(render)
button.addEventListener('click', () => {
  if (!busy) window.offline.retry()
})
// The system says the connection is back: don't wait for the next timed retry.
window.addEventListener('online', () => window.offline.retry())
button.focus()
