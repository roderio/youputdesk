/** Discord Rich Presence: "Listening to <song>" on the user's Discord profile. */
import { Client } from '@xhayper/discord-rpc'
import { DISCORD_CLIENT_ID } from '../shared/config'
import { IPC, type DiscordStatus, type PlayerState } from '../shared/ipc'
import { presenceButtons, presenceSong, presenceVisible } from '../shared/room/presence'
import { broadcast } from './context'
import { currentLanguage, m, onLanguage } from './language'
import { player } from './player'
import { currentRoom, roomEvents } from './room'
import { store } from './store'

const RETRY_MS = 20_000
/** Discord rate-limits presence updates; coalesce bursts (seeks, track skips). */
const UPDATE_DEBOUNCE_MS = 1_500
const LISTENING = 2

let client: Client | null = null
let connected = false
let retryTimer: NodeJS.Timeout | undefined
let updateTimer: NodeJS.Timeout | undefined
let lastKey = ''

/** Presence is public, so it stays off until the user has seen the privacy screen and turned it on. */
const wanted = (): boolean => store.get('privacy.consented') && store.get('discord.enabled')

export const discordStatus = (): DiscordStatus => ({ enabled: wanted(), connected })

function setConnected(value: boolean): void {
  connected = value
  broadcast(IPC.discordStatus, discordStatus())
}

async function connect(): Promise<void> {
  clearTimeout(retryTimer)
  if (!wanted() || client) return
  const c = new Client({ clientId: DISCORD_CLIENT_ID, transport: { type: 'ipc' } })
  client = c
  c.on('ready', () => {
    setConnected(true)
    lastKey = ''
    scheduleUpdate()
  })
  c.on('disconnected', () => {
    if (client !== c) return
    client = null
    setConnected(false)
    retryTimer = setTimeout(connect, RETRY_MS)
  })
  try {
    await c.login()
  } catch {
    // Discord isn't running (or the user isn't logged in). Try again later.
    if (client === c) client = null
    setConnected(false)
    retryTimer = setTimeout(connect, RETRY_MS)
  }
}

async function disconnect(): Promise<void> {
  clearTimeout(retryTimer)
  const c = client
  client = null
  lastKey = ''
  if (c) await c.destroy().catch(() => {})
  setConnected(false)
}

const trim = (s: string, fallback: string): string => {
  // Discord requires 2–128 characters.
  const t = s.trim().slice(0, 128)
  return t.length >= 2 ? t : fallback
}

/** Discord rejects the whole activity if the image URL is over 300 characters, and YTM's cover URLs often are. */
const MAX_IMAGE_URL = 300
const coverImage = (s: Pick<PlayerState, 'artwork' | 'videoId'>): string | undefined => {
  if (s.artwork && s.artwork.length <= MAX_IMAGE_URL) return s.artwork
  return /^[\w-]{1,32}$/.test(s.videoId) ? `https://i.ytimg.com/vi/${s.videoId}/hqdefault.jpg` : undefined
}

async function update(): Promise<void> {
  const s: PlayerState | null = player.state
  const user = client?.user
  if (!connected || !user) return
  const current = currentRoom()
  const view = current?.view ?? null
  const room = view ? { roomId: view.id, mode: view.mode } : null
  const solo = !!view?.members.find((m) => m.id === current?.you)?.solo
  const song = presenceSong(s, view ? { item: view.playback.item, solo } : null)
  // On your own during your own ad: keep the status you had (your song, and Join room) rather than clear it.
  if (!song && room && solo) return
  const show =
    song && presenceVisible({ playing: song.playing, ad: false, showWhenPaused: store.get('discord.showWhenPaused'), inRoom: !!room })
  // During a room's ad the song stands still, so it reads as waiting rather than paused.
  const waiting = !!song?.waiting
  const key = show
    ? `${currentLanguage()}|${song.videoId}|${song.playing}|${Math.round(song.position / 5)}|${waiting}|${room ? `${room.roomId}|${room.mode}` : ''}`
    : 'clear'
  if (key === lastKey) return
  lastKey = key
  try {
    if (!show) {
      await user.clearActivity()
      return
    }
    const now = Date.now()
    const t = m().discord
    const status = waiting ? t.waiting(song.artist) : song.playing ? song.artist : t.paused(song.artist)
    await user.setActivity({
      type: LISTENING,
      details: trim(song.title, t.unknownSong),
      state: trim(status, t.unknownArtist),
      largeImageKey: coverImage(song),
      largeImageText: trim(song.playing ? song.album || song.title : t.paused(song.title), 'YouTube Music'),
      ...(song.playing && song.duration
        ? { startTimestamp: now - song.position * 1000, endTimestamp: now + (song.duration - song.position) * 1000 }
        : {}),
      buttons: presenceButtons(room, song.videoId, m().room),
    })
  } catch (err) {
    console.warn('[YouputDesk] Discord status update failed:', err instanceof Error ? err.message : err)
    lastKey = ''
  }
}

function scheduleUpdate(): void {
  clearTimeout(updateTimer)
  updateTimer = setTimeout(update, UPDATE_DEBOUNCE_MS)
}

export function setupDiscord(): void {
  // The language is part of the status key, so a change rewrites the text and the buttons.
  onLanguage(scheduleUpdate)
  player.on('track', scheduleUpdate)
  player.on('playback', scheduleUpdate)
  player.on('ad', scheduleUpdate)
  // Room changes: joining, leaving, the join mode, and the room's song (shown during ads).
  roomEvents.on('view', scheduleUpdate)
  roomEvents.on('left', scheduleUpdate)
  // Catch seeks: the timestamp key above changes when position jumps.
  let lastPos = 0
  player.on('state', (s) => {
    if (Math.abs(s.position - lastPos) > 3) scheduleUpdate()
    lastPos = s.position + 1
  })
  let was = wanted()
  const sync = () => {
    const now = wanted()
    if (now && !was) connect()
    else if (!now && was) disconnect()
    else scheduleUpdate()
    was = now
  }
  store.onDidChange('discord', sync)
  store.onDidChange('privacy', sync)
  connect()
}
