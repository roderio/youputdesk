/** The toolbar in YouTube Music's top bar: lyrics, the room, and the gear, which opens the window with everything else. */
import { ACTIONS, prettyAccelerator, type ActionId } from '../../shared/shortcuts'
import { openPanel, setState, useT, useUi, type Panel } from '../store'
import { Icon, type IconName } from './icons'

/** Panels with many options open in a window (`window`). Lyrics and the room stay beside the page, to use while browsing. */
export const PANELS: { id: Panel; icon: IconName; action: ActionId; window?: true }[] = [
  { id: 'eq', icon: 'eq', action: 'openEqualizer', window: true },
  { id: 'lyrics', icon: 'lyrics', action: 'openLyrics' },
  { id: 'room', icon: 'people', action: 'openRoom' },
  { id: 'stats', icon: 'stats', action: 'openStats', window: true },
  { id: 'themes', icon: 'palette', action: 'openThemes', window: true },
  { id: 'shortcuts', icon: 'keyboard', action: 'openShortcuts', window: true },
  { id: 'settings', icon: 'settings', action: 'openSettings', window: true },
]

const BUTTONS = PANELS.filter((p) => !p.window || p.id === 'settings')

export function Toolbar() {
  const t = useT()
  const panel = useUi((s) => s.panel)
  const bindings = useUi((s) => s.settings.shortcuts)
  const windowOpen = PANELS.some((p) => p.window && p.id === panel)
  return (
    <div class="toolbar" role="toolbar" aria-label={t.toolbar.label}>
      {BUTTONS.map((p) => {
        // The gear stands for the whole window, whichever panel it shows.
        const open = p.window ? windowOpen : panel === p.id
        const label = t.toolbar.panels[p.id]
        const keys = prettyAccelerator(bindings[p.action]?.accelerator ?? ACTIONS[p.action].accelerator).join('+')
        return (
          <button type="button" key={p.id} class={`tb-btn ${open ? 'active' : ''}`} aria-label={label}
            data-tip={keys ? t.toolbar.tip(label, keys) : label} onClick={() => (open ? setState({ panel: null, draftTheme: null }) : openPanel(p.id))}>
            <Icon name={p.icon} size={22} />
          </button>
        )
      })}
    </div>
  )
}
