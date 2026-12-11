/** Lightweight UI that floats over the page: the ad banner, the room's bars, and toasts. */
import { useEffect, useState } from 'preact/hooks'
import { waitLines, waitSpoken } from '../../shared/room/wait'
import { prettyAccelerator } from '../../shared/shortcuts'
import { runAction } from '../actions'
import { inRoom, sendRoom, serverNow } from '../room'
import { catchUp } from '../room-sync'
import { dismissToast, getState, useT, useUi } from '../store'
import { Icon } from './icons'
import { Keys } from './ui'

export function AdBanner() {
  const t = useT()
  const ad = useUi((s) => s.ad)
  const enabled = useUi((s) => s.settings.notifications.ads)
  const keys = useUi((s) => s.settings.shortcuts.skipAd.accelerator)
  if (!ad.active || !enabled) return null
  return (
    <div class={`ad-banner ${ad.skippable ? 'ready' : ''}`} role="status">
      <span class="ad-tag">{t.ambient.ad.tag}</span>
      {ad.skippable ? (
        <>
          <span>{t.ambient.ad.canSkip}</span>
          <button type="button" class="ad-skip" onClick={() => runAction('skipAd')}>
            {t.ambient.ad.skip} <Icon name="next" size={16} />
          </button>
          <Keys accelerator={keys} muted />
        </>
      ) : (
        <span class="ad-wait">
          <span class="spinner" /> {t.ambient.ad.soon} · <Keys accelerator={keys} muted />
        </span>
      )}
    </div>
  )
}

/** The room's bars under YouTube Music's top bar (lower while our ad banner shows): on your own, then the ad wait. */
export function RoomBars() {
  const below = useUi((s) => s.ad.active && s.settings.notifications.ads)
  return (
    <div class={`room-bars ${below ? 'below' : ''}`}>
      <RoomAwayBar />
      <RoomWaitBanner />
    </div>
  )
}

/** Off the room's song, by choice or not: says so, with Catch up. Stays until Catch up, Play or Leave. */
function RoomAwayBar() {
  const t = useT()
  const away = useUi((s) => s.room.away)
  const shown = useUi((s) => (s.room.phase === 'in' || s.room.phase === 'reconnecting') && (!!s.room.away || s.room.outOfSync))
  if (!shown) return null
  return (
    <div class="room-away" role="status">
      <Icon name={away === 'paused' ? 'pause' : 'people'} size={16} />
      <span>{away ? t.ambient.away[away] : t.ambient.away.outOfSync}</span>
      <span aria-hidden="true">·</span>
      <button type="button" class="link" onClick={catchUp}>{t.ambient.away.catchUp}</button>
    </div>
  )
}

/**
 * While the room waits for someone's ad, everyone sees who it's waiting for and how long, with "Continue without"
 * for those allowed to press it. The person in the ad is told everyone's waiting.
 */
function RoomWaitBanner() {
  const t = useT()
  const room = useUi((s) => s.room)
  const ownAd = useUi((s) => s.ad)
  const announce = useUi((s) => s.settings.accessibility.announce)
  const [, setTick] = useState(0)
  const [spoken, setSpoken] = useState('')

  const lines = inRoom() && room.view?.playback.item && room.you ? waitLines(room.view, room.you, serverNow(), t.room) : []
  const waiting = lines.length > 0
  const first = waiting && room.view && room.you ? waitSpoken(room.view, room.you, t.room) : ''

  // The countdowns move every second.
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => setTick((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [waiting])

  // Said once as the wait starts, not on every countdown step.
  useEffect(() => {
    if (!waiting) return setSpoken('')
    if (announce) setSpoken(first)
  }, [waiting])

  if (!waiting) return <div class="sr-only" aria-live="polite">{spoken}</div>
  const name = (id: string) => room.view?.members.find((m) => m.id === id)?.name ?? ''
  return (
    <>
      <div class="room-wait" role="group" aria-label={t.ambient.wait.label}>
        {lines.map((l) => (
          <div class="room-wait-line" key={l.id}>
            <Icon name="people" size={16} />
            <span class="room-wait-text">{l.text}</span>
            {l.id === room.you && ownAd.skippable && (
              <button type="button" class="ad-skip" onClick={() => runAction('skipAd')}>
                {t.ambient.ad.skip} <Icon name="next" size={16} />
              </button>
            )}
            {/* On your own you don't vote (the relay doesn't count you either). */}
            {l.vote && !room.away && (
              <button type="button" class="btn" aria-pressed={l.vote.voted}
                onClick={() => sendRoom({ t: 'voteContinue', id: l.id, on: !l.vote!.voted })}>
                {t.ambient.wait.vote(l.vote.count, l.vote.needed)}
              </button>
            )}
            {l.canContinue && (
              <button type="button" class="btn" onClick={() => sendRoom({ t: 'continueWithout', id: l.id })}>
                {t.ambient.wait.continueWithout(name(l.id))}
              </button>
            )}
          </div>
        ))}
      </div>
      <div class="sr-only" aria-live="polite">{spoken}</div>
    </>
  )
}

/**
 * Visually hidden live regions for screen readers (NVDA, Narrator): song changes are announced
 * politely, a skippable ad assertively.
 */
export function Announcer() {
  const t = useT()
  const enabled = useUi((s) => s.settings.accessibility.announce)
  const songId = useUi((s) => (s.player && !s.player.ad ? s.player.videoId : ''))
  const skippable = useUi((s) => s.ad.active && s.ad.skippable)
  const keys = useUi((s) => s.settings.shortcuts.skipAd.accelerator)
  const [polite, setPolite] = useState('')
  const [urgent, setUrgent] = useState('')

  useEffect(() => {
    const p = getState().player
    if (!enabled || !songId || !p) return
    setPolite(t.ambient.announce.nowPlaying(p.title, p.artist ?? ''))
  }, [songId, enabled])

  useEffect(() => {
    if (!enabled || !skippable) return setUrgent('')
    const k = prettyAccelerator(keys).join(' ')
    setUrgent(t.ambient.announce.adSkippable(k))
  }, [skippable, enabled])

  return (
    <>
      <div class="sr-only" role="status" aria-live="polite">{polite}</div>
      <div class="sr-only" aria-live="assertive">{urgent}</div>
    </>
  )
}

export function Toasts() {
  const toasts = useUi((s) => s.toasts)
  return (
    <div class="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div class={`toast ${t.action ? 'has-action' : ''}`} key={t.id}>
          {t.icon && <Icon name={t.icon} size={18} />}
          <span>{t.text}</span>
          {t.action && (
            <button
              type="button"
              class="toast-action"
              onClick={() => {
                t.action!.run()
                dismissToast(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
