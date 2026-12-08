import { describe, expect, it } from 'vitest'
import { gate, type GateCtx } from '../src/shared/room/gate'

/** In a room, song (seq 4, 200 s long) playing at 60 s. */
const ctx = (o: Partial<GateCtx> = {}): GateCtx => ({
  inRoom: true, canControl: true, personalPause: false, hasSong: true, seq: 4, playing: true, position: 60, duration: 200, ...o,
})

describe('gate', () => {
  it('leaves every control alone outside a room', () => {
    for (const cmd of ['playPause', 'next', 'previous', 'seekBy', 'seekTo'] as const) {
      expect(gate(cmd, 10, ctx({ inRoom: false, canControl: false }))).toEqual({ do: 'local' })
    }
  })

  it('leaves controls alone while the room has no song', () => {
    expect(gate('next', 0, ctx({ hasSong: false, canControl: false }))).toEqual({ do: 'local' })
  })

  describe('with control', () => {
    it('plays and pauses the room', () => {
      expect(gate('playPause', 0, ctx())).toEqual({ do: 'room', message: { t: 'pause', seq: 4 } })
      expect(gate('playPause', 0, ctx({ playing: false }))).toEqual({ do: 'room', message: { t: 'play', seq: 4 } })
    })

    it('skips the room', () => {
      expect(gate('next', 0, ctx())).toEqual({ do: 'room', message: { t: 'skip', seq: 4 } })
    })

    it('previous with control seeks the room to 0:00', () => {
      expect(gate('previous', 0, ctx())).toEqual({ do: 'room', message: { t: 'seek', seq: 4, position: 0 } })
    })

    it('seeks the room, within the song', () => {
      expect(gate('seekBy', 10, ctx())).toEqual({ do: 'room', message: { t: 'seek', seq: 4, position: 70 } })
      expect(gate('seekBy', -90, ctx())).toEqual({ do: 'room', message: { t: 'seek', seq: 4, position: 0 } })
      expect(gate('seekBy', 500, ctx())).toEqual({ do: 'room', message: { t: 'seek', seq: 4, position: 200 } })
      expect(gate('seekTo', 125, ctx())).toEqual({ do: 'room', message: { t: 'seek', seq: 4, position: 125 } })
    })

    it('play/pause brings you back from a personal pause first', () => {
      expect(gate('playPause', 0, ctx({ personalPause: true }))).toEqual({ do: 'backToRoom' })
    })
  })

  describe('without control', () => {
    const member = (o: Partial<GateCtx> = {}) => ctx({ canControl: false, ...o })

    it('play/pause pauses only you, and the next press takes you back', () => {
      expect(gate('playPause', 0, member())).toEqual({ do: 'personalPause' })
      expect(gate('playPause', 0, member({ personalPause: true }))).toEqual({ do: 'backToRoom' })
      // A paused room is no different: it's still yours to step out of.
      expect(gate('playPause', 0, member({ playing: false }))).toEqual({ do: 'personalPause' })
    })

    it('blocks skipping, going back and seeking, saying why', () => {
      expect(gate('next', 0, member())).toEqual({ do: 'blocked', notice: 'Only the host can skip in this room' })
      expect(gate('previous', 0, member())).toEqual({ do: 'blocked', notice: 'Only the host can go back in this room' })
      expect(gate('seekBy', 10, member())).toEqual({ do: 'blocked', notice: 'Only the host can seek in this room' })
      expect(gate('seekTo', 10, member())).toEqual({ do: 'blocked', notice: 'Only the host can seek in this room' })
    })

    it('blocks them the same during a personal pause', () => {
      expect(gate('next', 0, member({ personalPause: true }))).toEqual({ do: 'blocked', notice: 'Only the host can skip in this room' })
      expect(gate('seekTo', 10, member({ personalPause: true }))).toEqual({ do: 'blocked', notice: 'Only the host can seek in this room' })
    })
  })
})
