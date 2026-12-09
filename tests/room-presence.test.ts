import { describe, expect, it } from 'vitest'
import { inviteUrl } from '../src/shared/room/links'
import { presenceButtons, presenceSong, presenceVisible } from '../src/shared/room/presence'

const ROOM = 'I0BK8Iz_RMLKwNYJAKkO4Q'
const listen = { label: 'Listen on YouTube Music', url: 'https://music.youtube.com/watch?v=dQw4w9WgXcQ' }

describe('presenceButtons', () => {
  it('outside a room: only Listen on YouTube Music', () => {
    expect(presenceButtons(null, 'dQw4w9WgXcQ')).toEqual([listen])
  })

  it('invite-only room: no Join button', () => {
    expect(presenceButtons({ roomId: ROOM, mode: 'invite' }, 'dQw4w9WgXcQ')).toEqual([listen])
  })

  it('accepted-users room: Join room first, then Listen', () => {
    expect(presenceButtons({ roomId: ROOM, mode: 'accepted' }, 'dQw4w9WgXcQ')).toEqual([
      { label: 'Join room', url: inviteUrl(ROOM) },
      listen,
    ])
  })

  it('public room: Join room first, then Listen', () => {
    expect(presenceButtons({ roomId: ROOM, mode: 'public' }, 'dQw4w9WgXcQ')).toEqual([
      { label: 'Join room', url: inviteUrl(ROOM) },
      listen,
    ])
  })
})

describe('presenceVisible', () => {
  const base = { playing: true, ad: false, showWhenPaused: false, inRoom: false }

  it('outside a room: shown while playing', () => {
    expect(presenceVisible(base)).toBe(true)
  })

  it('outside a room: hidden while paused unless showWhenPaused', () => {
    expect(presenceVisible({ ...base, playing: false })).toBe(false)
    expect(presenceVisible({ ...base, playing: false, showWhenPaused: true })).toBe(true)
  })

  it('outside a room: hidden during an ad, even with showWhenPaused', () => {
    expect(presenceVisible({ ...base, ad: true })).toBe(false)
    expect(presenceVisible({ ...base, ad: true, playing: false, showWhenPaused: true })).toBe(false)
  })

  it('in a room: stays up through pauses and ads', () => {
    expect(presenceVisible({ ...base, inRoom: true, playing: false })).toBe(true)
    expect(presenceVisible({ ...base, inRoom: true, ad: true })).toBe(true)
    expect(presenceVisible({ ...base, inRoom: true, ad: true, playing: false })).toBe(true)
  })
})

describe('presenceSong', () => {
  const player = {
    videoId: 'kJQP7kiw5Fk', title: 'Despacito', artist: 'Luis Fonsi', album: 'Vida', artwork: 'https://x/cover.jpg',
    playing: true, ad: false, position: 42, duration: 282,
  }
  const item = { uid: 'u1', videoId: 'dQw4w9WgXcQ', title: 'Never Gonna Give You Up', artist: 'Rick Astley', duration: 213, addedBy: 'm1' }

  it('outside a room: the player song, or nothing during an ad', () => {
    expect(presenceSong(player, null)).toMatchObject({ videoId: 'kJQP7kiw5Fk', playing: true, position: 42, waiting: false })
    expect(presenceSong({ ...player, ad: true }, null)).toBeNull()
    expect(presenceSong(null, null)).toBeNull()
  })

  it('in a room: the player song while no ad plays', () => {
    expect(presenceSong(player, { item })).toMatchObject({ videoId: 'kJQP7kiw5Fk', album: 'Vida', waiting: false })
  })

  it("in a room during an ad: the room's song, standing still and marked waiting", () => {
    expect(presenceSong({ ...player, ad: true, videoId: 'AdAdAdAdAd1', title: 'Some ad' }, { item })).toEqual({
      videoId: 'dQw4w9WgXcQ', title: 'Never Gonna Give You Up', artist: 'Rick Astley', album: '', artwork: '',
      playing: false, position: 0, duration: 0, waiting: true,
    })
  })

  it("in a room before the player has a song: the room's song, not waiting", () => {
    expect(presenceSong(null, { item })).toMatchObject({ videoId: 'dQw4w9WgXcQ', playing: false, waiting: false })
  })

  it('in a room with no room song during an ad: nothing', () => {
    expect(presenceSong({ ...player, ad: true }, { item: null })).toBeNull()
  })
})

describe('listening on your own', () => {
  const player = {
    videoId: 'kJQP7kiw5Fk', title: 'Despacito', artist: 'Luis Fonsi', album: 'Vida', artwork: 'https://x/cover.jpg',
    playing: true, ad: false, position: 42, duration: 282,
  }
  const item = { uid: 'u1', videoId: 'dQw4w9WgXcQ', title: 'Never Gonna Give You Up', artist: 'Rick Astley', duration: 213, addedBy: 'm1' }

  it('a solo member shows their own song and keeps Join room', () => {
    expect(presenceSong(player, { item, solo: true })).toMatchObject({ videoId: 'kJQP7kiw5Fk', title: 'Despacito', waiting: false })
    // Their own ad isn't the room waiting: nothing new to show (the status they had stays up).
    expect(presenceSong({ ...player, ad: true }, { item, solo: true })).toBeNull()
    expect(presenceButtons({ roomId: ROOM, mode: 'public' }, player.videoId)[0]).toEqual({ label: 'Join room', url: inviteUrl(ROOM) })
    expect(presenceVisible({ playing: false, ad: true, showWhenPaused: false, inRoom: true })).toBe(true)
  })
})
