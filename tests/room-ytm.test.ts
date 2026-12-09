import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parsePlaylistPage, parseSong, parseUpNext, type UpNextRow } from '../src/shared/room/ytm'
import { parseClientMessage } from '../src/shared/room/protocol'

/** Saved, trimmed responses from YouTube Music's data API, signed out. */
const fixture = (name: string): any => JSON.parse(readFileSync(`tests/fixtures/ytm/${name}`, 'utf8'))
const shelfOf = (page: any) => page.contents.twoColumnBrowseResultsRenderer.secondaryContents.sectionListRenderer.contents[0].musicPlaylistShelfRenderer

describe('parsePlaylistPage', () => {
  it("reads a playlist's first page: name, songs, and the token for the next page", () => {
    const page = fixture('playlist-page.json')
    const r = parsePlaylistPage(page)
    expect(r).not.toBeNull()
    expect(r!.title).toBe('Top 100 Songs of 2025 - Billboard Hot 100 - Top Hits 2025')
    expect(r!.items).toEqual([
      { videoId: 'u2ah9tWTkmk', title: 'Ordinary', artist: 'Alex Warren', duration: 187 },
      { videoId: 'sNY_2TEmzho', title: 'luther', artist: 'Kendrick Lamar & SZA', duration: 312 },
      { videoId: 'kPa7bsKwL-c', title: 'Die With A Smile', artist: 'Lady Gaga & Bruno Mars', duration: 253 },
    ])
    // The shelf's own token, not the section list's (that one is for related playlists).
    const token = shelfOf(page).contents.at(-1).continuationItemRenderer.continuationEndpoint.continuationCommand.token
    expect(r!.continuation).toBe(token)
  })

  it('skips a song with no videoId (unavailable) and one with no length', () => {
    const titles = parsePlaylistPage(fixture('playlist-page.json'))!.items.map((i) => i.title)
    expect(titles).not.toContain('NOKIA (Official Music Video)')
    expect(titles).not.toContain('A Bar Song (Tipsy)')
  })

  it('reads a continuation page, with no token once the playlist ends', () => {
    expect(parsePlaylistPage(fixture('playlist-continuation.json'))).toEqual({
      title: null,
      items: [
        { videoId: 'b7pE8AG1jjE', title: 'Ribs', artist: 'Lorde', duration: 259 },
        { videoId: 'Ga8vFYYC9cY', title: 'PARTYNEXTDOOR & DRAKE - GIMME A HUG (Official Lyric Video)', artist: 'Drake', duration: 193 },
      ],
      continuation: null,
    })
  })

  it('reads an album looked up by its OLAK5uy_ playlist ID', () => {
    expect(parsePlaylistPage(fixture('album.json'))).toEqual({
      title: null,
      items: [
        { videoId: '_VM8gB6Ywfc', title: 'Come Together (2019 Mix)', artist: 'The Beatles', duration: 261 },
        { videoId: 'Fx8dhhni-qA', title: 'Something (2019 Mix)', artist: 'The Beatles', duration: 183 },
        { videoId: 'J-DRvbY9KhQ', title: "Maxwell's Silver Hammer (2019 Mix)", artist: 'The Beatles', duration: 208 },
      ],
      continuation: null,
    })
  })

  it("reads the older continuation shape and the header of the user's own playlist", () => {
    const page = fixture('playlist-page.json')
    const shelf = shelfOf(page)
    const older = {
      continuationContents: {
        musicPlaylistShelfContinuation: { contents: shelf.contents.slice(0, 2), continuations: [{ nextContinuationData: { continuation: 'tok-2' } }] },
      },
    }
    const r = parsePlaylistPage(older)!
    expect(r.items.map((i) => i.videoId)).toEqual(['u2ah9tWTkmk', 'sNY_2TEmzho'])
    expect(r.continuation).toBe('tok-2')

    const tab = page.contents.twoColumnBrowseResultsRenderer.tabs[0].tabRenderer.content.sectionListRenderer
    const header = tab.contents[0].musicResponsiveHeaderRenderer
    tab.contents[0] = { musicEditablePlaylistDetailHeaderRenderer: { header: { musicResponsiveHeaderRenderer: { ...header, title: { runs: [{ text: 'My mix' }] } } } } }
    expect(parsePlaylistPage(page)!.title).toBe('My mix')
  })

  it('trims titles and artists, cuts long ones to fit, and skips songs with no title', () => {
    const page = fixture('playlist-page.json')
    const rows = shelfOf(page).contents.map((c: any) => c.musicResponsiveListItemRenderer)
    rows[0].flexColumns[0].musicResponsiveListItemFlexColumnRenderer.text.runs[0].text = '  Ordinary  '
    rows[1].flexColumns[0].musicResponsiveListItemFlexColumnRenderer.text.runs[0].text = 'x'.repeat(300)
    rows[1].flexColumns[1].musicResponsiveListItemFlexColumnRenderer.text.runs = [{ text: 'y'.repeat(300) }]
    rows[4].flexColumns[0].musicResponsiveListItemFlexColumnRenderer.text.runs[0].text = '   '
    const items = parsePlaylistPage(page)!.items
    expect(items.map((i) => i.title.length)).toEqual([8, 200])
    expect(items[0].title).toBe('Ordinary')
    expect(items[1].artist.length).toBe(200)
  })

  it('makes songs the room accepts', () => {
    for (const name of ['playlist-page.json', 'playlist-continuation.json', 'album.json']) {
      const items = parsePlaylistPage(fixture(name))!.items
      const m = parseClientMessage(JSON.stringify({ t: 'addMany', items }))
      expect(m).toEqual({ t: 'addMany', items })
    }
  })

  it('is null when the first page has rows but none of them parse', () => {
    const page = fixture('playlist-page.json')
    shelfOf(page).contents = [{ musicResponsiveListItemRenderer: {} }, { musicResponsiveListItemRenderer: {} }]
    expect(parsePlaylistPage(page)).toBeNull()
  })

  it('still reads an empty playlist as no songs', () => {
    const page = fixture('playlist-page.json')
    shelfOf(page).contents = []
    expect(parsePlaylistPage(page)?.items).toEqual([])
  })

  it("returns null for a response it doesn't recognise", () => {
    for (const odd of [null, undefined, 'x', 42, [], {}, { contents: {} }, { contents: { twoColumnBrowseResultsRenderer: {} } }, { onResponseReceivedActions: 'x' }]) {
      expect(parsePlaylistPage(odd)).toBeNull()
    }
  })

  it('skips odd entries without throwing', () => {
    const page = fixture('playlist-page.json')
    shelfOf(page).contents.unshift(null, 7, { musicResponsiveListItemRenderer: { flexColumns: 'x', fixedColumns: [null] } }, { musicResponsiveListItemRenderer: null })
    expect(parsePlaylistPage(page)!.items).toHaveLength(3)
  })
})

describe('parseSong', () => {
  it("reads a song's title, artist and length", () => {
    expect(parseSong(fixture('song.json'))).toEqual({ videoId: '_VM8gB6Ywfc', title: 'Come Together (2019 Mix)', artist: 'The Beatles', duration: 260 })
  })

  it('returns null for a live stream or a song with no length', () => {
    const song = fixture('song.json')
    expect(parseSong({ ...song, videoDetails: { ...song.videoDetails, lengthSeconds: '0' } })).toBeNull()
    expect(parseSong({ ...song, videoDetails: { ...song.videoDetails, isLive: true } })).toBeNull()
    expect(parseSong({ ...song, videoDetails: { ...song.videoDetails, lengthSeconds: undefined } })).toBeNull()
  })

  it("returns null for a response it doesn't recognise", () => {
    for (const odd of [null, undefined, 'x', 42, [], {}, { videoDetails: null }, { videoDetails: { videoId: 'short' } }]) {
      expect(parseSong(odd)).toBeNull()
    }
  })
})

describe('parseUpNext', () => {
  const row = (n: number, extra: Partial<UpNextRow> = {}): UpNextRow => ({
    videoId: `vid${n}`.padEnd(11, 'x'), title: `Song ${n}`, byline: ['Band', ' • ', 'Album'], length: '3:0' + n, selected: false, automix: false, ...extra,
  })
  const song = (n: number) => ({ videoId: `vid${n}`.padEnd(11, 'x'), title: `Song ${n}`, artist: 'Band', duration: 180 + n })

  it("keeps what comes after the song that's playing, your songs apart from YouTube Music's picks", () => {
    const rows = [row(1), row(2, { selected: true }), row(3), row(4), row(5, { automix: true }), row(6, { automix: true })]
    expect(parseUpNext(rows)).toEqual({ mine: [song(3), song(4)], picks: [song(5), song(6)] })
  })

  it('takes the whole list when nothing is playing, and skips rows it cannot use', () => {
    const rows = [row(1), row(2, { videoId: 'bad' }), row(3, { length: '' }), row(4, { title: '  ' }), row(5, { automix: true })]
    expect(parseUpNext(rows)).toEqual({ mine: [song(1)], picks: [song(5)] })
  })

  it('has only picks left while one of them is playing', () => {
    const rows = [row(1), row(2, { automix: true, selected: true }), row(3, { automix: true })]
    expect(parseUpNext(rows)).toEqual({ mine: [], picks: [song(3)] })
  })
})
