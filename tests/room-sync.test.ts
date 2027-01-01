import { describe, expect, it } from 'vitest'
import { join, newRoom, setMode } from '../src/shared/room/members'
import { adStart, loaded, playNow, seek } from '../src/shared/room/playback'
import { viewFor } from '../src/shared/room/protocol'
import { GIVE_UP_MS, IN_STEP, lagStep, pageStartBegins, startedOwn, syncStep, type Lag, type SyncLocal, type SyncOpts } from '../src/shared/room/sync'
import type { Result, Room } from '../src/shared/room/types'

const T = 1_000_000
const VID = 'vid1xxxxxxx'
const song = { videoId: VID, title: 'Song 1', artist: 'Band', duration: 200 }

const ok = (r: Result): Room => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`)
  return r.room
}

/** Host h and member s; song 1 started at T (seq 1), still holding for both to load. */
function started(): Room {
  let r = ok(setMode(newRoom('r1', { id: 'h', name: 'H' }, T), 'h', 'public'))
  r = ok(join(r, { id: 's', name: 'Sam' }, T))
  return ok(playNow(r, 'h', song, 'u1', T))
}

/** Song 1 playing from `position` seconds at time T, everyone loaded. */
function playingAt(position: number): Room {
  let r = started()
  for (const id of ['h', 's']) r = ok(loaded(r, id, r.playback.seq, T))
  return ok(seek(r, 'h', r.playback.seq, position, T))
}

const view = (r: Room) => viewFor(r, 's')
const opts = (o: Partial<SyncOpts> = {}): SyncOpts => ({ away: null, sittingOut: false, reported: { loaded: 1, ended: 0 }, ...o })
const local = (position: number, o: Partial<SyncLocal> = {}): SyncLocal => ({ videoId: VID, position, playing: true, ad: false, ...o })

describe('syncStep', () => {
  it('seeks only when off by more than 1.5 seconds', () => {
    const v = view(playingAt(60))
    expect(syncStep(local(61.4), v, T, opts())).toEqual({ do: 'none' })
    expect(syncStep(local(61.6), v, T, opts())).toEqual({ do: 'seek', position: 60 })
  })

  it('uses relay time, not the local clock', () => {
    const v = view(playingAt(60))
    // Two PCs whose clocks are 7 s apart see the same relay time once each adds its own offset.
    const relayNow = (localNow: number, offset: number) => localNow + offset
    const a = syncStep(local(0), v, relayNow(T + 10_000, 0), opts())
    const b = syncStep(local(0), v, relayNow(T + 3_000, 7_000), opts())
    expect(a).toEqual({ do: 'seek', position: 70 })
    expect(b).toEqual(a)
  })

  it('loads the room\'s song when YouTube Music autoplayed another', () => {
    const v = view(playingAt(60))
    expect(syncStep(local(3, { videoId: 'otherxxxxxx' }), v, T, opts())).toEqual({ do: 'load', videoId: VID })
    expect(syncStep(null, v, T, opts())).toEqual({ do: 'load', videoId: VID })
  })

  it('waits paused at 0:00 while the room holds for loading or ads', () => {
    // Holding for Sam to load: playing locally gets paused, then pulled back to the start.
    const loading = view(started())
    const reported = { loaded: 1, ended: 0 }
    expect(syncStep(local(0.4), loading, T + 1_000, opts({ reported }))).toEqual({ do: 'pause' })
    expect(syncStep(local(1.8, { playing: false }), loading, T + 1_000, opts({ reported }))).toEqual({ do: 'seek', position: 0 })
    expect(syncStep(local(0.4, { playing: false }), loading, T + 1_000, opts({ reported }))).toEqual({ do: 'none' })
    // Holding for someone else's ad.
    const ad = view(ok(adStart(playingAt(0), 'h', { timeLeft: 15, skippable: false, skippableIn: null }, T)))
    expect(syncStep(local(0.2), ad, T + 4_000, opts())).toEqual({ do: 'pause' })
  })

  it('does nothing during your own ad or a personal pause', () => {
    const v = view(playingAt(60))
    expect(syncStep(local(5, { ad: true, videoId: 'adxxxxxxxxx' }), v, T, opts())).toEqual({ do: 'none' })
    expect(syncStep(local(10, { playing: false }), v, T, opts({ away: 'paused' }))).toEqual({ do: 'none' })
    expect(syncStep(local(10, { videoId: 'otherxxxxxx' }), v, T, opts({ sittingOut: true }))).toEqual({ do: 'none' })
  })

  it('reports loaded once and ended once per song', () => {
    const r = started()
    const seq = r.playback.seq
    expect(syncStep(local(0, { playing: false }), view(r), T, opts({ reported: { loaded: 0, ended: 0 } }))).toEqual({ do: 'report', message: 'loaded' })
    expect(syncStep(local(0, { playing: false }), view(r), T, opts({ reported: { loaded: seq, ended: 0 } }))).toEqual({ do: 'none' })

    const end = view(playingAt(199.6))
    expect(syncStep(local(199.6), end, T, opts({ reported: { loaded: seq, ended: 0 } }))).toEqual({ do: 'report', message: 'ended' })
    expect(syncStep(local(199.6), end, T, opts({ reported: { loaded: seq, ended: seq } }))).toEqual({ do: 'none' })
  })

  it("still reports ended by the room's clock while sitting out or paused for yourself", () => {
    // If everyone sits a song out, someone still has to say it's over, or the room never moves on.
    const end = view(playingAt(199.6))
    const reported = { loaded: 1, ended: 0 }
    expect(syncStep(null, end, T, opts({ sittingOut: true, reported }))).toEqual({ do: 'report', message: 'ended' })
    expect(syncStep(local(50, { playing: false }), end, T, opts({ away: 'paused', reported }))).toEqual({ do: 'report', message: 'ended' })
    expect(syncStep(null, end, T, opts({ sittingOut: true, reported: { loaded: 1, ended: 1 } }))).toEqual({ do: 'none' })
  })

  it("doesn't hold up a new song for someone on a personal pause", () => {
    // They're away: say "loaded" so the room doesn't wait the full load hold for them on every song.
    const r = started()
    const away = opts({ away: 'paused', reported: { loaded: 0, ended: 0 } })
    expect(syncStep(local(80, { playing: false, videoId: 'otherxxxxxx' }), view(r), T, away)).toEqual({ do: 'report', message: 'loaded' })
    expect(syncStep(local(80, { playing: false }), view(r), T, opts({ away: 'paused', reported: { loaded: 1, ended: 0 } }))).toEqual({ do: 'none' })
  })

  it('away hands off the player but reports the end', () => {
    // Listening on your own: whatever your player does is yours, but the room still hears when its song is over.
    const mid = view(playingAt(60))
    const other = local(30, { videoId: 'otherxxxxxx' })
    expect(syncStep(other, mid, T, opts({ away: 'own' }))).toEqual({ do: 'none' })
    expect(syncStep(local(10, { playing: false }), mid, T, opts({ away: 'own' }))).toEqual({ do: 'none' })
    expect(syncStep(other, view(playingAt(199.6)), T, opts({ away: 'own' }))).toEqual({ do: 'report', message: 'ended' })
    expect(syncStep(other, view(started()), T, opts({ away: 'own', reported: { loaded: 0, ended: 0 } }))).toEqual({ do: 'report', message: 'loaded' })
  })

  it('does nothing in a silent room', () => {
    const r = ok(setMode(newRoom('r1', { id: 'h', name: 'H' }, T), 'h', 'public'))
    expect(syncStep(local(10), viewFor(r, 'h'), T, opts())).toEqual({ do: 'none' })
  })

  it('follows the room playing and pausing', () => {
    const playing = view(playingAt(60))
    expect(syncStep(local(60, { playing: false }), playing, T, opts())).toEqual({ do: 'play' })
    const paused = { ...playing, playback: { ...playing.playback, playing: false } }
    expect(syncStep(local(60), paused, T, opts())).toEqual({ do: 'pause' })
  })
})

describe('a player that can\'t keep up', () => {
  it('lets a player that is loading finish, since another jump throws away what it has loaded', () => {
    const v = view(playingAt(60))
    expect(syncStep(local(50, { buffering: true }), v, T, opts({ settling: true }))).toEqual({ do: 'none' })
    expect(syncStep(local(50), v, T, opts())).toEqual({ do: 'seek', position: 60 })
  })

  it('stops jumping once it has given up, and still plays and pauses with the room', () => {
    const v = view(playingAt(60))
    expect(syncStep(local(50), v, T, opts({ behind: true }))).toEqual({ do: 'none' })
    expect(syncStep(local(50, { playing: false }), v, T, opts({ behind: true }))).toEqual({ do: 'play' })
    const paused = { ...v, playback: { ...v.playback, playing: false } }
    expect(syncStep(local(50), paused, T, opts({ behind: true }))).toEqual({ do: 'pause' })
  })

  it('still changes song, and still says when the song is over, after giving up', () => {
    const v = view(playingAt(60))
    expect(syncStep(local(50, { videoId: 'otherxxxxxx' }), v, T, opts({ behind: true }))).toEqual({ do: 'load', videoId: VID })
    expect(syncStep(local(150), v, T + 140_000, opts({ behind: true }))).toEqual({ do: 'report', message: 'ended' })
  })
})

describe('lagStep', () => {
  const v = view(playingAt(60))
  /** Runs once a second for `seconds`, with the player at `at(room position)`. */
  const run = (from: Lag, seconds: number, at: (room: number) => SyncLocal, start = 0): Lag => {
    let lag = from
    for (let i = start; i <= start + seconds; i++) lag = lagStep(lag, at(60 + i), v, T + i * 1000)
    return lag
  }
  const S = GIVE_UP_MS / 1000

  it('gives up after a while of loading without getting back in step', () => {
    const loading = (room: number) => local(room - 1, { buffering: true })
    expect(run(IN_STEP, S - 1, loading).behind).toBe(false)
    expect(run(IN_STEP, S, loading).behind).toBe(true)
  })

  it('does not count a jump that lands right but is still loading as being back in step', () => {
    // What a slow connection looks like: each jump puts the clock on the room's moment, with nothing to play there.
    expect(run(IN_STEP, S, (room) => local(room, { buffering: true })).behind).toBe(true)
  })

  it('starts over when the player gets back in step before then', () => {
    const late = run(IN_STEP, S - 1, (room) => local(room - 5))
    const back = lagStep(late, local(60 + S), v, T + S * 1000)
    expect(back).toEqual({ ...IN_STEP, key: back.key })
  })

  it('stays given up while the player plays on behind the room', () => {
    const gone = run(IN_STEP, S, (room) => local(room - 5))
    expect(run(gone, 30, (room) => local(room - 20), S).behind).toBe(true)
  })

  it('tries again when the room pauses, seeks or changes song', () => {
    const gone = run(IN_STEP, S, (room) => local(room - 5))
    const moved = viewFor(ok(seek(playingAt(60), 'h', 1, 90, T + 20_000)), 's')
    expect(lagStep(gone, local(60), moved, T + 20_000).behind).toBe(false)
  })

  it('does not count time spent waiting: in an ad, held, or paused with the room', () => {
    expect(run(IN_STEP, S * 2, () => local(0, { ad: true })).behind).toBe(false)
    const held = view(started())
    let lag = IN_STEP
    for (let i = 0; i <= S * 2; i++) lag = lagStep(lag, local(0, { playing: false }), held, T)
    expect(lag.behind).toBe(false)
  })
})

describe('pageStartBegins', () => {
  const base = { clickAgoMs: 500, playerVideo: 'other111111' as string | null, roomVideo: VID, ad: false }

  it('starts when a recent click changed the song', () => {
    expect(pageStartBegins(base)).toBe(true)
  })

  it('starts while the clicked song is still loading and the player has nothing to show', () => {
    expect(pageStartBegins({ ...base, playerVideo: null })).toBe(true)
  })

  it('starts when an ad comes on after the click', () => {
    expect(pageStartBegins({ ...base, playerVideo: VID, ad: true })).toBe(true)
  })

  it('ignores a change with no recent click', () => {
    expect(pageStartBegins({ ...base, clickAgoMs: 4_001 })).toBe(false)
    expect(pageStartBegins({ ...base, playerVideo: null, clickAgoMs: 60_000 })).toBe(false)
  })

  it('ignores a click that left the room song playing', () => {
    expect(pageStartBegins({ ...base, playerVideo: VID })).toBe(false)
  })
})

describe('startedOwn', () => {
  const base = { away: 'paused' as const, prevVideo: VID, nowVideo: 'other-vid-1', roomVideo: VID }

  it('is true when you paused on your own and the player moved to another song', () => {
    expect(startedOwn(base)).toBe(true)
  })

  it('is false while the player stays where it was, even when the room has moved on', () => {
    expect(startedOwn({ ...base, nowVideo: VID, roomVideo: 'next-vid-xx' })).toBe(false)
  })

  it('is false when the player lands on the room song, or has nothing yet', () => {
    expect(startedOwn({ ...base, prevVideo: 'other-vid-1', nowVideo: VID })).toBe(false)
    expect(startedOwn({ ...base, nowVideo: null })).toBe(false)
  })

  it('is false unless you paused on your own', () => {
    expect(startedOwn({ ...base, away: null })).toBe(false)
    expect(startedOwn({ ...base, away: 'own' })).toBe(false)
  })
})
