import { ipcRenderer } from 'electron'
import { useState } from 'preact/hooks'
import { IPC } from '../../shared/ipc'
import { FADE_RANGE, PLAYER_LAYOUTS, playerLayout, UI_SCALES } from '../../shared/settings'
import { notificationsHelp } from '../../shared/platform'
import { playChime } from '../chime'
import { setState, updateSettings, useUi } from '../store'
import { PRIVACY_TEXT } from './Modals'
import { Button, Keys, Row, Section, Switch } from './ui'

const seconds = (v: number): string => `${v.toLocaleString(undefined, { maximumFractionDigits: 1 })} s`

function FadeSlider({ title, hint, range, value, onChange }: {
  title: string
  hint: string
  range: { min: number; max: number }
  value: number
  onChange: (v: number) => void
}) {
  return (
    <Row icon="volume" title={title} hint={hint}>
      <span class="value">{seconds(value)}</span>
      <input type="range" class="hslider" min={range.min} max={range.max} step={FADE_RANGE.step} value={value} aria-label={title}
        aria-valuetext={`${value} seconds`} onInput={(e) => onChange(Number((e.target as HTMLInputElement).value))} />
    </Row>
  )
}

export function SettingsPanel() {
  const s = useUi((x) => x.settings)
  const a11y = s.accessibility
  const play = s.playback
  const discord = useUi((x) => x.discord)
  const version = useUi((x) => x.version)
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <div class="panel-body settings">
      <Section title="Playback">
        <Row icon="play" title="Smooth transitions" hint="When one song leads into the next, the first fades out and the next fades in. Skipping a song stays instant">
          <Switch checked={play.smoothTransitions} label="Smooth transitions" onChange={(smoothTransitions) => updateSettings('playback', { smoothTransitions })} />
        </Row>
        {play.smoothTransitions && (
          <>
            <FadeSlider title="Fade out" hint="How long a song takes to fade away at its end" range={FADE_RANGE.out} value={play.fadeSeconds}
              onChange={(fadeSeconds) => updateSettings('playback', { fadeSeconds })} />
            <FadeSlider title="Fade in" hint="How long the next song takes to reach full volume. 0 s starts it at full volume" range={FADE_RANGE.in}
              value={play.fadeInSeconds} onChange={(fadeInSeconds) => updateSettings('playback', { fadeInSeconds })} />
          </>
        )}
        <Row icon="next" title="Skip silence at the end" hint="Moves on as soon as a song has gone quiet in its last seconds, instead of playing the silence">
          <Switch checked={play.skipSilence} label="Skip silence at the end" onChange={(skipSilence) => updateSettings('playback', { skipSilence })} />
        </Row>
      </Section>

      <Section title="Notifications">
        <Row icon="bell" title="Ad alerts" hint={<>Banner and desktop notification when an ad plays, with a skip shortcut (<Keys accelerator={s.shortcuts.skipAd.accelerator} muted />)</>}>
          <Switch checked={s.notifications.ads} label="Ad alerts" onChange={(ads) => updateSettings('notifications', { ads })} />
        </Row>
        <Row icon="note" title="Now playing pop-ups" hint="Desktop notification on song change. Shown only while YouputDesk is minimised, in the tray, or behind other windows">
          <Switch checked={s.notifications.trackChange} label="Now playing pop-ups" onChange={(trackChange) => updateSettings('notifications', { trackChange })} />
        </Row>
        <Row title="Test notifications" hint={notificationsHelp(process.platform)}>
          <Button onClick={() => ipcRenderer.send(IPC.appAction, 'testNotification')}>Send test</Button>
        </Row>
      </Section>

      <Section title="Accessibility">
        <Row icon="bell" title="Skip-ad chime" hint="Plays a chime when an ad can be skipped, then every 5 seconds (up to 6 times) until it's skipped">
          <Switch checked={a11y.adChime} label="Skip-ad chime" onChange={(adChime) => updateSettings('accessibility', { adChime })} />
        </Row>
        <Row icon="volume" title="Chime volume">
          <span class="value">{Math.round(a11y.chimeVolume * 100)}%</span>
          <input type="range" class="hslider" min={0} max={1} step={0.05} value={a11y.chimeVolume} aria-label="Chime volume"
            aria-valuetext={`${Math.round(a11y.chimeVolume * 100)} percent`}
            onInput={(e) => updateSettings('accessibility', { chimeVolume: Number((e.target as HTMLInputElement).value) })} />
          <Button onClick={() => playChime(a11y.chimeVolume)}>Play</Button>
        </Row>
        <Row icon="textSize" title="Text and UI size" hint="Zooms YouTube Music and YouputDesk's panels">
          <select class="select" aria-label="Text and UI size" value={String(a11y.uiScale)}
            onChange={(e) => updateSettings('accessibility', { uiScale: Number((e.target as HTMLSelectElement).value) })}>
            {UI_SCALES.map((v) => (
              <option key={v} value={String(v)}>{Math.round(v * 100)}%{v === 1 ? ' (default)' : ''}</option>
            ))}
          </select>
        </Row>
        <Row icon="palette" title="High contrast" hint="Brighter text, solid panels and a bold yellow keyboard focus ring">
          <Switch checked={a11y.highContrast} label="High contrast" onChange={(highContrast) => updateSettings('accessibility', { highContrast })} />
        </Row>
        <Row icon="sparkle" title="Reduce motion" hint="Turns off animations and transitions everywhere, including the mini player">
          <Switch checked={a11y.reduceMotion} label="Reduce motion" onChange={(reduceMotion) => updateSettings('accessibility', { reduceMotion })} />
        </Row>
        <Row icon="info" title="Screen reader announcements" hint="Announces song changes and when an ad can be skipped (NVDA, Narrator, JAWS)">
          <Switch checked={a11y.announce} label="Screen reader announcements" onChange={(announce) => updateSettings('accessibility', { announce })} />
        </Row>
      </Section>

      <Section
        title="Discord"
        aside={
          discord.enabled && (
            <span class={`status ${discord.connected ? 'ok' : ''}`}>
              <span class="dot" /> {discord.connected ? 'Connected' : 'Waiting for Discord…'}
            </span>
          )
        }
      >
        <Row icon="chat" title={PRIVACY_TEXT.discord.title} hint={`${PRIVACY_TEXT.discord.hint}. Needs Discord's Activity Privacy → “Share your detected activities” turned on`}>
          <Switch checked={s.discord.enabled} label="Discord status" onChange={(enabled) => updateSettings('discord', { enabled })} />
        </Row>
        <Row title="Keep status while paused" hint="Off: the status clears when you pause">
          <Switch checked={s.discord.showWhenPaused} label="Keep status while paused" onChange={(showWhenPaused) => updateSettings('discord', { showWhenPaused })} />
        </Row>
      </Section>

      <Section title="Privacy">
        <Row icon="lyrics" title={PRIVACY_TEXT.lyrics.title} hint={PRIVACY_TEXT.lyrics.hint}>
          <Switch checked={s.privacy.onlineLyrics} label={PRIVACY_TEXT.lyrics.title} onChange={(onlineLyrics) => updateSettings('privacy', { onlineLyrics })} />
        </Row>
        <Row title={PRIVACY_TEXT.unison.title} hint={PRIVACY_TEXT.unison.hint}>
          <Switch
            checked={s.privacy.onlineLyrics && s.privacy.unison}
            disabled={!s.privacy.onlineLyrics}
            label={PRIVACY_TEXT.unison.title}
            onChange={(unison) => updateSettings('privacy', { unison, unisonAsked: true })}
          />
        </Row>
        <Row icon="people" title={PRIVACY_TEXT.rooms.title} hint={PRIVACY_TEXT.rooms.hint}>
          <Switch checked={s.privacy.rooms} label={PRIVACY_TEXT.rooms.title} onChange={(rooms) => updateSettings('privacy', { rooms })} />
        </Row>
        <Row icon="reset" title={PRIVACY_TEXT.updates.title} hint={PRIVACY_TEXT.updates.hint}>
          <Switch checked={s.privacy.updateChecks} label={PRIVACY_TEXT.updates.title} onChange={(updateChecks) => updateSettings('privacy', { updateChecks })} />
        </Row>
        <Row icon="lock" title="No tracking" hint="YouputDesk collects no analytics. Its only server is the rooms relay, used just while you're in a listening room. Your settings, lyrics cache and (encrypted) Google sign-in stay on this PC">
          <Button onClick={() => ipcRenderer.send(IPC.appAction, 'privacyPolicy')}>Privacy policy</Button>
        </Row>
        <Row icon="delete" title="Delete all my data" hint="Signs you out of Google and erases settings, themes, presets and the lyrics cache. YouputDesk then restarts">
          {confirmDelete ? (
            <>
              <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
              <Button danger onClick={() => ipcRenderer.send(IPC.appAction, 'deleteAllData')}>Delete everything</Button>
            </>
          ) : (
            <Button danger onClick={() => setConfirmDelete(true)}>Delete…</Button>
          )}
        </Row>
      </Section>

      <Section title="Window">
        <Row icon="window" title="Keep playing in the tray when closed" hint="Right-click the tray icon to quit">
          <Switch checked={s.tray.closeToTray} label="Close to tray" onChange={(closeToTray) => updateSettings('tray', { closeToTray })} />
        </Row>
        <Row icon="mini" title="Mini player" hint={<>Right-click the tray icon, or press <Keys accelerator={s.shortcuts.miniPlayer.accelerator} muted />. Drag it anywhere to keep it there</>}>
          <Button onClick={() => ipcRenderer.send(IPC.appAction, 'miniPlayer')}>Open</Button>
        </Row>
        <Row title="Mini player position" hint="Put it back above the tray icon">
          <Button onClick={() => ipcRenderer.send(IPC.appAction, 'resetMiniPosition')}>Reset</Button>
        </Row>
        <Row icon="bolt" title="Performance mode" hint="Turns off blur, animations and the visualizer">
          <Switch checked={s.ui.performanceMode} label="Performance mode" onChange={(performanceMode) => updateSettings('ui', { performanceMode })} />
        </Row>
        <Row icon="play" title="Player layout" hint="The new player puts the controls in the middle. Changes the next time YouTube Music loads">
          <select class="select" aria-label="Player layout" value={s.ui.playerLayout}
            onChange={(e) => updateSettings('ui', { playerLayout: playerLayout((e.target as HTMLSelectElement).value) })}>
            {PLAYER_LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </Row>
      </Section>

      <Section title="Help">
        <Row icon="note" title="What's new" hint="What changed in recent versions">
          <Button onClick={() => setState({ whatsNew: true, panel: null })}>Show</Button>
        </Row>
        <Row icon="sparkle" title="Welcome tour" hint="See what YouputDesk adds to YouTube Music">
          <Button onClick={() => setState({ welcome: true, panel: null })}>Show</Button>
        </Row>
        <Row icon="keyboard" title="All shortcuts" hint={<Keys accelerator={s.shortcuts.cheatSheet.accelerator} muted />}>
          <Button onClick={() => setState({ cheatSheet: true, panel: null })}>Show</Button>
        </Row>
        <Row icon="info" title={`YouputDesk ${version}`} hint="Sign-in options: press Alt, then App → Sign-in identity" />
      </Section>
    </div>
  )
}
