/**
 * Who can control, applied to every playback control in the app: keys, global shortcuts, the tray, the mini player,
 * the taskbar and YouTube Music's own player bar. In a room, a control either drives the room (with control), or
 * steps you out of it for a moment (play/pause without control), or is refused with the reason. Pure.
 */

export type GateCmd = 'playPause' | 'next' | 'previous' | 'seekBy' | 'seekTo'

export interface GateCtx {
  inRoom: boolean
  /** This person may play, pause, skip and seek for the room. */
  canControl: boolean
  personalPause: boolean
  /** The room has a song (a silent room leaves the player to you). */
  hasSong: boolean
  /** The room's song: its seq, whether it's playing, where it is now (s) and how long it is (s). */
  seq: number
  playing: boolean
  position: number
  duration: number
}

/** The room messages a control turns into; each is a ClientMessage. */
export type RoomControl = { t: 'play' | 'pause' | 'skip'; seq: number } | { t: 'seek'; seq: number; position: number }

export type GateResult =
  | { do: 'local' }
  | { do: 'room'; message: RoomControl }
  | { do: 'personalPause' }
  | { do: 'backToRoom' }
  | { do: 'blocked'; notice: string }

const NOTICE: Record<Exclude<GateCmd, 'playPause'>, string> = {
  next: 'Only the host can skip in this room',
  previous: 'Only the host can go back in this room',
  seekBy: 'Only the host can seek in this room',
  seekTo: 'Only the host can seek in this room',
}

/** `arg`: seconds to move by (seekBy) or to (seekTo); ignored otherwise. */
export function gate(cmd: GateCmd, arg: number, ctx: GateCtx): GateResult {
  if (!ctx.inRoom || !ctx.hasSong) return { do: 'local' }
  if (cmd === 'playPause') {
    if (ctx.personalPause) return { do: 'backToRoom' }
    if (!ctx.canControl) return { do: 'personalPause' }
    return { do: 'room', message: { t: ctx.playing ? 'pause' : 'play', seq: ctx.seq } }
  }
  if (!ctx.canControl) return { do: 'blocked', notice: NOTICE[cmd] }
  const seek = (position: number): GateResult => ({
    do: 'room',
    message: { t: 'seek', seq: ctx.seq, position: Math.min(ctx.duration, Math.max(0, position)) },
  })
  switch (cmd) {
    case 'next':
      return { do: 'room', message: { t: 'skip', seq: ctx.seq } }
    case 'previous':
      return seek(0)
    case 'seekBy':
      return seek(ctx.position + arg)
    case 'seekTo':
      return seek(arg)
  }
}
