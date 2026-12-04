import { useState } from 'preact/hooks'
import { ACTION_IDS, ACTIONS } from '../../shared/shortcuts'
import { privacyChoices } from '../../shared/settings'
import { notesToShow, RELEASE_NOTES } from '../../shared/whats-new'
import { ipcRenderer } from 'electron'
import { IPC } from '../../shared/ipc'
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
  const done = () => {
    updateSettings('discord', { enabled: discord })
    updateSettings('privacy', privacyChoices(onlineLyrics, updateChecks))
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
              YouputDesk has no accounts, analytics or tracking, and no servers of its own. Your Google sign-in goes
              only to Google and is stored encrypted on this PC. These optional features talk to other services:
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

/** What changed in this update, shown once after it, and anytime from Settings → Help. */
export function WhatsNew() {
  const version = useUi((s) => s.version)
  // Read once, so marking the notes seen doesn't swap them out while the window is open.
  const [notes] = useState(() => notesToShow(RELEASE_NOTES, version, getState().settings.onboarding.notesSeen))
  const close = (panel?: Panel) => {
    updateSettings('onboarding', { notesSeen: version })
    setState({ whatsNew: false })
    if (panel) openPanel(panel)
  }
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="modal whats-new" role="dialog" aria-label="What's new in YouputDesk">
        <div class="welcome-head">
          <span class="welcome-badge"><Icon name="sparkle" size={22} /></span>
          <div>
            <h2>What's new</h2>
            <p>YouputDesk {version}</p>
          </div>
          <IconButton icon="close" label="Close (Esc)" onClick={() => close()} class="whats-new-close" />
        </div>
        {notes.map((note, i) => (
          <section key={note.version} class="notes">
            {(notes.length > 1 || i > 0) && <h3>Version {note.version}</h3>}
            <ul>
              {note.items.map((item) => (
                <li key={item.title} class="note">
                  <span class="feature-icon"><Icon name={item.icon} size={20} /></span>
                  <div class="note-body">
                    <span class="feature-title">{item.title}</span>
                    <span class="feature-text">{item.text}</span>
                  </div>
                  {item.panel && <Button onClick={() => close(item.panel)}>Show me</Button>}
                </li>
              ))}
            </ul>
          </section>
        ))}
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
