/** Every action, whatever triggered it: in-app key, global shortcut, tray, thumbar, toast or a button. */
import { ipcRenderer } from 'electron'
import { IPC } from '../shared/ipc'
import type { ActionId } from '../shared/shortcuts'
import { skipAd } from './ads'
import { changeVolume, clickRating, clickToggle, playerCommand, readPlayer, readToggles } from './page'
import { roomGate } from './room-controls'
import { formatNumber } from '../shared/i18n'
import { currentMessages, getState, openFullScreen, openPanel, setState, toast, updateSettings } from './store'

export type Command = ActionId | 'seekTo'

const VOLUME_STEP = 5
const SEEK_STEP = 10

export function runAction(id: Command, arg?: number): void {
  const s = getState()
  const t = currentMessages()
  switch (id) {
    // In a listening room these (and shuffle and repeat) go through the room's rules first (who can control); outside
    // one, roomGate says no.
    case 'playPause':
      if (!roomGate('playPause')) playerCommand('playPause')
      break
    case 'next':
      if (!roomGate('next')) playerCommand('next')
      break
    case 'previous':
      if (!roomGate('previous')) playerCommand('previous')
      break
    case 'seekForward':
      if (!roomGate('seekBy', SEEK_STEP)) playerCommand('seekBy', SEEK_STEP)
      break
    case 'seekBack':
      if (!roomGate('seekBy', -SEEK_STEP)) playerCommand('seekBy', -SEEK_STEP)
      break
    case 'seekTo':
      if (typeof arg === 'number' && !roomGate('seekTo', arg)) playerCommand('seekTo', arg)
      break
    case 'volumeUp':
    case 'volumeDown': {
      const v = changeVolume(id === 'volumeUp' ? VOLUME_STEP : -VOLUME_STEP)
      if (v !== null) toast(t.toasts.volume(t.common.percent(formatNumber(s.language, v))), 'volume')
      break
    }
    case 'like':
    case 'dislike': {
      const was = readPlayer()?.liked
      if (!clickRating(id)) toast(t.toasts.playFirst, 'info')
      else if (id === 'like') toast(was === 'like' ? t.toasts.unliked : t.toasts.liked, 'thumbUp')
      else toast(was === 'dislike' ? t.toasts.undisliked : t.toasts.disliked, 'thumbDown')
      break
    }
    case 'shuffle':
    case 'repeat': {
      // In a room, the room's shuffle and repeat (with control); on your own or outside a room, YouTube Music's.
      if (roomGate(id)) break
      if (!clickToggle(id)) {
        toast(t.toasts.playFirst, 'info')
        break
      }
      // YTM updates the button a moment after the click.
      setTimeout(() => {
        const { shuffle, repeat } = readToggles()
        // Full screen's buttons show it at once instead of at the player's next reading.
        const { player } = getState()
        if (player) setState({ player: { ...player, shuffle, repeat } })
        if (id === 'repeat') toast(repeat === 'one' ? t.toasts.repeatOne : repeat === 'all' ? t.toasts.repeatAll : t.toasts.repeatOff, 'repeat')
        else toast(shuffle === null ? t.toasts.shuffled : shuffle ? t.toasts.shuffleOn : t.toasts.shuffleOff, 'shuffle')
      }, 300)
      break
    }
    case 'skipAd':
      if (!s.ad.active) toast(t.toasts.noAd, 'info')
      else
        skipAd().then((result) => {
          if (result === 'skipped') toast(t.toasts.adSkipped, 'next')
          else if (result === 'not-skippable') toast(t.toasts.adNotSkippable, 'info')
          else toast(t.toasts.adFailed, 'warning')
        })
      break
    case 'toggleEq': {
      const enabled = !s.settings.eq.enabled
      updateSettings('eq', { enabled })
      toast(enabled ? t.toasts.eqOn : t.toasts.eqOff, 'eq')
      break
    }
    case 'openEqualizer':
      openPanel('eq')
      break
    case 'openLyrics':
      openPanel('lyrics')
      break
    case 'openThemes':
      openPanel('themes')
      break
    case 'openShortcuts':
      openPanel('shortcuts')
      break
    case 'openRoom':
      openPanel('room')
      break
    case 'openStats':
      openPanel('stats')
      break
    case 'openSettings':
      openPanel('settings')
      break
    case 'fullLyrics':
      if (s.fullLyrics) setState({ fullLyrics: false })
      else openFullScreen()
      break
    case 'cheatSheet':
      setState({ cheatSheet: !s.cheatSheet })
      break
    case 'toggleWindow':
    case 'miniPlayer':
      ipcRenderer.send(IPC.appAction, id)
      break
  }
}
