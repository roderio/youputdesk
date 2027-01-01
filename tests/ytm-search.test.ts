import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { mergeFound, parseOwnPlaylists, parseQueue, parseSearch, queueEntries, type QueueRow } from '../src/shared/room/ytm'

/** Saved, trimmed answers from YouTube Music's search, signed out (2027-01-02). */
const fixture = (name: string): any => JSON.parse(readFileSync(`tests/fixtures/ytm/${name}`, 'utf8'))

describe('parseSearch', () => {
  it('reads the songs-only search: artists, no album, and the length', () => {
    const r = parseSearch(fixture('search-songs-only.json'), true)!
    expect(r.songs.slice(0, 3)).toEqual([
      { videoId: 'khnokW3Mw24', title: 'Instant Crush (feat. Julian Casablancas)', artist: 'Daft Punk & Julian Casablancas', duration: 338 },
      { videoId: 'qe8Q7mjxjig', title: 'Veridis Quo', artist: 'Daft Punk', duration: 346 },
      { videoId: '4D7u5KF7SP8', title: 'Get Lucky (feat. Pharrell Williams and Nile Rodgers)', artist: 'Daft Punk, Pharrell Williams & Nile Rodgers', duration: 370 },
    ])
    expect(r.top).toBeNull()
    expect(r.lists).toEqual([])
  })

  it("puts the top result's song on top, and reads the rows under it", () => {
    const r = parseSearch(fixture('search-song.json'))!
    expect(r.top).toEqual({ videoId: 'X-Xxqt6Xdio', title: 'Clair de Lune (Studio Version)', artist: 'Johann Debussy', duration: 312 })
    // These rows carry no "Song" or "Video" label in front of the artist.
    expect(r.songs[1]).toEqual({ videoId: 'WNcsUNKlAKw', title: 'Debussy - Clair de Lune', artist: 'Rousseau', duration: 314 })
  })

  it('leaves the length out when YouTube Music gives none', () => {
    const r = parseSearch(fixture('search-song.json'))!
    expect(r.songs.find((s) => s.videoId === '_QT4S1uehRY')).toEqual({
      videoId: '_QT4S1uehRY', title: 'Suite Bergamasque: Clair de Lune, No. 3', artist: 'Isao Tomita & Claude Debussy', duration: null,
    })
  })

  it("names the artist for songs under an artist's card, which don't say", () => {
    const r = parseSearch(fixture('search-artist.json'))!
    expect(r.top).toBeNull()
    expect(r.songs[0]).toEqual({ videoId: 'khnokW3Mw24', title: 'Instant Crush (feat. Julian Casablancas)', artist: 'Daft Punk', duration: 338 })
  })

  it('reads albums and playlists, and leaves out artists, profiles and podcasts', () => {
    const r = parseSearch(fixture('search-artist.json'))!
    expect(r.lists.map((l) => [l.playlistId, l.title, l.by])).toEqual([
      ['OLAK5uy_kNhM2yaBTOVwrcZJepB1C9P3-n5_Sfy5c', 'Random Access Memories', 'Album • Daft Punk • 2013'],
      ['PLqmMe-kkl4c3OAYDkBdoPPctCyRAsNe1f', 'Daft Punk Essentials', 'Playlist • Ilan Maury • 10K views'],
      ['PL5A-FXHBxgj3Gfluaje-MuhXC5iBsZF5w', 'Daft Punk Greatest Hits', 'Playlist • Brandon G • 86K views'],
      ['OLAK5uy_lZs1ZBcx2GTV40slrwsnYzn9dgissazZg', 'Beautiful Piano Music', 'EP • Background Piano, Soft Background Piano & Relaxing Piano • 2023'],
    ])
    expect(r.lists.every((l) => l.art.startsWith('https://'))).toBe(true)
    // A podcast episode has a video ID but isn't a song.
    expect(r.songs.map((s) => s.videoId)).not.toContain('wI0fGT0JVqg')
  })

  it('reads a playlist shown as the top result', () => {
    const r = parseSearch(fixture('search-list.json'))!
    expect(r.lists[0]).toMatchObject({ playlistId: 'RDCLAK5uy_ldooV6iHaoPy6VKyVuHDq0DT4lh-3tRqQ', title: 'Gentle Piano' })
    expect(r.songs).toHaveLength(2)
  })

  it('is null for an answer it does not recognise, and empty for one with no results', () => {
    for (const bad of [null, 'x', {}, { contents: {} }]) expect(parseSearch(bad)).toBeNull()
    const none = { contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents: [] } } } }] } } }
    expect(parseSearch(none)).toEqual({ top: null, songs: [], lists: [] })
  })
})

describe('mergeFound', () => {
  const s = (videoId: string) => ({ videoId, title: videoId, artist: '', duration: null })
  const l = { playlistId: 'PL1', title: 'L', by: '', art: '' }

  it('puts the top song first, then the songs, then everything else, each once', () => {
    const everything = { top: s('b'), songs: [s('b'), s('v'), s('a')], lists: [l] }
    const songs = { top: null, songs: [s('a'), s('b'), s('c')], lists: [] }
    const r = mergeFound(everything, songs)!
    expect(r.songs.map((x) => x.videoId)).toEqual(['b', 'a', 'c', 'v'])
    expect(r.lists).toEqual([l])
  })

  it('works with one of the two answers missing, and is null without both', () => {
    const one = { top: null, songs: [s('a')], lists: [] }
    expect(mergeFound(null, one)!.songs).toHaveLength(1)
    expect(mergeFound(one, null)!.songs).toHaveLength(1)
    expect(mergeFound(null, null)).toBeNull()
  })
})

describe('parseOwnPlaylists', () => {
  it('reads the playlists and leaves out the "New playlist" tile', () => {
    const r = parseOwnPlaylists(fixture('own-playlists.json'))!
    expect(r).toHaveLength(2)
    expect(r[0]).toEqual({
      playlistId: 'RDCLAK5uy_mSa1Tjtr3LhAb-hm5wd74gSBEaYoNQ9Dc', title: 'The Hit List', by: 'Al Shami, Elyanna, Tame Impala, LISA', art: expect.stringMatching(/^https:/),
    })
  })

  it('is null for an answer it does not recognise', () => {
    for (const bad of [null, {}, []]) expect(parseOwnPlaylists(bad)).toBeNull()
  })
})

describe('parseQueue', () => {
  const row = (n: number, more: Partial<QueueRow> = {}): QueueRow => ({
    videoId: `vid${n}`.padEnd(11, 'x'), title: `Song ${n}`, byline: ['Band', ' • ', 'Album'], length: '3:07', selected: false, automix: false, itemId: String(n), ...more,
  })

  it('splits the queue into the song that is playing and what comes after it', () => {
    const q = parseQueue([row(0), row(1, { selected: true }), row(2), row(3, { automix: true })])
    expect(q.now).toEqual({ at: 1, itemId: '1', videoId: 'vid1xxxxxxx', title: 'Song 1', artist: 'Band', duration: 187 })
    expect(q.next.map((s) => [s.at, s.itemId])).toEqual([[2, '2'], [3, '3']])
  })

  it('keeps songs without a length: they still play', () => {
    const q = parseQueue([row(0, { selected: true }), row(1, { length: '' })])
    expect(q.next[0]).toMatchObject({ at: 1, duration: null })
  })

  it('has nothing playing in an empty queue, and lists everything when no row is marked', () => {
    expect(parseQueue([])).toEqual({ now: null, next: [] })
    expect(parseQueue([row(0), row(1)]).next).toHaveLength(2)
  })
})

describe('queueEntries', () => {
  it('takes the entries as they are, and is null without any', () => {
    const entry = { playlistPanelVideoRenderer: { videoId: 'vid1xxxxxxx' } }
    expect(queueEntries({ queueDatas: [{ content: entry }, {}] })).toEqual([entry])
    for (const none of [null, {}, { queueDatas: [] }, { queueDatas: [{}] }]) expect(queueEntries(none)).toBeNull()
  })
})
