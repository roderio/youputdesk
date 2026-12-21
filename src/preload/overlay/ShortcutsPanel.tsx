import { useEffect, useState } from 'preact/hooks'
import { ACTION_IDS, ACTIONS, defaultBindings, eventToAccelerator, findConflicts, isSafeGlobal, normalize, type ActionId } from '../../shared/shortcuts'
import { superKeyName } from '../../shared/platform'
import { setState, toast, updateSettings, useT, useUi } from '../store'
import { Icon } from './icons'
import { Button, fill, Keys } from './ui'

/** Click, press a combo, done. Esc cancels, Backspace clears. */
function Recorder({ id, onDone }: { id: ActionId; onDone: () => void }) {
  const t = useT()
  const bindings = useUi((s) => s.settings.shortcuts)
  useEffect(() => {
    setState({ recording: true })
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') return onDone()
      if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey) {
        updateSettings('shortcuts', { [id]: { ...bindings[id], accelerator: '' } })
        return onDone()
      }
      const accel = eventToAccelerator(e)
      if (!accel) return // waiting for a non-modifier key
      updateSettings('shortcuts', { [id]: { ...bindings[id], accelerator: normalize(accel) } })
      onDone()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      setState({ recording: false })
    }
  }, [id])
  return <span class="keys recording">{t.shortcuts.recording} <small>{t.shortcuts.cancelHint}</small></span>
}

export function ShortcutsPanel() {
  const t = useT()
  const bindings = useUi((s) => s.settings.shortcuts)
  const failed = useUi((s) => s.failedShortcuts)
  const [editing, setEditing] = useState<ActionId | null>(null)
  const conflicts = findConflicts(bindings)
  const conflictWith = (id: ActionId) => conflicts.find((g) => g.includes(id))?.filter((x) => x !== id) ?? []
  const groups = [...new Set(ACTION_IDS.map((id) => ACTIONS[id].group))]

  return (
    <div class="panel-body shortcuts">
      <p class="lead">
        {fill(t.shortcuts.lead, { global: <><Icon name="globe" size={14} /> <b>{t.shortcuts.globalName}</b></> })}
      </p>
      <div class="shortcut-groups">
        {groups.map((group) => (
          <section class="section" key={group}>
            <div class="section-head"><h3>{t.shortcuts.groups[group]}</h3></div>
            {ACTION_IDS.filter((id) => ACTIONS[id].group === group).map((id) => {
              const b = bindings[id]
              const others = conflictWith(id)
              const problem = others.length
                ? t.shortcuts.alsoUsed(t.shortcuts.actions[others[0]])
                : failed.includes(id) && b.global
                  ? t.shortcuts.taken
                  : b.global && b.accelerator && !isSafeGlobal(b.accelerator)
                    ? t.shortcuts.needsModifier(superKeyName(process.platform))
                    : ''
              return (
                <div class={`shortcut ${problem ? 'has-problem' : ''}`} key={id}>
                  <div class="shortcut-label">
                    {t.shortcuts.actions[id]}
                    {problem && <div class="problem"><Icon name="warning" size={14} /> {problem}</div>}
                  </div>
                  <button type="button" class="keys-btn" onClick={() => setEditing(editing === id ? null : id)} aria-label={t.shortcuts.change(t.shortcuts.actions[id])}>
                    {editing === id ? <Recorder id={id} onDone={() => setEditing(null)} /> : <Keys accelerator={b.accelerator} />}
                  </button>
                  <button type="button" class={`global-toggle ${b.global ? 'on' : ''}`} aria-pressed={b.global}
                    data-tip={b.global ? t.shortcuts.globalOn : t.shortcuts.globalOff}
                    onClick={() => updateSettings('shortcuts', { [id]: { ...b, global: !b.global } })}>
                    <Icon name="globe" size={16} />
                  </button>
                </div>
              )
            })}
          </section>
        ))}
      </div>
      <div class="actions">
        <Button icon="reset" onClick={() => { updateSettings('shortcuts', defaultBindings()); toast(t.shortcuts.resetDone, 'reset') }}>
          {t.shortcuts.resetAll}
        </Button>
      </div>
    </div>
  )
}
