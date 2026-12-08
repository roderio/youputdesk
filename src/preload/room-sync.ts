/**
 * Listening Rooms: keeps this player on the room's song, at the room's position. syncStep (shared/room/sync.ts)
 * decides; this does it, reading the player again after each step until there's nothing left to do.
 */
import type { PlayerState } from '../shared/ipc'
import { syncStep, type SyncLocal } from '../shared/room/sync'
import { readAdInfo } from './ads'
import { loadVideo, playerCommand, playerVideo, readPlayer } from './page'
import { inRoom, sendRoom, serverNow } from './room'
import { getState, subscribe, toast } from './store'

/** After this long without the room's song in the player, this person sits the song out. */
const CANT_PLAY_MS = 10_000
/** Steps per run: enough for pause, report loaded, seek back. */
const MAX_STEPS = 4
/** While an ad runs, it's reported again this often, so everyone's countdown stays right. */
const AD_REPORT_MS = 5_000

const CANT_PLAY_TEXT = "This song isn't available on your account. You'll rejoin at the next one."

interface Memory {
  roomId: string
  reported: { loaded: number; ended: number }
  /** The song (seq) this person sits out. */
  sittingOut: number | null
  /** The load we asked for, so a slow one isn't asked for again every second. */
  loading: { videoId: string; seq: number; at: number } | null
  /** In a silent room, the song the host's player had when the room went quiet; a different one is played next. */
  silentFrom: { seq: number; videoId: string | null } | null
  /** When this player's ad was last reported to the room, and how it could be skipped then. */
  adReportedAt: number | null
  adSkip: string
}

let memory: Memory | null = null
/** Personal pause: this person stepped away; the room plays on without them. Set by the player controls. */
let personalPause = false

export const setPersonalPause = (on: boolean): void => {
  personalPause = on
}

const toLocal = (p: PlayerState | null): SyncLocal | null =>
  p ? { videoId: p.videoId, position: p.position, playing: p.playing, ad: p.ad } : null

/** The host keeps a silent room going with whatever YouTube Music plays next. */
function keepGoing(m: Memory, player: PlayerState | null): void {
  const { view, you } = getState().room
  if (!view || view.playback.item !== null) return
  if (view.members.find((x) => x.id === you)?.role !== 'host') return
  const seq = view.playback.seq
  if (m.silentFrom?.seq !== seq) {
    m.silentFrom = { seq, videoId: player?.videoId ?? null }
    return
  }
  if (!player || player.ad || !player.playing || player.videoId === m.silentFrom.videoId || !(player.duration > 0)) return
  m.silentFrom = { seq, videoId: player.videoId }
  sendRoom({ t: 'playNow', item: { videoId: player.videoId, title: player.title, artist: player.artist, duration: player.duration } })
}

/** Tells the room about this player's ad: when it starts, every few seconds while it runs, and when it ends. */
function reportAd(m: Memory): void {
  const ad = readAdInfo()
  if (ad) {
    // Reported again early when it becomes skippable, or YouTube shows its skip countdown after the first report.
    const skip = ad.skippable ? 'now' : ad.skippableIn === null ? 'never' : 'later'
    if (m.adReportedAt !== null && Date.now() - m.adReportedAt < AD_REPORT_MS && skip === m.adSkip) return
    m.adReportedAt = Date.now()
    m.adSkip = skip
    sendRoom({ t: 'adStart', ...ad })
  } else if (m.adReportedAt !== null) {
    m.adReportedAt = null
    sendRoom({ t: 'adEnd' })
  }
}

/** Gives up on a song this player can't have: YouTube refuses it, or it never arrives. */
function checkCantPlay(m: Memory, seq: number, videoId: string): boolean {
  const l = m.loading
  if (!l || l.seq !== seq || l.videoId !== videoId) return false
  const now = playerVideo()
  if (now?.videoId === videoId && now.playability === 'OK') {
    m.loading = null
    return false
  }
  const refused = now?.videoId === videoId && now.playability !== null && now.playability !== 'OK'
  if (!refused && Date.now() - l.at < CANT_PLAY_MS) return false
  m.loading = null
  m.sittingOut = seq
  sendRoom({ t: 'cantPlay', seq })
  toast(CANT_PLAY_TEXT, 'info')
  return true
}

/** One sync run. `player` is a fresh read when the player loop has one. */
export function syncRoom(player: PlayerState | null = readPlayer()): void {
  const { view } = getState().room
  if (!inRoom() || !view) {
    memory = null
    return
  }
  if (memory?.roomId !== view.id) {
    memory = { roomId: view.id, reported: { loaded: 0, ended: 0 }, sittingOut: null, loading: null, silentFrom: null, adReportedAt: null, adSkip: '' }
  }
  const m = memory
  const pb = view.playback
  reportAd(m)
  keepGoing(m, player)
  if (pb.item === null) return
  if (m.sittingOut !== null && m.sittingOut !== pb.seq) m.sittingOut = null
  if (m.sittingOut === null && checkCantPlay(m, pb.seq, pb.item.videoId)) return

  let local = toLocal(player)
  for (let i = 0; i < MAX_STEPS; i++) {
    const a = syncStep(local, view, serverNow(), { personalPause, sittingOut: m.sittingOut === pb.seq, reported: m.reported })
    switch (a.do) {
      case 'none':
        return
      case 'load':
        if (m.loading?.seq !== pb.seq || m.loading.videoId !== a.videoId) {
          m.loading = { videoId: a.videoId, seq: pb.seq, at: Date.now() }
          loadVideo(a.videoId)
        }
        return
      case 'report':
        m.reported = { ...m.reported, [a.message]: pb.seq }
        sendRoom({ t: a.message, seq: pb.seq })
        break
      case 'seek':
        playerCommand('seekTo', a.position)
        if (local) local = { ...local, position: a.position }
        break
      case 'play':
      case 'pause':
        playerCommand(a.do)
        if (local) local = { ...local, playing: a.do === 'play' }
        break
    }
  }
}

/** Runs right after each room change; the player loop calls syncRoom every second as well. */
export function setupRoomSync(): void {
  let last = getState().room.view
  subscribe(() => {
    const view = getState().room.view
    if (view === last) return
    last = view
    if (view) queueMicrotask(() => syncRoom())
  })
}
