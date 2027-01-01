import { describe, expect, it } from 'vitest'
import { gate, playChoice, type GateCtx } from '../src/shared/room/gate'

/** In a room, song (seq 4, 200 s long) playing at 60 s. */
const ctx = (o: Partial<GateCtx> = {}): GateCtx => ({
  inRoom: true, canControl: true, canSkip: true, away: null, hasSong: true, seq: 4, playing: true, position: 60, duration: 200, repeat: 'off',
  ...o,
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
      expect(gate('playPause', 0, ctx({ away: 'paused' }))).toEqual({ do: 'backToRoom' })
    })
  })

  describe('without control', () => {
    const member = (o: Partial<GateCtx> = {}) => ctx({ canControl: false, canSkip: false, ...o })

    it('play/pause pauses only you, and the next press takes you back', () => {
      expect(gate('playPause', 0, member())).toEqual({ do: 'personalPause' })
      expect(gate('playPause', 0, member({ away: 'paused' }))).toEqual({ do: 'backToRoom' })
      // A paused room is no different: it's still yours to step out of.
      expect(gate('playPause', 0, member({ playing: false }))).toEqual({ do: 'personalPause' })
    })

    it('blocks skipping, going back and seeking, saying why', () => {
      expect(gate('next', 0, member())).toEqual({ do: 'blocked', notice: 'Only the host and officers can skip in this room' })
      expect(gate('previous', 0, member())).toEqual({ do: 'blocked', notice: 'Only the host can go back in this room' })
      expect(gate('seekBy', 10, member())).toEqual({ do: 'blocked', notice: 'Only the host can seek in this room' })
      expect(gate('seekTo', 10, member())).toEqual({ do: 'blocked', notice: 'Only the host can seek in this room' })
    })

    it('officers skip directly', () => {
      // An officer can skip but not play, pause or seek for the room.
      const officer = member({ canSkip: true })
      expect(gate('next', 0, officer)).toEqual({ do: 'room', message: { t: 'skip', seq: 4 } })
      expect(gate('previous', 0, officer)).toEqual({ do: 'blocked', notice: 'Only the host can go back in this room' })
      expect(gate('playPause', 0, officer)).toEqual({ do: 'personalPause' })
    })

    it('shuffle and repeat need control', () => {
      expect(gate('shuffle', 0, member())).toEqual({ do: 'blocked', notice: 'Only the host can shuffle in this room' })
      expect(gate('repeat', 0, member())).toEqual({ do: 'blocked', notice: 'Only the host can change repeat in this room' })
      expect(gate('shuffle', 0, member({ canSkip: true }))).toMatchObject({ do: 'blocked' })
      expect(gate('shuffle', 0, ctx())).toEqual({ do: 'room', message: { t: 'shuffle' } })
      // Repeat steps the way YouTube Music's button does: off, queue, one, off.
      expect(gate('repeat', 0, ctx())).toEqual({ do: 'room', message: { t: 'setRepeat', mode: 'queue' } })
      expect(gate('repeat', 0, ctx({ repeat: 'queue' }))).toEqual({ do: 'room', message: { t: 'setRepeat', mode: 'one' } })
      expect(gate('repeat', 0, ctx({ repeat: 'one' }))).toEqual({ do: 'room', message: { t: 'setRepeat', mode: 'off' } })
    })
  })

  it('away controls stay local', () => {
    const all = ['playPause', 'next', 'previous', 'seekBy', 'seekTo', 'shuffle', 'repeat'] as const
    // On your own, the player bar and media keys are yours, with or without control.
    for (const cmd of all) {
      expect(gate(cmd, 10, ctx({ away: 'own' }))).toEqual({ do: 'local' })
      expect(gate(cmd, 10, ctx({ away: 'own', canControl: false, canSkip: false }))).toEqual({ do: 'local' })
    }
    // Paused on your own: Play catches you up; the rest is still yours.
    expect(gate('playPause', 0, ctx({ away: 'paused', canControl: false }))).toEqual({ do: 'backToRoom' })
    for (const cmd of all.slice(1)) expect(gate(cmd, 10, ctx({ away: 'paused', canControl: false }))).toEqual({ do: 'local' })
  })
})

describe('playChoice: playing a song from search or a playlist in full screen', () => {
  const room = { inRoom: true, away: null, canControl: false, hasSong: true } as const

  it('just plays outside a room', () => {
    expect(playChoice({ ...room, inRoom: false })).toBe('local')
  })

  it('plays only for you while you are on your own', () => {
    expect(playChoice({ ...room, away: 'own', canControl: true })).toBe('own')
    expect(playChoice({ ...room, away: 'paused' })).toBe('own')
  })

  it('plays for everyone when you have control, and asks when you do not', () => {
    expect(playChoice({ ...room, canControl: true })).toBe('everyone')
    expect(playChoice(room)).toBe('ask')
  })

  it('starts a silent room by adding the song, which anyone may do', () => {
    expect(playChoice({ ...room, hasSong: false })).toBe('add')
  })
})
