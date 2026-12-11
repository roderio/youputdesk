/** The toolbar in YouTube Music's top bar: one button per feature, always visible. */
import { ACTIONS, prettyAccelerator, type ActionId } from '../../shared/shortcuts'
import { openPanel, useT, useUi, type Panel } from '../store'
import { Icon, type IconName } from './icons'

export const PANELS: { id: Panel; icon: IconName; action: ActionId }[] = [
  { id: 'eq', icon: 'eq', action: 'openEqualizer' },
  { id: 'lyrics', icon: 'lyrics', action: 'openLyrics' },
  { id: 'room', icon: 'people', action: 'openRoom' },
  { id: 'themes', icon: 'palette', action: 'openThemes' },
  { id: 'shortcuts', icon: 'keyboard', action: 'openShortcuts' },
  { id: 'settings', icon: 'settings', action: 'openSettings' },
]

export function Toolbar() {
  const t = useT()
  const panel = useUi((s) => s.panel)
  const eqOn = useUi((s) => s.settings.eq.enabled)
  const bindings = useUi((s) => s.settings.shortcuts)
  return (
    <div class="toolbar" role="toolbar" aria-label={t.toolbar.label}>
      {PANELS.map((p) => {
        const label = t.toolbar.panels[p.id]
        const keys = prettyAccelerator(bindings[p.action]?.accelerator ?? ACTIONS[p.action].accelerator).join('+')
        return (
          <button type="button" key={p.id} class={`tb-btn ${panel === p.id ? 'active' : ''}`} aria-label={label}
            data-tip={keys ? t.toolbar.tip(label, keys) : label} onClick={() => openPanel(p.id)}>
            <Icon name={p.icon} size={22} />
            {p.id === 'eq' && eqOn && <span class="tb-dot" aria-label={t.toolbar.eqOn} />}
          </button>
        )
      })}
    </div>
  )
}
