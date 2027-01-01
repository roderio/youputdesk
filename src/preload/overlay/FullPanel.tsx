/** Full screen's panel beside the lyrics: the queue (yours, or the room's), search with your playlists, or the room. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import type { UpNext } from '../../shared/room/adding'
import { playChoice, type PlayChoice } from '../../shared/room/gate'
import { findMember } from '../../shared/room/members'
import type { RoomView } from '../../shared/room/protocol'
import type { NewItem } from '../../shared/room/types'
import { parseOwnPlaylists, parsePlaylistPage, type Found, type ListedPlaylist, type ListedSong, type QueuedSong } from '../../shared/room/ytm'
import { addToOwnQueue } from '../own-queue'
import { playList, playQueued, playTarget, readQueue, removeQueued, watchQueue } from '../page'
import { getNote, signIn } from '../room'
import { addMyQueue, addPlaylist, addSong, playPicked } from '../room-adding'
import { gateCtx } from '../room-controls'
import { toast, updateSettings, useT, useUi, type FullPanel as Which } from '../store'
import { search } from '../search'
import { fetchOwnPlaylists, fetchPlaylistPage } from '../ytm-api'
import { Icon, type IconName } from './icons'
import { RoomPanel } from './RoomPanel'
import { Art, clock, RecentSongs, RoomQueue, songArt } from './songs'
import { Button } from './ui'

/** The longest queue shown; YouTube Music's own can run on for hundreds of its picks. */
const MAX_ROWS = 200
/** How long after the last letter a search goes out. */
const TYPING_MS = 350
/** How many songs a search shows before "Show more". */
const FEW_SONGS = 8

export function FullPanel({ panel }: { panel: Which }) {
  const t = useT()
  const title = panel === 'room' ? t.toolbar.panels.room : t.full[panel].title
  return (
    <aside class="full-panel" role="region" aria-label={title}>
      <h2>{title}</h2>
      {/* Keyed, so each one starts scrolled to the top. */}
      <div class="full-panel-body" key={panel}>
        {panel === 'queue' && <Queue />}
        {panel === 'search' && <Search />}
        {panel === 'room' && <RoomPanel full />}
      </div>
    </aside>
  )
}

/** A small button in a song's row; its name is a plain tooltip, which the edge of the list can't cut off. */
function RowButton({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return <button type="button" class="icon-btn" aria-label={label} title={label} onClick={onClick}><Icon name={icon} size={20} /></button>
}

function SongRow({ art, title, by, length, now, play, children }: {
  art: string
  title: string
  by: string
  length?: number | null
  now?: boolean
  /** Clicking the song itself plays it. */
  play?: { label: string; run: () => void }
  children?: ComponentChildren
}) {
  const song = (
    <>
      <Art src={art} />
      <span class="song-text">
        <span class="song-title" dir="auto">{title}</span>
        <span class="faint" dir="auto">{by}</span>
      </span>
    </>
  )
  return (
    <div class={`room-song ${now ? 'now' : ''}`}>
      {play ? <button type="button" class="song-main" aria-label={play.label} title={play.label} onClick={play.run}>{song}</button> : <span class="song-main">{song}</span>}
      {length ? <span class="length">{clock(length)}</span> : null}
      {children}
    </div>
  )
}

// --- Queue ---

function Queue() {
  const t = useT().full.queue
  const view = useUi((s) => s.room.view)
  const you = useUi((s) => s.room.you)
  const own = useUi((s) => s.room.away === 'own')
  const [mine, setMine] = useState(own)
  if (!view || !you) return <OwnQueue />
  return (
    <>
      <div class="which" role="group" aria-label={t.which}>
        <button type="button" aria-pressed={!mine} onClick={() => setMine(false)}>{t.rooms}</button>
        <button type="button" aria-pressed={mine} onClick={() => setMine(true)}>{t.yours}</button>
      </div>
      {!mine ? <TheRoomsQueue view={view} you={you} /> : own ? <OwnQueue /> : <KeptQueue />}
    </>
  )
}

/** The queue YouTube Music is playing from, kept in step with it. */
function OwnQueue() {
  const all = useT()
  const t = all.full.queue
  const videoId = useUi((s) => s.player?.videoId)
  const [queue, setQueue] = useState(readQueue)
  useEffect(() => {
    const read = () => setQueue(readQueue())
    read()
    return watchQueue(read)
  }, [videoId])
  const { now, next } = queue
  const tried = (ok: boolean) => {
    if (!ok) toast(t.gone, 'info')
  }
  if (!now && next.length === 0) return <p class="hint">{t.empty}</p>
  return (
    <>
      {now && <h3>{all.room.inRoom.nowPlaying}</h3>}
      {now && <SongRow now art={songArt(now.videoId)} title={now.title} by={now.artist} length={now.duration} />}
      <h3>{t.upNext(next.length)}</h3>
      {next.length === 0 && <p class="hint">{t.nothingAfter}</p>}
      {next.slice(0, MAX_ROWS).map((s: QueuedSong) => (
        <SongRow key={s.itemId || `${s.at}`} art={songArt(s.videoId)} title={s.title} by={s.artist} length={s.duration}
          play={{ label: all.full.search.playSong(s.title), run: () => tried(playQueued(s)) }}>
          {s.itemId && <RowButton icon="close" label={all.room.queue.remove(s.title)} onClick={() => tried(removeQueued(s.itemId))} />}
        </SongRow>
      ))}
    </>
  )
}

/** The person's own queue as it was when they joined: the room plays over it, so this is where its songs are added from. */
function KeptQueue() {
  const all = useT()
  const t = all.full.queue
  const withPicks = useUi((s) => s.settings.room.queueIncludesPicks)
  const known = useUi((s) => s.room.upNext)
  const [kept, setKept] = useState<UpNext | null>(null)
  useEffect(() => {
    void getNote<UpNext>('upnext').then(setKept)
  }, [known])
  const songs = kept ? [...kept.mine, ...(withPicks ? kept.picks : [])] : []
  return (
    <>
      {songs.length > 0 && <div class="full-actions"><Button primary icon="add" onClick={() => void addMyQueue()}>{t.addAll}</Button></div>}
      {kept && kept.picks.length > 0 && (
        <label class="room-check">
          <input type="checkbox" checked={withPicks} onChange={(e) => updateSettings('room', { queueIncludesPicks: e.currentTarget.checked })} />
          {all.room.add.includePicks}
        </label>
      )}
      {songs.length > 0 ? <h3>{t.saved(songs.length)}</h3> : <p class="hint">{all.room.add.queueEmpty}</p>}
      {songs.slice(0, MAX_ROWS).map((s, i) => (
        <SongRow key={i} art={songArt(s.videoId)} title={s.title} by={s.artist} length={s.duration}>
          <RowButton icon="add" label={all.room.queue.add(s.title)} onClick={() => void addSong(s.videoId, s)} />
        </SongRow>
      ))}
    </>
  )
}

function TheRoomsQueue({ view, you }: { view: RoomView; you: string }) {
  const all = useT()
  const t = all.room
  const now = view.playback.item
  const by = now && findMember(view, now.addedBy)
  return (
    <>
      <RecentSongs view={view} you={you} art />
      <h3>{t.inRoom.nowPlaying}</h3>
      {now
        ? <SongRow now art={songArt(now.videoId)} title={now.title} by={t.queue.byLine(now.artist, by ? by.name : '', !!by && now.addedBy === you)} length={now.duration} />
        : <p class="hint">{t.inRoom.nothingYet}</p>}
      <h3>{all.full.queue.upNext(view.queue.length)}</h3>
      <RoomQueue view={view} you={you} art />
    </>
  )
}

// --- Search ---

/** The last search, the open playlist and the person's playlists, so looking at the queue and coming back loses nothing. */
const kept: { query: string; found: { query: string; result: Found } | null; list: ListedPlaylist | null; own: ListedPlaylist[] | null } = {
  query: '', found: null, list: null, own: null,
}

function Search() {
  const t = useT().full.search
  const choice = useUi<PlayChoice>(() => playChoice(gateCtx()))
  const [query, setQuery] = useState(kept.query)
  const [list, setList] = useState(kept.list)
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => box.current?.select(), [])
  kept.query = query
  kept.list = list
  if (list) return <OpenPlaylist key={list.playlistId} list={list} choice={choice} back={() => setList(null)} />
  return (
    <>
      <label class="search-box">
        <Icon name="search" size={20} />
        <input ref={box} type="text" value={query} placeholder={t.placeholder} aria-label={t.label} maxLength={100} spellcheck={false}
          onInput={(e) => setQuery(e.currentTarget.value)} />
      </label>
      {query.trim() ? <Results query={query.trim()} choice={choice} open={setList} /> : <OwnPlaylists open={setList} />}
    </>
  )
}

function Results({ query, choice, open }: { query: string; choice: PlayChoice; open: (l: ListedPlaylist) => void }) {
  const t = useT().full.search
  const [found, setFound] = useState(kept.found)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [all, setAll] = useState(false)
  useEffect(() => {
    setFailed(false)
    if (kept.found?.query === query) return setFound(kept.found)
    // An answer to what was typed before must not replace a newer one.
    let stale = false
    const timer = setTimeout(async () => {
      const result = await search(query)
      if (stale) return
      kept.found = result && { query, result }
      setFound(kept.found)
      setFailed(!result)
      setAll(false)
    }, TYPING_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query, tries])
  if (failed) return <Failed retry={() => setTries(tries + 1)} />
  // The last results stay while the next ones load.
  if (!found) return <p class="hint" role="status">{t.loading}</p>
  const { songs, lists } = found.result
  if (songs.length + lists.length === 0) return <p class="hint" role="status">{t.none(found.query)}</p>
  return (
    <>
      {songs.length > 0 && <h3>{t.songs}</h3>}
      {songs.slice(0, all ? undefined : FEW_SONGS).map((s) => <FoundSong key={s.videoId} s={s} choice={choice} />)}
      {!all && songs.length > FEW_SONGS && <div class="full-actions"><Button onClick={() => setAll(true)}>{t.more}</Button></div>}
      {lists.length > 0 && <h3>{t.lists}</h3>}
      {lists.map((l) => <PlaylistRow key={l.playlistId} l={l} open={open} />)}
    </>
  )
}

/** A found song with its play and add buttons. `from`: the playlist it's in, which then plays on from it. */
function FoundSong({ s, choice, from }: { s: ListedSong; choice: PlayChoice; from?: string }) {
  const all = useT()
  const t = all.full.search
  const item: NewItem | undefined = s.duration ? { videoId: s.videoId, title: s.title, artist: s.artist, duration: s.duration } : undefined
  const local = () => (from ? playList(from, { videoId: s.videoId }) : playTarget({ videoId: s.videoId }))
  return (
    <SongRow art={songArt(s.videoId)} title={s.title} by={s.artist} length={s.duration}>
      <RowButton icon="play" label={choice === 'everyone' ? t.playForEveryone(s.title) : t.playSong(s.title)}
        onClick={() => playPicked({ videoId: s.videoId, item }, local)} />
      <RowButton icon="add" label={choice === 'local' ? t.add(s.title) : all.room.queue.add(s.title)}
        onClick={() => void (choice === 'local' ? addToOwnQueue(s) : addSong(s.videoId, item))} />
    </SongRow>
  )
}

function PlaylistRow({ l, open }: { l: ListedPlaylist; open: (l: ListedPlaylist) => void }) {
  const t = useT().full.search
  return <SongRow art={l.art} title={l.title} by={l.by} play={{ label: t.open(l.title), run: () => open(l) }} />
}

function Failed({ retry }: { retry: () => void }) {
  const t = useT()
  return (
    <>
      <p class="hint" role="alert">{t.full.search.failed}</p>
      <div class="full-actions"><Button icon="reset" onClick={retry}>{t.lyrics.tryAgain}</Button></div>
    </>
  )
}

function OwnPlaylists({ open }: { open: (l: ListedPlaylist) => void }) {
  const all = useT()
  const t = all.full.search
  const signedIn = useUi((s) => s.signedIn)
  const [lists, setLists] = useState(kept.own)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    if (signedIn !== true) return
    setFailed(false)
    void fetchOwnPlaylists().then((json) => {
      kept.own = parseOwnPlaylists(json) ?? kept.own
      setLists(kept.own)
      setFailed(!kept.own)
    })
  }, [signedIn, tries])
  return (
    <>
      <h3>{t.yourPlaylists}</h3>
      {signedIn === false ? (
        <>
          <p class="hint">{t.signIn}</p>
          <div class="full-actions"><Button primary onClick={signIn}>{all.room.panel.signIn}</Button></div>
        </>
      ) : failed ? <Failed retry={() => setTries(tries + 1)} />
        : !lists ? <p class="hint" role="status">{t.loading}</p>
          : lists.length === 0 ? <p class="hint">{t.noPlaylists}</p>
            : lists.map((l) => <PlaylistRow key={l.playlistId} l={l} open={open} />)}
    </>
  )
}

/** A playlist or album: its songs, and what to do with all of it. */
function OpenPlaylist({ list, choice, back }: { list: ListedPlaylist; choice: PlayChoice; back: () => void }) {
  const t = useT().full.search
  const [songs, setSongs] = useState<NewItem[]>([])
  const [more, setMore] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const top = useRef<HTMLButtonElement>(null)
  const load = async (continuation: string | null) => {
    setState('loading')
    const page = parsePlaylistPage(await fetchPlaylistPage(list.playlistId, continuation))
    if (!page) return setState('failed')
    setSongs((before) => [...before, ...page.items])
    setMore(page.continuation)
    setState('ready')
  }
  useEffect(() => {
    top.current?.focus()
    void load(null)
  }, [])
  const room = choice !== 'local'
  return (
    <>
      <div class="list-head">
        <button type="button" class="icon-btn" ref={top} aria-label={t.back} title={t.back} onClick={back}><Icon name="back" size={22} /></button>
        <span class="song-text">
          <span class="song-title" dir="auto">{list.title}</span>
          <span class="faint" dir="auto">{list.by}</span>
        </span>
      </div>
      <div class="full-actions">
        {room && <Button primary icon="add" onClick={() => void addPlaylist(list.playlistId, { again: false, title: list.title })}>{t.addToRoom}</Button>}
        {(!room || choice === 'own') && (
          <>
            <Button primary={!room} icon="play" onClick={() => playList(list.playlistId)}>{t.play}</Button>
            <Button icon="shuffle" onClick={() => playList(list.playlistId, { shuffle: true })}>{t.shuffle}</Button>
          </>
        )}
      </div>
      {songs.map((s, i) => <FoundSong key={i} s={s} choice={choice} from={list.playlistId} />)}
      {state === 'loading' && <p class="hint" role="status">{t.loading}</p>}
      {state === 'failed' && <Failed retry={() => void load(more)} />}
      {state === 'ready' && more && <div class="full-actions"><Button onClick={() => void load(more)}>{t.more}</Button></div>}
    </>
  )
}
