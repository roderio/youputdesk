/**
 * Mounts our UI into YouTube Music. Everything lives in closed shadow roots so YTM's CSS
 * can't touch it and ours can't leak into YTM. Two roots: the toolbar (inside YTM's top bar)
 * and the overlay (drawer, modals, banners) floating above the page.
 */
import { render } from 'preact'
import { isRtl } from '../../shared/i18n'
import { SEL } from '../../shared/selectors'
import { registerClickThrough } from '../ads'
import { getState, setState, subscribe, useT, useUi } from '../store'
import { accentOf } from '../theme'
import { AdBanner, Announcer, RoomBars, Toasts } from './Ambient'
import { EqPanel } from './EqPanel'
import { Icon } from './icons'
import { FullLyrics, LyricsPanel } from './Lyrics'
import { CheatSheet, Privacy, SongPrompt, Welcome, WhatsNew } from './Modals'
import { SettingsPanel } from './SettingsPanel'
import { ShortcutsPanel } from './ShortcutsPanel'
import { ThemesPanel } from './ThemesPanel'
import { RoomPanel } from './RoomPanel'
import { PANELS, Toolbar } from './Toolbar'
import { keepTypingInside } from './typing'
import { STYLES } from './styles'

function Drawer() {
  const t = useT()
  const panel = useUi((s) => s.panel)
  // Keep the last panel rendered while the drawer slides out.
  const shown = panel ?? lastPanel
  if (panel) lastPanel = panel
  return (
    <aside class={`drawer ${panel ? 'open' : ''}`} aria-hidden={!panel} inert={!panel}>
      <nav class="tabs" role="tablist">
        {PANELS.map((p) => (
          <button type="button" role="tab" key={p.id} aria-selected={shown === p.id} class={`tab ${shown === p.id ? 'active' : ''}`}
            onClick={() => setState({ panel: p.id, draftTheme: null })}>
            <Icon name={p.icon} size={18} />
            <span>{t.toolbar.panels[p.id]}</span>
          </button>
        ))}
        <button type="button" class="tab close" aria-label={t.toolbar.closeLabel} data-tip={t.toolbar.closeTip} onClick={() => setState({ panel: null, draftTheme: null })}>
          <Icon name="close" size={18} />
        </button>
      </nav>
      <div class="drawer-content">
        {shown === 'eq' && <EqPanel />}
        {shown === 'lyrics' && <LyricsPanel />}
        {shown === 'room' && <RoomPanel />}
        {shown === 'themes' && <ThemesPanel />}
        {shown === 'shortcuts' && <ShortcutsPanel />}
        {shown === 'settings' && <SettingsPanel />}
      </div>
    </aside>
  )
}
let lastPanel: ReturnType<typeof getState>['panel'] = null

function Overlay() {
  const fullLyrics = useUi((s) => s.fullLyrics)
  const cheatSheet = useUi((s) => s.cheatSheet)
  const welcome = useUi((s) => s.welcome)
  const whatsNew = useUi((s) => s.whatsNew)
  const consented = useUi((s) => s.settings.privacy.consented)
  const songPrompt = useUi((s) => s.room.songPrompt)
  return (
    <>
      <AdBanner />
      <RoomBars />
      <Drawer />
      {songPrompt && <SongPrompt target={songPrompt} />}
      {fullLyrics && <FullLyrics />}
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
