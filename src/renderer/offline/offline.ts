import type { OfflineStatus } from '../../shared/ipc'
import type { OfflineApi } from '../../preload/offline'

declare global {
  interface Window {
    offline: OfflineApi
  }
}

const button = document.getElementById('retry') as HTMLButtonElement
const status = document.getElementById('status') as HTMLElement

let busy = false

function render({ retrying }: OfflineStatus): void {
  busy = retrying
  // aria-disabled rather than disabled, which would drop keyboard focus from the button.
  button.setAttribute('aria-disabled', String(retrying))
  button.textContent = retrying ? 'Connecting…' : 'Try again'
  status.textContent = retrying ? 'Connecting to YouTube Music…' : ''
}

window.offline.onStatus(render)
button.addEventListener('click', () => {
  if (!busy) window.offline.retry()
})
// The system says the connection is back: don't wait for the next timed retry.
window.addEventListener('online', () => window.offline.retry())
button.focus()
