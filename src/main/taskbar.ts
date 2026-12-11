/** Taskbar integration: thumbnail toolbar (prev / play-pause / next, Windows only), progress and window title. */
import type { BrowserWindow } from 'electron'
import { isLinux } from '../shared/platform'
import { assetImage, sendAction } from './context'
import { m, onLanguage } from './language'
import { player } from './player'

export function setupTaskbar(win: BrowserWindow): void {
  const icons = {
    prev: assetImage('thumb-prev.png'),
    play: assetImage('thumb-play.png'),
    pause: assetImage('thumb-pause.png'),
    next: assetImage('thumb-next.png'),
  }
  let shownPlaying: boolean | null = null

  const setButtons = (playing: boolean) => {
    shownPlaying = playing
    // Thumbnail toolbars are a Windows taskbar feature; Linux has nothing to put them on.
    if (isLinux()) return
    const t = m().tray
    win.setThumbarButtons([
      { tooltip: t.previous, icon: icons.prev, click: () => sendAction('previous') },
      { tooltip: playing ? t.pause : m().common.play, icon: playing ? icons.pause : icons.play, click: () => sendAction('playPause') },
      { tooltip: t.next, icon: icons.next, click: () => sendAction('next') },
    ])
  }

  // Windows drops thumbnail buttons when a window is hidden, so re-add them on show.
  win.on('show', () => setButtons(player.state?.playing ?? false))
  win.once('ready-to-show', () => setButtons(false))

  win.on('page-title-updated', (e) => e.preventDefault())

  let lastTitle = ''
  player.on('state', (s) => {
    if (win.isDestroyed()) return
    if (s.playing !== shownPlaying) setButtons(s.playing)

    const title = s.ad ? `${m().tray.ad} · YouputDesk` : s.title ? `${s.title} — ${s.artist} · YouputDesk` : 'YouputDesk'
    if (title !== lastTitle) win.setTitle((lastTitle = title))

    if (s.ad || !s.duration) win.setProgressBar(-1)
    else win.setProgressBar(s.position / s.duration, { mode: s.playing ? 'normal' : 'paused' })
  })

  // The buttons' tooltips and the ad title are words; the next state tick (about once a second) rewrites the title.
  onLanguage(() => {
    if (win.isDestroyed()) return
    lastTitle = ''
    if (shownPlaying !== null && win.isVisible()) setButtons(shownPlaying)
  })
}
