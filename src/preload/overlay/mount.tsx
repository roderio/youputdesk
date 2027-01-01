/**
 * Mounts our UI into YouTube Music. Everything lives in closed shadow roots so YTM's CSS
 * can't touch it and ours can't leak into YTM. Two roots: the toolbar (inside YTM's top bar)
 * and the overlay (drawer, window, modals, banners) floating above the page.
 */
import { render } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { isRtl } from '../../shared/i18n'
import { SEL } from '../../shared/selectors'
import { registerClickThrough } from '../ads'
import { getState, setState, subscribe, useT, useUi, type Panel } from '../store'
import { accentOf } from '../theme'
import { AdBanner, Announcer, RoomBars, Toasts } from './Ambient'
import { EqPanel } from './EqPanel'
import { Icon } from './icons'
import { FullLyrics, LyricsPanel, LyricsTools, Wash } from './Lyrics'
import { CheatSheet, Privacy, SongPrompt, Welcome, WhatsNew } from './Modals'
import { SettingsPanel } from './SettingsPanel'
import { ShortcutsPanel } from './ShortcutsPanel'
import { StatsPanel } from './StatsPanel'
import { ThemesPanel } from './ThemesPanel'
import { RoomPanel } from './RoomPanel'
import { PANELS, Toolbar } from './Toolbar'
import { keepTypingInside } from './typing'
import { STYLES } from './styles'

const WINDOWED = PANELS.filter((p) => p.window)
const DOCKED = PANELS.filter((p) => !p.window)
const closePanel = (): void => setState({ panel: null, draftTheme: null })
const switchTo = (panel: Panel): void => setState({ panel, draftTheme: null })

/** Lyrics and the room, dropping down from the top bar beside the page. */
function Drawer() {
  const t = useT()
  const panel = useUi((s) => (DOCKED.some((p) => p.id === s.panel) ? s.panel : null))
  // Keep the last panel rendered while the drawer rolls back up.
  const shown = panel ?? lastPanel
  if (panel) lastPanel = panel
  return (
    <aside class={`drawer ${panel ? 'open' : ''}`} aria-hidden={!panel} inert={!panel}>
      {shown === 'lyrics' && <Wash />}
      <nav class="tabs" role="tablist">
        {DOCKED.map((p) => (
          <button type="button" role="tab" key={p.id} aria-selected={shown === p.id} class={`tab ${shown === p.id ? 'active' : ''}`}
            onClick={() => switchTo(p.id)}>
            {t.toolbar.panels[p.id]}
          </button>
        ))}
        <span class="spacer" />
        {shown === 'lyrics' && <LyricsTools />}
        <button type="button" class="icon-btn" aria-label={t.toolbar.closeLabel} data-tip={t.toolbar.closeTip} onClick={closePanel}>
          <Icon name="close" size={20} />
        </button>
      </nav>
      <div class="drawer-content">
        {shown === 'lyrics' && <LyricsPanel />}
        {shown === 'room' && <RoomPanel />}
      </div>
    </aside>
  )
}
let lastPanel: Panel | null = null

/** The panels with many options, in one window over the page with a list to switch between them. */
function PanelWindow({ panel }: { panel: Panel }) {
  const t = useT()
  const eqOn = useUi((s) => s.settings.eq.enabled)
  // A theme being edited shows on the page as it changes, so the window moves aside and the page stays clear.
  const preview = useUi((s) => s.panel === 'themes' && !!s.draftTheme)
  const box = useRef<HTMLDivElement>(null)
  // A slider dragged out of the window and let go outside it also ends in a click there; that mustn't close it.
  const pressedOutside = useRef(false)
  useEffect(() => {
    const before = document.activeElement
    box.current?.focus()
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])
  return (
    <div class={`window-backdrop ${preview ? 'preview' : ''}`}
      onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget }}
      onClick={(e) => { if (pressedOutside.current && e.target === e.currentTarget) closePanel() }}>
      <div ref={box} class="window" role="dialog" aria-modal={!preview} aria-label={t.toolbar.panels[panel]} tabIndex={-1}>
        <nav class="window-nav" role="tablist" aria-orientation="vertical">
          {WINDOWED.map((p) => (
            <button type="button" role="tab" key={p.id} aria-selected={panel === p.id} class={`window-tab ${panel === p.id ? 'active' : ''}`}
              onClick={() => switchTo(p.id)}>
              <Icon name={p.icon} size={20} />
              <span>{t.toolbar.panels[p.id]}</span>
              {p.id === 'eq' && eqOn && <span class="on-dot" role="img" aria-label={t.toolbar.eqOn} title={t.toolbar.eqOn} />}
            </button>
          ))}
        </nav>
        <div class="window-main">
          <header class="window-head">
            <h2>{t.toolbar.panels[panel]}</h2>
            <button type="button" class="icon-btn" aria-label={t.toolbar.closeLabel} title={t.toolbar.closeTip} onClick={closePanel}>
              <Icon name="close" size={20} />
            </button>
          </header>
          {/* Keyed, so each panel starts scrolled to the top. */}
          <div class="window-content" key={panel}>
            {panel === 'eq' && <EqPanel />}
            {panel === 'stats' && <StatsPanel />}
            {panel === 'themes' && <ThemesPanel />}
            {panel === 'shortcuts' && <ShortcutsPanel />}
            {panel === 'settings' && <SettingsPanel />}
          </div>
        </div>
      </div>
    </div>
  )
}

/** How long full-screen lyrics take to slide back down (`.full-lyrics.leaving`). */
const LEAVE_MS = 280

/** Whether something is still on screen: while it's open, and for `ms` after that so it can animate away. */
function useStays(open: boolean, ms: number): boolean {
  const [stays, setStays] = useState(open)
  useEffect(() => {
    if (open) {
      setStays(true)
      return
    }
    const id = setTimeout(() => setStays(false), ms)
    return () => clearTimeout(id)
  }, [open])
  return open || stays
}

function Overlay() {
  const windowed = useUi((s) => (WINDOWED.some((p) => p.id === s.panel) ? s.panel : null))
  const fullLyrics = useUi((s) => s.fullLyrics)
  const still = useUi((s) => s.settings.ui.performanceMode || s.settings.accessibility.reduceMotion)
  const fullStays = useStays(fullLyrics, still ? 0 : LEAVE_MS)
  const cheatSheet = useUi((s) => s.cheatSheet)
  const welcome = useUi((s) => s.welcome)
  const whatsNew = useUi((s) => s.whatsNew)
  const consented = useUi((s) => s.settings.privacy.consented)
  const songPrompt = useUi((s) => s.room.songPrompt)
  // Later ones are on top: full screen covers the page's panels, but not an ad's Skip or the room's notices. Keyed, so
  // they move instead of starting over.
  const notices = [<AdBanner key="ad" />, <RoomBars key="room" />]
  return (
    <>
      {!fullStays && notices}
      <Drawer key="drawer" />
      {windowed && <PanelWindow key="window" panel={windowed} />}
      {fullStays && <FullLyrics key="full" leaving={!fullLyrics} />}
      {fullStays && notices}
      {songPrompt && <SongPrompt key="prompt" target={songPrompt} />}
      {cheatSheet && <CheatSheet />}
      {consented ? welcome && <Welcome /> : <Privacy />}
      {consented && whatsNew && <WhatsNew />}
      <Toasts />
      <Announcer />
    </>
  )
}

/** Floating launcher used only if YTM's top bar can't be found (e.g. after a YTM redesign). */
function FallbackLauncher() {
  return (
    <div class="fallback-launcher">
      <Toolbar />
    </div>
  )
}

/** Our shadow roots, for the isolated-world debug handle (closed to YouTube's page scripts). */
export const shadowRoots: ShadowRoot[] = []

/** The host's inline style; sides that belong to YouTube Music's top bar get it in YouTube Music's direction. */
function makeRoot(tag: string, hostStyle: string, ytmSide?: { ltr: string; rtl: string; value: string }): ShadowRoot {
  const host = document.createElement(tag)
  host.setAttribute('style', hostStyle)
  const shadow = host.attachShadow({ mode: 'closed' })
  shadowRoots.push(shadow)
  keepTypingInside(shadow)
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(STYLES)
  shadow.adoptedStyleSheets = [sheet]
  // Theme accent, performance mode and accessibility options reach the shadow DOM through the host element.
  const sync = () => {
    const s = getState()
    host.style.setProperty('--accent', accentOf(s))
    host.classList.toggle('perf', s.settings.ui.performanceMode)
    host.classList.toggle('hc', s.settings.accessibility.highContrast)
    host.classList.toggle('rm', s.settings.accessibility.reduceMotion)
    host.lang = s.language
    host.dir = isRtl(s.language) ? 'rtl' : 'ltr'
  }
  sync()
  subscribe(sync)
  // The drawer sits on the side YouTube Music uses, which follows its own direction and not our language.
  const ytm = () => {
    const rtl = document.documentElement.dir === 'rtl'
    host.classList.toggle('ytm-rtl', rtl)
    if (ytmSide) {
      host.style.removeProperty(rtl ? ytmSide.ltr : ytmSide.rtl)
      host.style.setProperty(rtl ? ytmSide.rtl : ytmSide.ltr, ytmSide.value)
    }
  }
  ytm()
  new MutationObserver(ytm).observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] })
  return shadow
}

export function mountOverlay(): void {
  const overlay = makeRoot('youputdesk-overlay', 'position:fixed;inset:0;z-index:2147483000;pointer-events:none;display:block')
  document.documentElement.append(overlay.host)
  render(<Overlay />, overlay)

  registerClickThrough((on) => overlay.host.classList.toggle('click-through', on))

  const toolbar = makeRoot('youputdesk-toolbar', 'display:flex;align-items:center', { ltr: 'margin-right', rtl: 'margin-left', value: '8px' })
  render(<Toolbar />, toolbar)

  const fallback = makeRoot('youputdesk-fallback', 'position:fixed;top:12px;z-index:2147483001;display:none', { ltr: 'right', rtl: 'left', value: '180px' })
  document.documentElement.append(fallback.host)
  render(<FallbackLauncher />, fallback)

  // YTM re-renders its top bar on navigation; put the toolbar back whenever it disappears.
  const started = Date.now()
  const place = () => {
    const nav = document.querySelector(SEL.navRight)
    if (nav && toolbar.host.parentElement !== nav) nav.prepend(toolbar.host)
    // Give YTM a few seconds to build its top bar before falling back to a floating toolbar.
    const useFallback = !nav && Date.now() - started > 6000
    ;(fallback.host as HTMLElement).style.display = useFallback ? 'block' : 'none'
  }
  place()
  setInterval(place, 1500)
}
