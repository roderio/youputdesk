import { ipcRenderer } from 'electron'
import { Fragment } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { IPC, type LyricsQuery, type LyricsResult, type PlayerState, type UnisonLyrics } from '../../shared/ipc'
import { parseLrc } from '../../shared/lrc'
import { stripTimestamps } from '../../shared/lyrics-match'
import type { RoomView } from '../../shared/room/protocol'
import { clockOffset, fillAt, lineIndexAt, lrcToRich, lyricsScrollTop, withBreaks, wordIndexAt, type RichLine, type RichLyrics, type RichWord } from '../../shared/rich'
import { SEL } from '../../shared/selectors'
import { parseTtml, xmlParser } from '../../shared/ttml'
import { needsUnisonQuestion } from '../../shared/settings'
import { creditName } from '../../shared/unison'
import { runAction } from '../actions'
import { songTime, videoElement } from '../page'
import { getState, openFullScreen, setState, toggleFullPanel, updateSettings, useT, useUi, type FullPanel as Which } from '../store'
import { FullPanel } from './FullPanel'
import { Icon, type IconName } from './icons'
import { clock } from './songs'
import { Button, fill, IconButton } from './ui'

type Status = 'idle' | 'loading' | 'rich' | 'plain' | 'instrumental' | 'none' | 'error'
type Credit = UnisonLyrics['credit'] | 'lrclib' | null

interface Loaded {
  status: Status
  /** Synced lyrics, line- or word-timed. */
  rich: RichLyrics | null
  plain: string
  /** Lyrics are from another version of the song, so they're shown unsynced. */
  otherVersion: boolean
  credit: Credit
}

const EMPTY: Loaded = { status: 'idle', rich: null, plain: '', otherVersion: false, credit: null }

let parser: DOMParser | null = null
/** One parser (and one Trusted Types policy) per page. */
const ttmlParser = (): DOMParser =>
  (parser ??= xmlParser((window as unknown as { trustedTypes?: Parameters<typeof xmlParser>[0] }).trustedTypes))

/** What to draw for a result, or null when Unison's TTML can't be read (then LRCLIB's lyrics are asked for). */
function toLoaded(r: LyricsResult | null): Loaded | null {
  if (!r) return { ...EMPTY, status: 'none' }
  if (r.source === 'lrclib') {
    const base = { ...EMPTY, credit: 'lrclib' as const, otherVersion: !!r.otherVersion }
    if (r.instrumental) return { ...base, status: 'instrumental' }
    const lines = r.synced ? parseLrc(r.synced) : []
    if (lines.length) return { ...base, status: 'rich', rich: withBreaks(lrcToRich(lines)), plain: r.plain ?? '' }
    if (r.plain) return { ...base, status: 'plain', plain: r.plain }
    return { ...EMPTY, status: 'none' }
  }
  const base = { ...EMPTY, credit: r.credit }
  if (r.format === 'ttml') {
    const rich = parseTtml(r.text, ttmlParser())
    return rich ? { ...base, status: 'rich', rich: withBreaks(rich) } : null
  }
  if (r.format === 'lrc') {
    const lines = parseLrc(r.text)
    if (lines.length) return { ...base, status: 'rich', rich: withBreaks(lrcToRich(lines)) }
    return { ...base, status: 'plain', plain: stripTimestamps(r.text) }
  }
  return { ...base, status: 'plain', plain: r.text }
}

/**
 * Lyrics for the current song, fetched once per track (main saves them on disk). Waits until
 * YTM reports the song's title, artist and length: looking up with half-loaded details finds
 * nothing, or worse, a different song with the same name. `fresh` asks the lyrics services again instead of using
 * saved lyrics.
 */
function useLyrics(player: PlayerState | null, fresh: boolean): Loaded & { retry: () => void } {
  const [loaded, setLoaded] = useState<Loaded>(EMPTY)
  const [attempt, setAttempt] = useState(0)
  const ready = !!player && !player.ad && !!player.title && !!player.artist && player.duration > 0
  const key = ready ? player.videoId : ''

  useEffect(() => {
    if (!key || !player) {
      setLoaded(EMPTY)
      return
    }
    let cancelled = false
    setLoaded({ ...EMPTY, status: 'loading' })
    const query: LyricsQuery = {
      videoId: player.videoId, title: player.title, artist: player.artist, album: player.album, duration: player.duration,
      refresh: fresh || attempt > 0,
    }
    const get = (q: LyricsQuery): Promise<LyricsResult | null> => ipcRenderer.invoke(IPC.lyricsGet, q)
    get(query)
      // Unison lyrics we can't read: fall back to LRCLIB's for this song.
      .then((r) => (cancelled ? null : toLoaded(r) ?? get({ ...query, exclude: 'unison' }).then((again) => toLoaded(again) ?? { ...EMPTY, status: 'none' as const })))
      .then((l) => !cancelled && l && setLoaded(l))
      .catch(() => !cancelled && setLoaded({ ...EMPTY, status: 'error' }))
    return () => {
      cancelled = true
    }
  }, [key, attempt])

  return { ...loaded, retry: () => setAttempt((a) => a + 1) }
}

interface Active {
  line: number
  /** Last word of the current line that has started, -1 before the first. */
  word: number
  /** The word being sung right now, or -1 between words. */
  cur: number
  bgWord: number
  bgCur: number
}
const NONE: Active = { line: -1, word: -1, cur: -1, bgWord: -1, bgCur: -1 }

/** Show each line a touch early so it's on screen as it's sung. Words fill as they're sung, so they get less. */
const LINE_AHEAD_S = 0.25
const WORD_AHEAD_S = 0.1
/** How often the video's clock is checked against the player's. */
const CLOCK_CHECK_MS = 500
/** After scrolling the lyrics by hand, how long until they go back to the line being sung. */
const BROWSE_MS = 4000
/** Full screen hides the mouse and the buttons after this long without moving it. */
const IDLE_MS = 3000

function wordState(line: RichLine | undefined, t: number): [number, number] {
  if (!line || line.words.length === 0) return [-1, -1]
  const w = wordIndexAt(line, t)
  return [w, w >= 0 && t < line.words[w].end ? w : -1]
}

interface Scroller {
  current: HTMLElement | null
}

/**
 * The current line and word, following the <video> clock every frame while the lyrics are on screen. How far the word
 * (or the wait) has got changes every frame, so that is written straight to its element (`.fill`) instead of rendered.
 */
function useActive(rich: RichLyrics | null, box: Scroller, hidden: boolean, still: boolean): Active {
  const [active, setActive] = useState<Active>(NONE)
  // Performance mode and Reduce motion turn a whole word at a time; only the bar of a wait still fills.
  const filling = useRef('')
  filling.current = still ? 'i.fill' : '.fill'
  useEffect(() => {
    if (hidden) return
    if (!rich || rich.lines.length === 0) {
      setActive(NONE)
      return
    }
    const ahead = rich.wordTimed ? WORD_AHEAD_S : LINE_AHEAD_S
    let frame = 0
    let last = ''
    let offset = 0
    let checked = -Infinity
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const video = videoElement()
      if (!video || document.hidden) return
      const now = performance.now()
      if (now - checked > CLOCK_CHECK_MS && !video.seeking) {
        checked = now
        offset = clockOffset(songTime(), video.currentTime)
      }
      const t = video.currentTime + offset + ahead
      const line = lineIndexAt(rich.lines, t)
      const [word, cur] = wordState(rich.lines[line], t)
      const [bgWord, bgCur] = wordState(rich.lines[line]?.background, t)
      const key = `${line}|${word}|${cur}|${bgWord}|${bgCur}`
      if (key !== last) {
        last = key
        setActive({ line, word, cur, bgWord, bgCur })
      }
      const filled = box.current?.querySelectorAll<HTMLElement>(filling.current) ?? []
      for (const el of filled) {
        el.style.setProperty('--p', fillAt(Number(el.dataset.b), Number(el.dataset.e), t).toFixed(3))
      }
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [rich, hidden])
  return active
}

function openYtmLyrics(): void {
  // YTM's player page has its own (unsynced) lyrics tab: Up next, Lyrics, Related…
  const tab = document.querySelectorAll<HTMLElement>(SEL.playerPageTabs)[1]
  tab?.click()
  setState({ panel: null, fullLyrics: false })
}

/** A line's words, with the syllables of one word kept together so a word never breaks across lines. */
function Words({ words, sung, cur }: { words: RichWord[]; sung: number; cur: number }) {
  const groups: [RichWord, number][][] = []
  let group: [RichWord, number][] = []
  words.forEach((w, j) => {
    group.push([w, j])
    if (!w.joinNext) {
      groups.push(group)
      group = []
    }
  })
  if (group.length) groups.push(group)
  return (
    <>
      {groups.map((g, gi) => (
        <Fragment key={gi}>
          {gi > 0 && ' '}
          <span class="wg">
            {g.map(([w, j]) => (
              <span key={j} class={`w${j <= sung ? ' sung' : ''}${j === cur ? ' fill' : ''}`} data-b={w.begin} data-e={w.end}>{w.text}</span>
            ))}
          </span>
        </Fragment>
      ))}
    </>
  )
}

const RTL_TEXT = /[\u0590-\u08ff]/

/** A line with its background vocals, or a long wait, which runs the way the `next` line reads. Lines further from the one being sung are fainter. */
function Line({ line, next, i, active, tip }: { line: RichLine; next?: RichLine; i: number; active: Active; tip: string }) {
  const away = i - active.line
  const cls = ['ln', away === 0 ? 'now' : away < 0 ? 'past' : away <= 2 ? `d${away}` : '', line.side === 'right' ? 'right' : ''].filter(Boolean).join(' ')
  if (line.gap) {
    return (
      <div data-i={i} dir={RTL_TEXT.test(next?.text ?? '') ? 'rtl' : 'ltr'} class={`${cls} gap`} aria-hidden="true">
        <i class={away === 0 ? 'fill' : ''} data-b={line.begin} data-e={line.end} />
      </div>
    )
  }
  const text = (l: RichLine, sung: number, cur: number) =>
    l.words.length ? <Words words={l.words} sung={away === 0 ? sung : -1} cur={away === 0 ? cur : -1} /> : l.text
  return (
    <div data-i={i} dir="auto" class={cls} onClick={() => runAction('seekTo', line.begin)} title={tip}>
      <p>{text(line, active.word, active.cur)}</p>
      {line.background && <p class="bg">{text(line.background, active.bgWord, active.bgCur)}</p>}
    </div>
  )
}

/** The credit Unison's licence asks for: Unison and the person who submitted the lyrics, both linked. */
function CreditLine({ credit }: { credit: Credit }) {
  const t = useT()
  if (!credit) return null
  if (credit === 'lrclib') return <p class="credit">{t.lyrics.credit.lrclib}</p>
  const name = creditName(credit.submitterName)
  const open = (kind: 'song' | 'curator', id: string) => ipcRenderer.send(IPC.openLyricsCredit, { kind, id })
  const unison = <button type="button" class="link" onClick={() => open('song', credit.videoId)}>Unison</button>
  if (!name) return <p class="credit">{fill(t.lyrics.credit.unison, { unison })}</p>
  const who = credit.submitterKeyId
    ? <button type="button" class="link" onClick={() => open('curator', credit.submitterKeyId)}>{name}</button>
    : name
  return <p class="credit">{fill(t.lyrics.credit.unisonBy, { unison, name: who })}</p>
}

function LyricsBody({ big, fresh }: { big?: boolean; fresh: boolean }) {
  const t = useT()
  const online = useUi((s) => s.settings.privacy.consented && s.settings.privacy.onlineLyrics)
  const player = useUi((s) => s.player)
  const scale = useUi((s) => s.settings.lyrics.fontScale)
  const still = useUi((s) => s.settings.ui.performanceMode || s.settings.accessibility.reduceMotion)
  const { status, rich, plain, otherVersion, credit, retry } = useLyrics(player, fresh)
  // The panel stays rendered after it closes; its lyrics stop following the song until it opens again.
  const hidden = useUi((s) => !big && s.panel !== 'lyrics')
  const scroller = useRef<HTMLDivElement>(null)
  const active = useActive(status === 'rich' ? rich : null, scroller, hidden, still)

  // The first time they're shown, the lyrics are simply at the line; only after that do they glide.
  const placed = useRef(false)
  const follow = () => {
    const box = scroller.current
    const el = box?.querySelector<HTMLElement>(`[data-i="${active.line}"]`)
    if (!box || (!el && active.line >= 0)) return
    box.scrollTo({
      top: lyricsScrollTop({ line: active.line, top: el?.offsetTop ?? 0, box: box.clientHeight }),
      behavior: still || !placed.current ? 'auto' : 'smooth',
    })
    if (el) placed.current = true
  }
  const followNow = useRef(follow)
  followNow.current = follow
  // Scrolled by hand: new lines don't pull the lyrics away while you read, and they come back when you stop.
  const [browsing, setBrowsing] = useState(false)
  const timer = useRef(0)
  const stopBrowsing = () => {
    clearTimeout(timer.current)
    setBrowsing(false)
    followNow.current()
  }
  const browse = () => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(stopBrowsing, BROWSE_MS)
    setBrowsing(true)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (hidden) placed.current = false
  }, [hidden])
  useEffect(() => {
    if (!browsing) follow()
  }, [active.line, scale])
  // A panel opening beside them, or a resized window, moves every line: the lyrics are at theirs again at once.
  const isBrowsing = useRef(browsing)
  isBrowsing.current = browsing
  useEffect(() => {
    const box = scroller.current
    if (!rich || !box) return
    const resized = new ResizeObserver(() => {
      if (isBrowsing.current) return
      placed.current = false
      followNow.current()
    })
    resized.observe(box)
    return () => resized.disconnect()
  }, [rich])

  if (player?.ad) return <div class="lyrics-empty"><Icon name="info" size={28} /><p>{t.lyrics.adWait}</p></div>
  if (!player) return <div class="lyrics-empty"><Icon name="note" size={28} /><p>{t.lyrics.playSong}</p></div>
  if (status === 'idle' || status === 'loading') {
    return (
      <div class="lyrics-skeleton" aria-label={t.lyrics.loading}>
        {[72, 55, 80, 64, 48, 70].map((w, i) => <span key={i} style={{ width: `${w}%` }} />)}
      </div>
    )
  }
  if (status === 'instrumental') return <div class="lyrics-empty"><Icon name="note" size={28} /><p>{t.lyrics.instrumental}</p></div>
  if (status === 'none' && !online) {
    return (
      <div class="lyrics-empty">
        <Icon name="lyrics" size={28} />
        <p>{t.lyrics.offline}</p>
        <div class="actions">
          <Button onClick={() => {
            updateSettings('privacy', { onlineLyrics: true, unison: true, unisonAsked: true })
            retry()
          }}>{t.lyrics.turnOn}</Button>
          <Button onClick={openYtmLyrics}>{t.lyrics.ytmLyrics}</Button>
        </div>
      </div>
    )
  }
  if (status === 'none' || status === 'error' || (status === 'rich' && !rich)) {
    return (
      <div class="lyrics-empty">
        <Icon name="lyrics" size={28} />
        <p>{status === 'error' ? t.lyrics.unreachable : t.lyrics.notFound}</p>
        <div class="actions">
          <Button icon="reset" onClick={retry}>{t.lyrics.tryAgain}</Button>
          <Button onClick={openYtmLyrics}>{t.lyrics.ytmLyrics}</Button>
        </div>
      </div>
    )
  }

  // px and vw, not rem: YTM shrinks the root font size, which would make rem text tiny.
  const size = status === 'plain' ? (big ? '26px' : '18px') : big ? 'var(--full-size)' : '26px'
  const fontSize = `calc(${size} * ${scale})`
  // Full screen has no footer, so the credit sits right under the last line, clear of the faded bottom edge.
  const footer = big ? null : <CreditLine credit={credit} />
  if (status === 'plain') {
    return (
      <>
        <div class="lyrics plain" style={{ fontSize }} ref={scroller}>
          <p class="lyrics-note">
            {otherVersion ? t.lyrics.notSyncedOtherVersion : t.lyrics.notSynced}
          </p>
          {plain.split('\n').map((l, i) => <p key={i} dir="auto">{l || ' '}</p>)}
          {big && <CreditLine credit={credit} />}
        </div>
        {footer}
      </>
    )
  }
  return (
    <>
      <div class={`lyrics synced ${browsing ? 'browsing' : ''}`} style={{ fontSize }} ref={scroller}
        onWheel={browse} onTouchMove={browse} onClick={stopBrowsing}>
        {rich!.lines.map((l, i) => <Line key={i} line={l} next={rich!.lines[i + 1]} i={i} active={active} tip={t.lyrics.jumpHere} />)}
        {big && <CreditLine credit={credit} />}
        <div class="lyrics-pad" />
      </div>
      <div class={`back-wrap ${browsing ? 'show' : ''}`} inert={!browsing}>
        <button type="button" class="back-to-line" onClick={stopBrowsing}>{t.lyrics.backToLine}</button>
      </div>
      {footer}
    </>
  )
}

/**
 * Asked once, over the lyrics: Unison is part of online lyrics the user agreed to before it existed. Lyrics keep
 * loading from LRCLIB underneath until they answer.
 */
function UnisonQuestion() {
  const t = useT()
  const ask = useUi((s) => needsUnisonQuestion(s.settings))
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (ask) card.current?.querySelector<HTMLButtonElement>('button')?.focus()
  }, [ask])
  if (!ask) return null
  return (
    <div class="ask-wrap">
      <div class="ask-card" role="dialog" aria-label={t.lyrics.unisonQuestion.title} ref={card}>
        <h3>{t.lyrics.unisonQuestion.title}</h3>
        <p>{t.lyrics.unisonQuestion.text}</p>
        <div class="actions">
          <Button primary onClick={() => updateSettings('privacy', { unison: true, unisonAsked: true })}>{t.lyrics.unisonQuestion.turnOn}</Button>
          <Button onClick={() => updateSettings('privacy', { unisonAsked: true })}>{t.lyrics.unisonQuestion.notNow}</Button>
        </div>
      </div>
    </div>
  )
}

/**
 * The song's lyrics. They remount (a new key) for a new song, when Unison is switched on or off, which looks the song
 * up again with the new setting, and on Reload, which also asks the lyrics services again. Reload is for the song it
 * was pressed on; the next one uses its saved lyrics as usual.
 */
function Lyrics({ big }: { big?: boolean }) {
  const videoId = useUi((s) => s.player?.videoId)
  const unison = useUi((s) => s.settings.privacy.unison && s.settings.privacy.onlineLyrics)
  const times = useUi((s) => (s.lyricsReload && s.lyricsReload.videoId === s.player?.videoId ? s.lyricsReload.times : 0))
  return <div class="lyrics-area"><LyricsBody key={`${videoId}|${unison}|${times}`} big={big} fresh={times > 0} /></div>
}

function reload(): void {
  const { player, lyricsReload: last } = getState()
  if (player) setState({ lyricsReload: { videoId: player.videoId, times: last?.videoId === player.videoId ? last.times + 1 : 1 } })
}

function TextSize() {
  const t = useT()
  const scale = useUi((s) => s.settings.lyrics.fontScale)
  const [open, setOpen] = useState(false)
  return (
    <span class="text-size" onFocusOut={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false) }}>
      <button type="button" class="icon-btn" aria-label={t.lyrics.textSize} data-tip={open ? undefined : t.lyrics.textSize} aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <Icon name="textSize" size={18} />
      </button>
      {open && (
        <span class="text-size-pop">
          <Icon name="textSize" size={13} />
          <input type="range" min={0.8} max={1.6} step={0.1} value={scale} aria-label={t.lyrics.textSize}
            onInput={(e) => updateSettings('lyrics', { fontScale: Number(e.currentTarget.value) })} />
          <Icon name="textSize" size={20} />
        </span>
      )}
    </span>
  )
}

/** The buttons for the lyrics, in the panel's top row and in the corner of full screen. */
export function LyricsTools({ full }: { full?: boolean }) {
  const t = useT()
  const playing = useUi((s) => !!s.player)
  return (
    <>
      {playing && <IconButton icon="reset" size={18} label={t.lyrics.reload} onClick={reload} />}
      <TextSize />
      {!full && <IconButton icon="fullscreen" label={t.lyrics.fullScreen} onClick={openFullScreen} />}
    </>
  )
}

/** The song's cover, blurred and darkened, behind the lyrics. Performance mode and High contrast keep a plain background. */
export function Wash() {
  const art = useUi((s) => (s.settings.ui.performanceMode || s.settings.accessibility.highContrast || s.player?.ad ? '' : s.player?.artwork ?? ''))
  return <div class="wash" aria-hidden="true">{art && <div style={{ backgroundImage: `url("${art}")` }} />}</div>
}

export function LyricsPanel() {
  return (
    <div class="panel-body lyrics-panel">
      <Lyrics />
      <UnisonQuestion />
    </div>
  )
}

function SeekBar() {
  const t = useT()
  const duration = useUi((s) => (s.player && !s.player.ad ? s.player.duration : 0))
  const position = useUi((s) => s.player?.position ?? 0)
  /** Where the handle is while it's dragged; the song jumps when it's let go. */
  const [drag, setDrag] = useState<number | null>(null)
  const at = Math.min(duration, drag ?? position)
  return (
    <div class="seek" dir="ltr">
      <input type="range" min={0} max={Math.max(1, Math.floor(duration))} step={1} value={at} disabled={!duration}
        style={{ '--at': duration ? at / duration : 0 }} aria-label={t.mini.seek} aria-valuetext={clock(at)}
        onInput={(e) => setDrag(Number(e.currentTarget.value))}
        onChange={(e) => {
          runAction('seekTo', Number(e.currentTarget.value))
          setDrag(null)
        }} />
      <div class="seek-times"><span>{clock(at)}</span><span>{clock(duration)}</span></div>
    </div>
  )
}

const PANEL_ICONS: { [id in Which]: IconName } = { queue: 'queue', search: 'search', room: 'people' }

/** One of full screen's buttons for the panel beside the lyrics; pressing it again closes the panel. */
function PanelButton({ id }: { id: Which }) {
  const t = useT()
  const open = useUi((s) => s.fullPanel === id)
  const label = id === 'room' ? t.toolbar.panels.room : t.full[id].title
  return (
    <button type="button" class={`icon-btn ${open ? 'open' : ''}`} data-panel={id} aria-label={label} data-tip={label} aria-expanded={open} onClick={() => toggleFullPanel(id)}>
      <Icon name={PANEL_ICONS[id]} size={22} />
    </button>
  )
}

/** Shuffle and repeat show the room's while following it: then those are what the song plays by. */
const ROOM_REPEAT: { [mode in RoomView['repeat']]: PlayerState['repeat'] } = { off: 'none', queue: 'all', one: 'one' }
function ShuffleButton() {
  const t = useT()
  const on = useUi((s) => (!s.room.view || !!s.room.away) && s.player?.shuffle === true)
  return <IconButton icon="shuffle" size={22} active={on} label={t.mini.shuffle} onClick={() => runAction('shuffle')} />
}
function RepeatButton() {
  const t = useT()
  const mode = useUi((s) => (s.room.view && !s.room.away ? ROOM_REPEAT[s.room.view.repeat] : s.player?.repeat ?? 'none'))
  return (
    <IconButton icon={mode === 'one' ? 'repeatOne' : 'repeat'} size={22} active={mode !== 'none'} label={t.mini.repeat[mode === 'none' ? 'off' : mode]}
      onClick={() => runAction('repeat')} />
  )
}

/** Full screen: the cover and the controls, the lyrics, and a panel beside them when one is open. `leaving` while it slides back down. */
export function FullLyrics({ leaving }: { leaving: boolean }) {
  const t = useT()
  const song = useUi((s) => (s.player && !s.player.ad ? s.player : null))
  const playing = useUi((s) => !!s.player?.playing)
  const panel = useUi((s) => s.fullPanel)
  const tools = useRef<HTMLDivElement>(null)
  const [idle, setIdle] = useState(false)
  const timer = useRef(0)
  const wake = () => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setIdle(true), IDLE_MS)
    setIdle(false)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    wake()
    if (!panel) return
    return () => {
      // Closed from inside (Escape): the keyboard goes back to the button that opened it.
      const root = tools.current?.getRootNode()
      if (root instanceof ShadowRoot && !root.activeElement) tools.current?.querySelector<HTMLElement>(`[data-panel=${panel}]`)?.focus()
    }
  }, [panel])
  return (
    <div class={`full-lyrics ${leaving ? 'leaving' : ''} ${panel ? 'with-panel' : idle ? 'idle' : ''}`} role="dialog" aria-label={t.lyrics.fullScreen} inert={leaving}
      onPointerMove={wake} onPointerDown={wake} onKeyDown={wake}>
      <Wash />
      <div class="full-side">
        {song?.artwork ? <img class="full-cover" src={song.artwork} alt="" /> : <div class="full-cover"><Icon name="note" size={48} /></div>}
        <div class="full-song">
          <div class="full-title" dir="auto">{song ? song.title : t.lyrics.nothingPlaying}</div>
          <div class="full-artist" dir="auto">{song?.artist}</div>
        </div>
        <SeekBar />
        <div class="full-controls quiet" dir="ltr">
          <ShuffleButton />
          <IconButton icon="previous" size={26} label={t.mini.previous} onClick={() => runAction('previous')} />
          <IconButton icon={playing ? 'pause' : 'play'} size={30} class="main" label={t.lyrics.playPause} onClick={() => runAction('playPause')} />
          <IconButton icon="next" size={26} label={t.lyrics.next} onClick={() => runAction('next')} />
          <RepeatButton />
        </div>
      </div>
      <Lyrics big />
      {panel && <FullPanel panel={panel} />}
      <div class="full-tools quiet" ref={tools}>
        <PanelButton id="queue" />
        <PanelButton id="search" />
        <PanelButton id="room" />
        <LyricsTools full />
        <IconButton icon="close" label={t.toolbar.closeLabel} onClick={() => setState({ fullLyrics: false })} />
      </div>
      <UnisonQuestion />
    </div>
  )
}
