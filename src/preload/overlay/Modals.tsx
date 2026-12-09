import { useEffect, useRef, useState } from 'preact/hooks'
import { can } from '../../shared/room/members'
import { ACTION_IDS, ACTIONS } from '../../shared/shortcuts'
import { privacyChoices } from '../../shared/settings'
import { notesHistory, RELEASE_NOTES, type ReleaseNote } from '../../shared/whats-new'
import { ipcRenderer } from 'electron'
import { IPC } from '../../shared/ipc'
import { playTarget, type SongTarget } from '../page'
import { openSongPrompt, setAway } from '../room'
import { addTarget, playForEveryone } from '../room-adding'
import { getState, openPanel, setState, updateSettings, useUi, type Panel } from '../store'
import { Icon, type IconName } from './icons'
import { Button, IconButton, Keys, Row, Section, Switch } from './ui'

/** The features that send anything to a third party. Shared with the Privacy section in Settings. */
export const PRIVACY_TEXT = {
  discord: { title: "Show what I'm listening to on Discord", hint: 'The song, artist and cover appear on your Discord profile for your friends to see' },
  lyrics: { title: 'Online lyrics', hint: 'Looks up lyrics on lrclib.net, which receives the song title and artist (nothing about you)' },
  /** The first-launch screen's one switch covers both lyrics services, so it names both. */
  lyricsFirstRun: { title: 'Online lyrics', hint: "Looks up lyrics on lrclib.net and unison.betterlyrics.org. They receive the song's title, artist and YouTube video ID, nothing about you." },
  unison: { title: 'Word-by-word lyrics (Unison)', hint: 'Looks up lyrics timed word by word on unison.betterlyrics.org, which receives the song’s YouTube video ID (nothing about you)' },
  rooms: {
    title: 'Listening rooms',
    hint: "Listen together with friends. Song IDs and titles, the room's queue and the name you choose go through the YouputDesk rooms relay on Cloudflare, only while you're in a room. Nothing is kept after the room ends",
  },
  updates: { title: 'Automatic updates', hint: 'Checks GitHub for new versions and installs them when you open the app. Recommended: updates carry security fixes' },
}

/**
 * First-run consent. Shown until answered, before the welcome tour. Until then nothing is sent
 * to Discord, lrclib.net or GitHub (main enforces this too, not just this screen).
 */
export function Privacy() {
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
      <div class="modal privacy" role="dialog" aria-modal="true" aria-label="Your privacy">
        <div class="welcome-head">
          <span class="welcome-badge"><Icon name="lock" size={22} /></span>
          <div>
            <h2>Your privacy</h2>
            <p>
              YouputDesk has no accounts, analytics or tracking. Your Google sign-in goes only to Google and is stored
              encrypted on this PC. These optional features talk to other services:
            </p>
          </div>
        </div>
        <Section title="Choose what to turn on">
          <Row icon="chat" title={PRIVACY_TEXT.discord.title} hint={PRIVACY_TEXT.discord.hint}>
            <Switch checked={discord} label={PRIVACY_TEXT.discord.title} onChange={setDiscord} />
          </Row>
          <Row icon="lyrics" title={PRIVACY_TEXT.lyricsFirstRun.title} hint={PRIVACY_TEXT.lyricsFirstRun.hint}>
            <Switch checked={onlineLyrics} label={PRIVACY_TEXT.lyricsFirstRun.title} onChange={setLyrics} />
          </Row>
          <Row icon="people" title={PRIVACY_TEXT.rooms.title} hint={PRIVACY_TEXT.rooms.hint}>
            <Switch checked={rooms} label={PRIVACY_TEXT.rooms.title} onChange={setRooms} />
          </Row>
          <Row icon="reset" title={PRIVACY_TEXT.updates.title} hint={PRIVACY_TEXT.updates.hint}>
            <Switch checked={updateChecks} label={PRIVACY_TEXT.updates.title} onChange={setUpdates} />
          </Row>
        </Section>
        <div class="modal-foot">
          <span class="hint">Change these anytime in Settings → Privacy.</span>
          <Button primary onClick={done}>Continue</Button>
        </div>
      </div>
    </div>
  )
}

const FEATURES: { icon: IconName; title: string; text: string; panel?: Panel; action: keyof typeof ACTIONS }[] = [
  { icon: 'eq', title: 'Equalizer', text: '10 bands, presets, bass boost and a limiter so boosts never distort.', panel: 'eq', action: 'openEqualizer' },
  { icon: 'lyrics', title: 'Synced lyrics', text: 'Lyrics light up as they’re sung. Click a line to jump there.', panel: 'lyrics', action: 'openLyrics' },
  { icon: 'palette', title: 'Themes', text: 'Recolour the app, or let the album art pick the colours.', panel: 'themes', action: 'openThemes' },
  { icon: 'keyboard', title: 'Shortcuts', text: 'Control music from any app with global hotkeys.', panel: 'shortcuts', action: 'openShortcuts' },
  { icon: 'bell', title: 'Ad alerts', text: 'Get told when an ad can be skipped, and skip it with one key.', action: 'skipAd' },
  { icon: 'mini', title: 'Tray & mini player', text: 'Closing keeps the music going. Click the tray icon to come back, or right-click it for controls.', action: 'miniPlayer' },
]

export function Welcome() {
  const bindings = useUi((s) => s.settings.shortcuts)
  const finish = (panel?: Panel) => {
    updateSettings('onboarding', { done: true })
    setState({ welcome: false })
    if (panel) openPanel(panel)
  }
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && finish()}>
      <div class="modal welcome" role="dialog" aria-label="Welcome to YouputDesk">
        <div class="welcome-head">
          <span class="welcome-badge"><Icon name="sparkle" size={22} /></span>
          <div>
            <h2>Welcome to YouputDesk</h2>
            <p>Everything YouTube Music does, plus these. Find them anytime in the toolbar at the top right.</p>
          </div>
        </div>
        <div class="feature-grid">
          {FEATURES.map((f) => (
            <button type="button" key={f.title} class="feature" onClick={() => finish(f.panel)} disabled={!f.panel}>
              <span class="feature-icon"><Icon name={f.icon} size={22} /></span>
              <span class="feature-title">{f.title}</span>
              <span class="feature-text">{f.text}</span>
              <Keys accelerator={bindings[f.action].accelerator} muted />
            </button>
          ))}
        </div>
        <div class="modal-foot">
          <span class="hint">Press <Keys accelerator={bindings.cheatSheet.accelerator} muted /> anytime to see every shortcut.</span>
          <Button primary onClick={() => finish()}>Start listening</Button>
        </div>
      </div>
    </div>
  )
}

/** One version in the What's new history. */
function VersionNotes({ note, isNew, onShow }: { note: ReleaseNote; isNew: boolean; onShow: (panel: Panel) => void }) {
  return (
    <section class="wn-version">
      <h3>
        Version {note.version}
        {isNew && <span class="wn-pill new">New</span>}
        {note.fixes && <span class="wn-pill">Fixes</span>}
      </h3>
      <ul>
        {note.items.map((item) => (
          <li key={item.title} class="wn-item">
            <span class="feature-icon"><Icon name={item.icon} size={20} /></span>
            <div class="wn-body">
              <span class="feature-title">{item.title}</span>
              <span class="feature-text">{item.text}</span>
            </div>
            {item.panel && <Button onClick={() => onShow(item.panel!)}>Show me</Button>}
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
  const since = fresh.length > 0 && seen && seen !== version ? `Everything new since version ${seen}` : `YouputDesk ${version}`
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="modal whats-new" role="dialog" aria-label="What's new in YouputDesk">
        <div class="welcome-head">
          <span class="welcome-badge"><Icon name="sparkle" size={22} /></span>
          <div>
            <h2>What's new</h2>
            <p>{since}</p>
          </div>
          <IconButton icon="close" label="Close (Esc)" onClick={() => close()} />
        </div>
        <div class="wn-scroll" tabIndex={0} aria-label="Release history">
          {fresh.map((note) => <VersionNotes key={note.version} note={note} isNew onShow={close} />)}
          {fresh.length > 0 && earlier.length > 0 && <div class="wn-divider">Earlier versions</div>}
          {earlier.map((note) => <VersionNotes key={note.version} note={note} isNew={false} onShow={close} />)}
        </div>
        <div class="modal-foot">
          <button type="button" class="link" onClick={() => ipcRenderer.send(IPC.appAction, 'releaseNotes')}>Full release notes on GitHub</button>
          <Button primary onClick={() => close()}>Got it</Button>
        </div>
      </div>
    </div>
  )
}

export function CheatSheet() {
  const bindings = useUi((s) => s.settings.shortcuts)
  const groups = [...new Set(ACTION_IDS.map((id) => ACTIONS[id].group))]
  const close = () => setState({ cheatSheet: false })
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="modal cheat" role="dialog" aria-label="Keyboard shortcuts">
        <div class="modal-head">
          <h2>Keyboard shortcuts</h2>
          <IconButton icon="close" label="Close (Esc)" onClick={close} />
        </div>
        <div class="cheat-grid">
          {groups.map((g) => (
            <div key={g}>
              <h3>{g}</h3>
              {ACTION_IDS.filter((id) => ACTIONS[id].group === g).map((id) => (
                <div class="cheat-row" key={id}>
                  <span>{ACTIONS[id].label}{bindings[id].global && <span class="global-pill" title="Works from any app"><Icon name="globe" size={12} /></span>}</span>
                  <Keys accelerator={bindings[id].accelerator} />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div class="modal-foot">
          <span class="hint"><Icon name="globe" size={14} /> = works even when YouputDesk is in the background</span>
          <Button icon="edit" onClick={() => { close(); openPanel('shortcuts') }}>Edit shortcuts</Button>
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
        <h2 id="song-prompt-title">You're in a listening room</h2>
        <div class="song-prompt-choices">
          {control && (
            <button type="button" class="btn primary" onClick={choose(() => void playForEveryone(target))}>
              <Icon name="people" size={18} />
              <span>Play for everyone</span>
            </button>
          )}
          <button type="button" class="btn" onClick={choose(() => addTarget(target))}>
            <Icon name="add" size={18} />
            <span>Add to the room's queue</span>
          </button>
          <button type="button" class="btn" onClick={choose(() => {
            setAway('own')
            playTarget(target)
          })}>
            <Icon name="play" size={18} />
            <span>Listen on my own</span>
          </button>
          <button type="button" class="btn" onClick={close}>
            <Icon name="close" size={18} />
            <span>Cancel</span>
          </button>
        </div>
      </div>
    </div>
  )
}
