import { useEffect, useRef, useState } from 'preact/hooks'
import { can } from '../../shared/room/members'
import { ACTION_IDS, ACTIONS } from '../../shared/shortcuts'
import { privacyChoices } from '../../shared/settings'
import { localText, notesHistory, RELEASE_NOTES, type ReleaseNote } from '../../shared/whats-new'
import { ipcRenderer } from 'electron'
import { IPC } from '../../shared/ipc'
import { playTarget, type SongTarget } from '../page'
import { openSongPrompt, setAway } from '../room'
import { addTarget, playForEveryone } from '../room-adding'
import { getState, openPanel, setState, updateSettings, useT, useUi, type Panel } from '../store'
import { Icon, type IconName } from './icons'
import { Button, fill, IconButton, Keys, Row, Section, Switch } from './ui'
import type { Messages } from '../../shared/i18n'

/**
 * First-run consent. Shown until answered, before the welcome tour. Until then nothing is sent
 * to Discord, lrclib.net or GitHub (main enforces this too, not just this screen).
 */
export function Privacy() {
  const t = useT()
  const s = useUi((x) => x.settings)
  const [discord, setDiscord] = useState(false)
  const [onlineLyrics, setLyrics] = useState(s.privacy.onlineLyrics)
  const [updateChecks, setUpdates] = useState(s.privacy.updateChecks)
  const [rooms, setRooms] = useState(false)
  const done = () => {
    updateSettings('discord', { enabled: discord })
    updateSettings('privacy', { ...privacyChoices(onlineLyrics, updateChecks), rooms })
    if (!getState().settings.onboarding.done) setState({ welcome: true })
  }
  return (
    <div class="modal-backdrop">
      <div class="modal privacy" role="dialog" aria-modal="true" aria-label={t.modals.privacy.title}>
        <div class="welcome-head">
          <span class="welcome-badge"><Icon name="lock" size={22} /></span>
          <div>
            <h2>{t.modals.privacy.title}</h2>
            <p>{t.modals.privacy.intro}</p>
          </div>
        </div>
        <Section title={t.modals.privacy.choose}>
          <Row icon="chat" title={t.privacy.discord.title} hint={t.privacy.discord.hint}>
            <Switch checked={discord} label={t.privacy.discord.title} onChange={setDiscord} />
          </Row>
          <Row icon="lyrics" title={t.privacy.lyricsFirstRun.title} hint={t.privacy.lyricsFirstRun.hint}>
            <Switch checked={onlineLyrics} label={t.privacy.lyricsFirstRun.title} onChange={setLyrics} />
          </Row>
          <Row icon="people" title={t.privacy.rooms.title} hint={t.privacy.rooms.hint}>
            <Switch checked={rooms} label={t.privacy.rooms.title} onChange={setRooms} />
          </Row>
          <Row icon="reset" title={t.privacy.updates.title} hint={t.privacy.updates.hint}>
            <Switch checked={updateChecks} label={t.privacy.updates.title} onChange={setUpdates} />
          </Row>
        </Section>
        <div class="modal-foot">
          <span class="hint">{t.modals.privacy.later}</span>
          <Button primary onClick={done}>{t.modals.privacy.continue}</Button>
        </div>
      </div>
    </div>
  )
}

/** The tour's cards; their words are in `t.modals.welcome.features`. */
const FEATURES: { id: keyof Messages['modals']['welcome']['features']; icon: IconName; panel?: Panel; action: keyof typeof ACTIONS }[] = [
  { id: 'eq', icon: 'eq', panel: 'eq', action: 'openEqualizer' },
  { id: 'lyrics', icon: 'lyrics', panel: 'lyrics', action: 'openLyrics' },
  { id: 'themes', icon: 'palette', panel: 'themes', action: 'openThemes' },
  { id: 'shortcuts', icon: 'keyboard', panel: 'shortcuts', action: 'openShortcuts' },
  { id: 'adAlerts', icon: 'bell', action: 'skipAd' },
  { id: 'tray', icon: 'mini', action: 'miniPlayer' },
]

export function Welcome() {
  const t = useT()
  const bindings = useUi((s) => s.settings.shortcuts)
  const finish = (panel?: Panel) => {
    updateSettings('onboarding', { done: true })
    setState({ welcome: false })
    if (panel) openPanel(panel)
  }
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && finish()}>
      <div class="modal welcome" role="dialog" aria-label={t.modals.welcome.title}>
        <div class="welcome-head">
          <span class="welcome-badge"><Icon name="sparkle" size={22} /></span>
          <div>
            <h2>{t.modals.welcome.title}</h2>
            <p>{t.modals.welcome.intro}</p>
          </div>
        </div>
        <div class="feature-grid">
          {FEATURES.map((f) => (
            <button type="button" key={f.id} class="feature" onClick={() => finish(f.panel)} disabled={!f.panel}>
              <span class="feature-icon"><Icon name={f.icon} size={22} /></span>
              <span class="feature-title">{t.modals.welcome.features[f.id].title}</span>
              <span class="feature-text">{t.modals.welcome.features[f.id].text}</span>
              <Keys accelerator={bindings[f.action].accelerator} muted />
            </button>
          ))}
        </div>
        <div class="modal-foot">
          <span class="hint">{fill(t.modals.welcome.shortcutsHint, { keys: <Keys accelerator={bindings.cheatSheet.accelerator} muted /> })}</span>
          <Button primary onClick={() => finish()}>{t.modals.welcome.start}</Button>
        </div>
      </div>
    </div>
  )
}

/** One version in the What's new history. */
function VersionNotes({ note, isNew, onShow }: { note: ReleaseNote; isNew: boolean; onShow: (panel: Panel) => void }) {
  const t = useT()
  const lang = useUi((s) => s.language)
  return (
    <section class="wn-version">
      <h3>
        {t.modals.whatsNew.version(note.version)}
        {isNew && <span class="wn-pill new">{t.modals.whatsNew.newPill}</span>}
        {note.fixes && <span class="wn-pill">{t.modals.whatsNew.fixesPill}</span>}
      </h3>
      <ul>
        {note.items.map((item) => (
          <li key={item.title.en} class="wn-item">
            <span class="feature-icon"><Icon name={item.icon} size={20} /></span>
            <div class="wn-body">
              <span class="feature-title">{localText(item.title, lang)}</span>
              <span class="feature-text">{localText(item.text, lang)}</span>
            </div>
            {item.panel && <Button onClick={() => onShow(item.panel!)}>{t.modals.whatsNew.showMe}</Button>}
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * What changed: everything since the version someone had before, marked new, then the earlier versions, in one
 * scrolling list. Shown once after an update with new features, and anytime from Settings → Help.
 */
export function WhatsNew() {
  const t = useT()
  const version = useUi((s) => s.version)
  // Read once, so marking the notes seen doesn't change the list while the window is open.
  const [{ seen, fresh, earlier }] = useState(() => {
    const seen = getState().settings.onboarding.notesSeen
    return { seen, ...notesHistory(RELEASE_NOTES, version, seen) }
  })
  const close = (panel?: Panel) => {
    updateSettings('onboarding', { notesSeen: version })
    setState({ whatsNew: false })
    if (panel) openPanel(panel)
  }
  const since = fresh.length > 0 && seen && seen !== version ? t.modals.whatsNew.since(seen) : t.modals.whatsNew.current(version)
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="modal whats-new" role="dialog" aria-label={t.modals.whatsNew.label}>
        <div class="welcome-head">
          <span class="welcome-badge"><Icon name="sparkle" size={22} /></span>
          <div>
            <h2>{t.modals.whatsNew.title}</h2>
            <p>{since}</p>
          </div>
          <IconButton icon="close" label={t.toolbar.closeLabel} onClick={() => close()} />
        </div>
        <div class="wn-scroll" tabIndex={0} aria-label={t.modals.whatsNew.history}>
          {fresh.map((note) => <VersionNotes key={note.version} note={note} isNew onShow={close} />)}
          {fresh.length > 0 && earlier.length > 0 && <div class="wn-divider">{t.modals.whatsNew.earlier}</div>}
          {earlier.map((note) => <VersionNotes key={note.version} note={note} isNew={false} onShow={close} />)}
        </div>
        <div class="modal-foot">
          <button type="button" class="link" onClick={() => ipcRenderer.send(IPC.appAction, 'releaseNotes')}>{t.modals.whatsNew.fullNotes}</button>
          <Button primary onClick={() => close()}>{t.modals.whatsNew.gotIt}</Button>
        </div>
      </div>
    </div>
  )
}

export function CheatSheet() {
  const t = useT()
  const bindings = useUi((s) => s.settings.shortcuts)
  const groups = [...new Set(ACTION_IDS.map((id) => ACTIONS[id].group))]
  const close = () => setState({ cheatSheet: false })
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="modal cheat" role="dialog" aria-label={t.modals.cheatSheet.title}>
        <div class="modal-head">
          <h2>{t.modals.cheatSheet.title}</h2>
          <IconButton icon="close" label={t.toolbar.closeLabel} onClick={close} />
        </div>
        <div class="cheat-grid">
          {groups.map((g) => (
            <div key={g}>
              <h3>{t.shortcuts.groups[g]}</h3>
              {ACTION_IDS.filter((id) => ACTIONS[id].group === g).map((id) => (
                <div class="cheat-row" key={id}>
                  <span>{t.shortcuts.actions[id]}{bindings[id].global && <span class="global-pill" title={t.modals.cheatSheet.globalTip}><Icon name="globe" size={12} /></span>}</span>
                  <Keys accelerator={bindings[id].accelerator} />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div class="modal-foot">
          <span class="hint">{fill(t.modals.cheatSheet.globalNote, { icon: <Icon name="globe" size={14} /> })}</span>
          <Button icon="edit" onClick={() => { close(); openPanel('shortcuts') }}>{t.modals.cheatSheet.edit}</Button>
        </div>
      </div>
    </div>
  )
}

/**
 * Asked when a click in a room would start a different song: play it for everyone (with control), add it to the room's
 * queue, or listen on your own. Escape (see keys.ts) or a click outside cancels. Focus starts on the first choice, stays
 * in the prompt, and goes back where it was afterwards.
 */
export function SongPrompt({ target }: { target: SongTarget }) {
  const t = useT()
  const control = useUi((s) => !!s.room.view && !!s.room.you && can(s.room.view, s.room.you, 'control'))
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement
    box.current?.querySelector('button')?.focus()
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
    }
  }, [])
  const close = () => openSongPrompt(null)
  const choose = (run: () => void) => () => {
    close()
    run()
  }
  const onKeyDown = (e: KeyboardEvent) => {
    // Keys pressed in the prompt are the prompt's: YouTube Music's own hotkeys (space plays, arrows seek) stay out.
    e.stopPropagation()
    const el = box.current
    if (e.key !== 'Tab' || !el) return
    const buttons = [...el.querySelectorAll('button')]
    const at = buttons.indexOf((el.getRootNode() as ShadowRoot).activeElement as HTMLButtonElement)
    const next = (at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length
    buttons[next]?.focus()
    e.preventDefault()
  }
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="modal song-prompt" role="dialog" aria-modal="true" aria-labelledby="song-prompt-title" ref={box} onKeyDown={onKeyDown}>
        <h2 id="song-prompt-title">{t.modals.songPrompt.title}</h2>
        <div class="song-prompt-choices">
          {control && (
            <button type="button" class="btn primary" onClick={choose(() => void playForEveryone(target))}>
              <Icon name="people" size={18} />
              <span>{t.modals.songPrompt.playForEveryone}</span>
            </button>
          )}
          <button type="button" class="btn" onClick={choose(() => addTarget(target))}>
            <Icon name="add" size={18} />
            <span>{t.modals.songPrompt.addToQueue}</span>
          </button>
          <button type="button" class="btn" onClick={choose(() => {
            setAway('own')
            playTarget(target)
          })}>
            <Icon name="play" size={18} />
            <span>{t.modals.songPrompt.listenOwn}</span>
          </button>
          <button type="button" class="btn" onClick={close}>
            <Icon name="close" size={18} />
            <span>{t.common.cancel}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
