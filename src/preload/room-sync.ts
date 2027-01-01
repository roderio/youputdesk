/**
 * Listening Rooms: keeps this player on the room's song, at the room's position. syncStep (shared/room/sync.ts)
 * decides; this does it, reading the player again after each step until there's nothing left to do.
 *
 * It also notices what the person did to the player by other means than the app's controls (media keys, YouTube
 * Music's own keyboard shortcuts, clicking a song on the page) and runs those through the room's rules too.
 */
import type { PlayerState } from '../shared/ipc'
import type { RoomView } from '../shared/room/protocol'
import type { NewItem } from '../shared/room/types'
import { positionAt } from '../shared/room/playback'
import { IN_STEP, lagStep, pageStartBegins, playbackKey, startedOwn, syncStep, type Lag, type SyncLocal } from '../shared/room/sync'
import { fillerId } from '../shared/room/ui'
import { adReport, adSkipState, type AdNow, type AdReported } from '../shared/room/wait'
import { readAdInfo } from './ads'
import { loadVideo, playerCommand, playerVideo, readPlayer, videoElement } from './page'
import { clearSongClick, gateCtx, lastSongClick, markOwn, ownRecently, personActedRecently, roomGate } from './room-controls'
import { inRoom, openSongPrompt, sendRoom, serverNow, setAway, setOutOfSync } from './room'
import { currentMessages, getState, subscribe, toast } from './store'

/** After this long without the room's song in the player, this person sits the song out. */
const CANT_PLAY_MS = 10_000
/** Steps per run: enough for pause, report loaded, seek back. */
const MAX_STEPS = 4
/** A song change this soon after clicking a song on the page was that click. */
/** How long a song started from the page gets to show its title and length (longer while an ad plays first). */
const PAGE_START_MS = 8_000
const PAGE_START_AD_MS = 60_000
/** A jump this big between two reads that the app didn't make is a seek by the person. */
const USER_SEEK_S = 3
/** Right after an ad, YouTube Music plays and pauses the song on its own; that isn't the person either. */
const AFTER_AD_MS = 4_000
/** Near the end of a song, YouTube Music's own moves (stopping, autoplay) are the song ending, not the person. */
const END_MARGIN_S = 3


interface Memory {
  roomId: string
  reported: { loaded: number; ended: number }
  /** The song (seq) this person sits out. */
  sittingOut: number | null
  /** The load we asked for, so a slow one isn't asked for again every second. */
  loading: { videoId: string; seq: number; at: number } | null
  /** In a silent room, the song the host's player had when the room went quiet; a different one is played next. */
  silentFrom: { seq: number; videoId: string | null } | null
  /** What this player last told the room about its ads. */
  ad: AdReported
  /** The player at the last run (with its own idea of the song's length, and the room's song then), to see what changed. */
  last: (SyncLocal & { at: number; duration: number; seq: number }) | null
  /** A song the person started from the page, while it loads. */
  pageStart: { at: number } | null
  /** When this player last showed an ad. */
  adSeenAt: number
  /** Whether this player is keeping up with the room. */
  lag: Lag
  /** What the room was doing (playbackKey) when the app last moved this player to its moment. */
  sentFor: string
}

let memory: Memory | null = null

/** What the sync took for the person's own moves, for the debug handle. */
export const syncLog: string[] = []
function log(entry: string): void {
  syncLog.push(`${new Date().toLocaleTimeString()} ${entry}`)
  if (syncLog.length > 30) syncLog.shift()
}
const brief = (l: SyncLocal) => `${l.videoId}@${l.position.toFixed(1)}${l.playing ? '>' : '||'}`

const toLocal = (p: PlayerState | null): SyncLocal | null =>
  p ? { videoId: p.videoId, position: p.position, playing: p.playing, ad: p.ad, buffering: isBuffering() } : null

/** The player calls loading "playing"; the element knows whether there's anything to play. */
function isBuffering(): boolean {
  const video = videoElement()
  return !!video && (video.seeking || video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA)
}

const itemOf = (p: PlayerState): NewItem | null =>
  p.title && Number.isFinite(p.duration) && p.duration > 0 ? { videoId: p.videoId, title: p.title, artist: p.artist, duration: p.duration } : null

/**
 * One app keeps a silent room going with whatever YouTube Music plays next: the host's, or if they're on their own or
 * gone, the longest-present member's who follows the room (fillerId).
 */
function keepGoing(m: Memory, player: PlayerState | null): void {
  const { view, you } = getState().room
  if (!view || view.playback.item !== null) return
  // `away` too: the room's view may not show this person on their own yet.
  if (!you || getState().room.away || fillerId(view) !== you) return
  const seq = view.playback.seq
  if (m.silentFrom?.seq !== seq) {
    m.silentFrom = { seq, videoId: player?.videoId ?? null }
    return
  }
  if (!player || player.ad || !player.playing || player.videoId === m.silentFrom.videoId) return
  const item = itemOf(player)
  if (!item) return
  m.silentFrom = { seq, videoId: player.videoId }
  // Anyone may add, and an add to a silent room starts it: so this works for a filler without control too.
  sendRoom({ t: 'add', item })
}

/** Tells the room about this player's ad: when it starts, every few seconds while it runs, and when it ends. */
function reportAd(m: Memory, view: RoomView, adInfo: AdNow | null, ownSong: boolean): void {
  const { you, away } = getState().room
  // Someone away isn't on the room's song, and an ad before a song they started themselves isn't the room's: the room
  // doesn't wait for either.
  const ad = away || ownSong ? null : adInfo
  const relayHasAd = !!view.members.find((x) => x.id === you)?.ad
  const now = Date.now()
  const report = adReport(ad, relayHasAd, m.ad, now)
  if (report === 'start' && ad) {
    m.ad = { ...m.ad, reportedAt: now, skip: adSkipState(ad) }
    sendRoom({ t: 'adStart', ...ad })
  } else if (report === 'end') {
    m.ad = { reportedAt: null, skip: '', endedAt: now }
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
  setOutOfSync(true)
  sendRoom({ t: 'cantPlay', seq })
  toast(currentMessages().room.cantPlay, 'info')
  return true
}

/**
 * A song the person started on the page that got past the prompt (a way of starting songs the app doesn't watch): the
 * room's song comes back, and the same prompt opens for theirs. True while it's still loading, so the sync leaves the
 * player alone.
 */
function pageStart(m: Memory, player: PlayerState | null, view: RoomView, adNow: boolean): boolean {
  const roomVideo = view.playback.item?.videoId
  const now = Date.now()
  // On your own, whatever you start is yours.
  if (getState().room.away) {
    m.pageStart = null
    clearSongClick()
    return false
  }
  if (!roomVideo || ownRecently('load')) {
    m.pageStart = null
    return false
  }
  // YouTube Music often plays an ad before the clicked song, still showing the room's song until the ad is over.
  const changed = !!player && !player.ad && player.videoId !== roomVideo
  if (!m.pageStart) {
    const playerVideo = player && !player.ad ? player.videoId : null
    if (!pageStartBegins({ clickAgoMs: now - lastSongClick(), playerVideo, roomVideo, ad: adNow })) return false
    clearSongClick()
    m.pageStart = { at: now }
    log(`page start: ${adNow ? 'ad first' : (playerVideo ?? 'loading')}`)
  }
  if (adNow) {
    m.adSeenAt = now
    if (now - m.pageStart.at < PAGE_START_AD_MS) return true
    m.pageStart = null
    log('page start: gave up during an ad')
    return false
  }
  const item = changed && player ? itemOf(player) : null
  if (!item) {
    if (now - Math.max(m.pageStart.at, m.adSeenAt) < PAGE_START_MS) return true
    m.pageStart = null
    log(`page start: gave up (${player ? `${player.videoId} ${player.title ? 'titled' : 'untitled'} ${player.duration}s` : 'no player'})`)
    return false
  }
  m.pageStart = null
  log(`page start: ${item.videoId} ready`)
  openSongPrompt({ videoId: item.videoId, item })
  return false
}

/**
 * Pauses, plays, seeks and skips the person made outside the app's controls, between this run and the last, go
 * through the room's rules like any other control. True when it acted.
 */
function noticeUser(m: Memory, player: PlayerState | null, view: RoomView): boolean {
  const pb = view.playback
  const local = toLocal(player)
  const prev = m.last
  m.last = local && player ? { ...local, at: Date.now(), duration: player.duration, seq: pb.seq } : null
  if (prev?.ad || local?.ad) m.adSeenAt = Date.now()
  // Playing something else after a personal pause puts you on your own, so the next Play is yours too.
  if (prev && local && !prev.ad && !local.ad &&
    startedOwn({ away: getState().room.away, prevVideo: prev.videoId, nowVideo: local.videoId, roomVideo: pb.item?.videoId ?? null })) {
    log(`own: ${brief(prev)} -> ${brief(local)}`)
    setAway('own')
    return false
  }
  if (!prev || !local || Date.now() - m.adSeenAt < AFTER_AD_MS || !pb.item || prev.seq !== pb.seq) return false
  // YouTube Music pauses, resumes and moves on by itself now and then; only a change right after the person did
  // something (a key, a click, a media key) is theirs.
  if (!personActedRecently()) return false
  const roomVideo = pb.item.videoId
  if (prev.videoId !== roomVideo) return false
  // The song running out (by the room's clock or the player's own length) isn't the person's doing.
  const end = Math.min(pb.item.duration, prev.duration > 0 ? prev.duration : Infinity) - END_MARGIN_S
  if (positionAt(pb, serverNow()) > end || prev.position > end) return false

  const saw = (what: string) => log(`${what}: ${brief(prev)} -> ${brief(local)}`)
  // Skipped to another song (a media key, YouTube Music's own shortcut).
  if (local.videoId !== roomVideo) {
    if (ownRecently('load')) return false
    saw('next')
    return roomGate('next')
  }

  const held = pb.held || (pb.loadHoldUntil !== null && serverNow() < pb.loadHoldUntil)
  if (prev.playing && !local.playing && !ownRecently('pause') && !held && pb.playing) {
    saw('pause')
    return roomGate('playPause')
  }
  if (!prev.playing && local.playing && !ownRecently('play')) {
    const ctx = gateCtx()
    if (ctx.away !== 'paused' && !(!pb.playing && ctx.canControl)) return false
    saw('play')
    return roomGate('playPause')
  }
  const expected = prev.position + (prev.playing && local.playing ? (Date.now() - prev.at) / 1000 : 0)
  if (Math.abs(local.position - expected) > USER_SEEK_S && !ownRecently('seek')) {
    saw('seek')
    return roomGate('seekTo', local.position)
  }
  return false
}

/** One sync run. `player` is a fresh read when the player loop has one. */
export function syncRoom(player: PlayerState | null = readPlayer()): void {
  const { view, away } = getState().room
  if (!inRoom() || !view) {
    memory = null
    return
  }
  if (memory?.roomId !== view.id) {
    memory = {
      roomId: view.id, reported: { loaded: 0, ended: 0 }, sittingOut: null, loading: null, silentFrom: null,
      ad: { reportedAt: null, skip: '', endedAt: 0 }, last: null, pageStart: null, adSeenAt: 0, lag: IN_STEP, sentFor: '',
    }
  }
  const m = memory
  const pb = view.playback
  // Sitting a song out ends with it ("You'll rejoin at the next one"), and so does being out of sync.
  if (m.sittingOut !== null && m.sittingOut !== pb.seq) m.sittingOut = null
  // On your own, or with nothing playing, there's nothing to keep up with.
  if (away || m.sittingOut !== null || pb.item === null) m.lag = IN_STEP
  setOutOfSync(m.sittingOut !== null || m.lag.behind)
  keepGoing(m, player)
  const adInfo = readAdInfo()
  const starting = pb.item !== null && pageStart(m, player, view, adInfo !== null)
  reportAd(m, view, adInfo, starting)
  if (pb.item === null) return
  if (starting) {
    m.last = null
    return
  }
  // The person's own move takes effect through the room; the player catches up on the next run.
  if (noticeUser(m, player, view)) return
  let local = toLocal(player)
  // Away, the player isn't loading the room's song, so it can't fail to.
  if (away) m.loading = null
  else if (m.sittingOut === null && checkCantPlay(m, pb.seq, pb.item.videoId)) return

  if (!away && m.sittingOut === null) {
    const { behind } = m.lag
    m.lag = lagStep(m.lag, local, view, serverNow())
    if (m.lag.behind && !behind && local) log(`can't keep up: ${brief(local)}, room at ${positionAt(pb, serverNow()).toFixed(1)}`)
    setOutOfSync(m.lag.behind)
  }

  for (let i = 0; i < MAX_STEPS; i++) {
    const a = syncStep(local, view, serverNow(), {
      away, sittingOut: m.sittingOut === pb.seq, reported: m.reported,
      behind: m.lag.behind, settling: !!local?.buffering && m.sentFor === playbackKey(pb),
    })
    switch (a.do) {
      case 'none':
        break
      case 'load':
        if (m.loading?.seq !== pb.seq || m.loading.videoId !== a.videoId) {
          m.loading = { videoId: a.videoId, seq: pb.seq, at: Date.now() }
          markOwn('load')
          loadVideo(a.videoId)
        }
        break
      case 'report':
        m.reported = { ...m.reported, [a.message]: pb.seq }
        sendRoom({ t: a.message, seq: pb.seq })
        continue
      case 'seek':
        markOwn('seek')
        m.sentFor = playbackKey(pb)
        playerCommand('seekTo', a.position)
        if (local) local = { ...local, position: a.position }
        continue
      case 'play':
      case 'pause':
        markOwn(a.do)
        playerCommand(a.do)
        if (local) local = { ...local, playing: a.do === 'play' }
        continue
    }
    break
  }
  // What the app just did isn't the person's doing.
  if (m.last && local) m.last = { ...m.last, ...local, at: Date.now() }
}

/**
 * Catch up: back to the room's song at the room's moment, whether you stepped away or fell out of sync. A song you sat
 * out gets another try.
 */
export function catchUp(): void {
  if (memory) {
    memory.sittingOut = null
    memory.loading = null
    memory.lag = IN_STEP
    memory.sentFor = ''
  }
  // A song clicked while away was for you alone; it isn't one to ask about now.
  clearSongClick()
  setOutOfSync(false)
  setAway(null)
  queueMicrotask(() => syncRoom())
}

/** Runs right after each room change and after being away ends; the player loop runs it every second too. */
export function setupRoomSync(): void {
  let last = getState().room.view
  let away = getState().room.away
  subscribe(() => {
    const { view, away: now } = getState().room
    if (view === last && now === away) return
    last = view
    away = now
    if (view) queueMicrotask(() => syncRoom())
  })
}
