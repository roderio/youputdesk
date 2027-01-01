/**
 * Who can control, applied to every playback control in the app: keys, global shortcuts, the tray, the mini player,
 * the taskbar and YouTube Music's own player bar. In a room, a control either drives the room (with control), or
 * steps you out of it (play/pause without control), or is refused with the reason. While you're on your own, controls
 * are yours. Pure.
 */
import type { Messages } from '../i18n'
import { en } from '../i18n/en'

export type GateCmd = 'playPause' | 'next' | 'previous' | 'seekBy' | 'seekTo' | 'shuffle' | 'repeat'

/** Off the room's song by choice: paused on your own, or listening to something else. */
export type Away = null | 'paused' | 'own'
export type RepeatMode = 'off' | 'queue' | 'one'

export interface GateCtx {
  inRoom: boolean
  /** This person may play, pause, seek, shuffle and set repeat for the room. */
  canControl: boolean
  /** This person may skip for the room (officers can, without control). */
  canSkip: boolean
  away: Away
  /** The room has a song (a silent room leaves the player to you). */
  hasSong: boolean
  /** The room's song: its seq, whether it's playing, where it is now (s) and how long it is (s). */
  seq: number
  playing: boolean
  position: number
  duration: number
  repeat: RepeatMode
}

/** The room messages a control turns into; each is a ClientMessage. */
export type RoomControl =
  | { t: 'play' | 'pause' | 'skip'; seq: number }
  | { t: 'seek'; seq: number; position: number }
  | { t: 'shuffle' }
  | { t: 'setRepeat'; mode: RepeatMode }

export type GateResult =
  | { do: 'local' }
  | { do: 'room'; message: RoomControl }
  | { do: 'personalPause' }
  | { do: 'backToRoom' }
  | { do: 'blocked'; notice: string }

/** The reason a refused control gives, from the table. */
const notice = (cmd: Exclude<GateCmd, 'playPause'>, t: Messages['room']): string =>
  ({ next: t.notice.next, previous: t.notice.previous, seekBy: t.notice.seek, seekTo: t.notice.seek, shuffle: t.notice.shuffle, repeat: t.notice.repeat })[cmd]

/**
 * What playing something from the app's own lists (search, playlists) does. A click on the page asks first; here the
 * button already says "for everyone" to those who may, so only people without control are asked. A silent room takes
 * the song as its first one, which anyone may add.
 */
export type PlayChoice = 'local' | 'own' | 'everyone' | 'ask' | 'add'
export function playChoice(ctx: Pick<GateCtx, 'inRoom' | 'away' | 'canControl' | 'hasSong'>): PlayChoice {
  if (!ctx.inRoom) return 'local'
  if (ctx.away) return 'own'
  if (ctx.canControl) return 'everyone'
  return ctx.hasSong ? 'ask' : 'add'
}

/** The order YouTube Music's own repeat button steps through. */
const NEXT_REPEAT: Record<RepeatMode, RepeatMode> = { off: 'queue', queue: 'one', one: 'off' }

/** `arg`: seconds to move by (seekBy) or to (seekTo); ignored otherwise. */
export function gate(cmd: GateCmd, arg: number, ctx: GateCtx, t: Messages['room'] = en.room): GateResult {
  if (!ctx.inRoom || !ctx.hasSong) return { do: 'local' }
  // Off the room's song, your controls drive only your own player; Play after a personal pause catches you up.
  if (ctx.away) return cmd === 'playPause' && ctx.away === 'paused' ? { do: 'backToRoom' } : { do: 'local' }
  if (cmd === 'playPause') {
    if (!ctx.canControl) return { do: 'personalPause' }
    return { do: 'room', message: { t: ctx.playing ? 'pause' : 'play', seq: ctx.seq } }
  }
  if (cmd === 'next') return ctx.canSkip ? { do: 'room', message: { t: 'skip', seq: ctx.seq } } : { do: 'blocked', notice: notice('next', t) }
  if (!ctx.canControl) return { do: 'blocked', notice: notice(cmd, t) }
  const seek = (position: number): GateResult => ({
    do: 'room',
    message: { t: 'seek', seq: ctx.seq, position: Math.min(ctx.duration, Math.max(0, position)) },
  })
  switch (cmd) {
    case 'previous':
      return seek(0)
    case 'seekBy':
      return seek(ctx.position + arg)
    case 'seekTo':
      return seek(arg)
    case 'shuffle':
      return { do: 'room', message: { t: 'shuffle' } }
    case 'repeat':
      return { do: 'room', message: { t: 'setRepeat', mode: NEXT_REPEAT[ctx.repeat] } }
  }
}
