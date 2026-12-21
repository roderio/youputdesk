import { ipcRenderer } from 'electron'
import { useState } from 'preact/hooks'
import { IPC } from '../../shared/ipc'
import { formatNumber, LANGUAGES, languageSetting } from '../../shared/i18n'
import { FADE_RANGE, PLAYER_LAYOUTS, playerLayout, UI_SCALES } from '../../shared/settings'
import { notificationsHelp } from '../../shared/platform'
import { CHIME_INTERVAL_MS, MAX_CHIMES, playChime } from '../chime'
import { setState, updateSettings, useT, useUi } from '../store'
import { Button, fill, Keys, Row, Section, Switch } from './ui'

function FadeSlider({ title, hint, range, value, onChange }: {
  title: string
  hint: string
  range: { min: number; max: number }
  value: number
  onChange: (v: number) => void
}) {
  const t = useT()
  const lang = useUi((x) => x.language)
  const shown = formatNumber(lang, value, 1)
  return (
    <Row icon="volume" title={title} hint={hint}>
      <span class="value"><bdi>{t.settings.playback.seconds(shown)}</bdi></span>
      <input type="range" class="hslider" min={range.min} max={range.max} step={FADE_RANGE.step} value={value} aria-label={title}
        aria-valuetext={t.settings.playback.secondsSpoken(shown)} onInput={(e) => onChange(Number((e.target as HTMLInputElement).value))} />
    </Row>
  )
}

export function SettingsPanel() {
  const s = useUi((x) => x.settings)
  const a11y = s.accessibility
  const play = s.playback
  const discord = useUi((x) => x.discord)
  const version = useUi((x) => x.version)
  const lang = useUi((x) => x.language)
  const t = useT()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const percent = (n: number): string => formatNumber(lang, Math.round(n * 100))

  return (
    <div class="panel-body settings">
      <Row icon="globe" title={t.settings.language.title} hint={t.settings.language.hint}>
        <select class="select" aria-label={t.settings.language.title} value={languageSetting(s.ui.language)}
          onChange={(e) => updateSettings('ui', { language: languageSetting((e.target as HTMLSelectElement).value) })}>
          <option value="auto">{t.settings.language.auto}</option>
          {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </Row>

      <Section title={t.settings.playback.title}>
        <Row icon="play" title={t.settings.playback.smooth.title} hint={t.settings.playback.smooth.hint}>
          <Switch checked={play.smoothTransitions} label={t.settings.playback.smooth.title} onChange={(smoothTransitions) => updateSettings('playback', { smoothTransitions })} />
        </Row>
        {play.smoothTransitions && (
          <>
            <FadeSlider title={t.settings.playback.fadeOut.title} hint={t.settings.playback.fadeOut.hint} range={FADE_RANGE.out} value={play.fadeSeconds}
              onChange={(fadeSeconds) => updateSettings('playback', { fadeSeconds })} />
            <FadeSlider title={t.settings.playback.fadeIn.title} hint={t.settings.playback.fadeIn.hint} range={FADE_RANGE.in}
              value={play.fadeInSeconds} onChange={(fadeInSeconds) => updateSettings('playback', { fadeInSeconds })} />
          </>
        )}
        <Row icon="next" title={t.settings.playback.skipSilence.title} hint={t.settings.playback.skipSilence.hint}>
          <Switch checked={play.skipSilence} label={t.settings.playback.skipSilence.title} onChange={(skipSilence) => updateSettings('playback', { skipSilence })} />
        </Row>
      </Section>

      <Section title={t.settings.notifications.title}>
        <Row icon="bell" title={t.settings.notifications.ads.title} hint={fill(t.settings.notifications.ads.hint, { keys: <Keys accelerator={s.shortcuts.skipAd.accelerator} muted /> })}>
          <Switch checked={s.notifications.ads} label={t.settings.notifications.ads.title} onChange={(ads) => updateSettings('notifications', { ads })} />
        </Row>
        <Row icon="note" title={t.settings.notifications.trackChange.title} hint={t.settings.notifications.trackChange.hint}>
          <Switch checked={s.notifications.trackChange} label={t.settings.notifications.trackChange.title} onChange={(trackChange) => updateSettings('notifications', { trackChange })} />
        </Row>
        <Row title={t.settings.notifications.test.title} hint={notificationsHelp(process.platform, t.settings.notifications.help)}>
          <Button onClick={() => ipcRenderer.send(IPC.appAction, 'testNotification')}>{t.settings.notifications.test.button}</Button>
        </Row>
      </Section>

      <Section title={t.settings.accessibility.title}>
        <Row icon="bell" title={t.settings.accessibility.chime.title} hint={t.settings.accessibility.chime.hint(CHIME_INTERVAL_MS / 1000, MAX_CHIMES)}>
          <Switch checked={a11y.adChime} label={t.settings.accessibility.chime.title} onChange={(adChime) => updateSettings('accessibility', { adChime })} />
        </Row>
        <Row icon="volume" title={t.settings.accessibility.chimeVolume.title}>
          <span class="value"><bdi>{t.common.percent(percent(a11y.chimeVolume))}</bdi></span>
          <input type="range" class="hslider" min={0} max={1} step={0.05} value={a11y.chimeVolume} aria-label={t.settings.accessibility.chimeVolume.title}
            aria-valuetext={t.settings.accessibility.chimeVolume.spoken(percent(a11y.chimeVolume))}
            onInput={(e) => updateSettings('accessibility', { chimeVolume: Number((e.target as HTMLInputElement).value) })} />
          <Button onClick={() => playChime(a11y.chimeVolume)}>{t.common.play}</Button>
        </Row>
        <Row icon="textSize" title={t.settings.accessibility.scale.title} hint={t.settings.accessibility.scale.hint}>
          <select class="select" aria-label={t.settings.accessibility.scale.title} value={String(a11y.uiScale)}
            onChange={(e) => updateSettings('accessibility', { uiScale: Number((e.target as HTMLSelectElement).value) })}>
            {UI_SCALES.map((v) => (
              <option key={v} value={String(v)}>{t.settings.accessibility.scale.option(percent(v), v === 1)}</option>
            ))}
          </select>
        </Row>
        <Row icon="palette" title={t.settings.accessibility.contrast.title} hint={t.settings.accessibility.contrast.hint}>
          <Switch checked={a11y.highContrast} label={t.settings.accessibility.contrast.title} onChange={(highContrast) => updateSettings('accessibility', { highContrast })} />
        </Row>
        <Row icon="sparkle" title={t.settings.accessibility.motion.title} hint={t.settings.accessibility.motion.hint}>
          <Switch checked={a11y.reduceMotion} label={t.settings.accessibility.motion.title} onChange={(reduceMotion) => updateSettings('accessibility', { reduceMotion })} />
        </Row>
        <Row icon="info" title={t.settings.accessibility.announce.title} hint={t.settings.accessibility.announce.hint}>
          <Switch checked={a11y.announce} label={t.settings.accessibility.announce.title} onChange={(announce) => updateSettings('accessibility', { announce })} />
        </Row>
      </Section>

      <Section
        title={t.settings.discord.title}
        aside={
          discord.enabled && (
            <span class={`status ${discord.connected ? 'ok' : ''}`}>
              <span class="dot" /> {discord.connected ? t.settings.discord.connected : t.settings.discord.waiting}
            </span>
          )
        }
      >
        <Row icon="chat" title={t.privacy.discord.title} hint={t.settings.discord.hint(t.privacy.discord.hint)}>
          <Switch checked={s.discord.enabled} label={t.settings.discord.switchLabel} onChange={(enabled) => updateSettings('discord', { enabled })} />
        </Row>
        <Row title={t.settings.discord.paused.title} hint={t.settings.discord.paused.hint}>
          <Switch checked={s.discord.showWhenPaused} label={t.settings.discord.paused.title} onChange={(showWhenPaused) => updateSettings('discord', { showWhenPaused })} />
        </Row>
      </Section>

      <Section title={t.settings.privacyTitle}>
        <Row icon="lyrics" title={t.privacy.lyrics.title} hint={t.privacy.lyrics.hint}>
          <Switch checked={s.privacy.onlineLyrics} label={t.privacy.lyrics.title} onChange={(onlineLyrics) => updateSettings('privacy', { onlineLyrics })} />
        </Row>
        <Row title={t.privacy.unison.title} hint={t.privacy.unison.hint}>
          <Switch
            checked={s.privacy.onlineLyrics && s.privacy.unison}
            disabled={!s.privacy.onlineLyrics}
            label={t.privacy.unison.title}
            onChange={(unison) => updateSettings('privacy', { unison, unisonAsked: true })}
          />
        </Row>
        <Row icon="people" title={t.privacy.rooms.title} hint={t.privacy.rooms.hint}>
          <Switch checked={s.privacy.rooms} label={t.privacy.rooms.title} onChange={(rooms) => updateSettings('privacy', { rooms })} />
        </Row>
        <Row icon="stats" title={t.privacy.stats.title} hint={t.privacy.stats.hint}>
          <Switch checked={s.privacy.stats} label={t.privacy.stats.title} onChange={(stats) => updateSettings('privacy', { stats })} />
        </Row>
        <Row icon="reset" title={t.privacy.updates.title} hint={t.privacy.updates.hint}>
          <Switch checked={s.privacy.updateChecks} label={t.privacy.updates.title} onChange={(updateChecks) => updateSettings('privacy', { updateChecks })} />
        </Row>
        <Row icon="lock" title={t.settings.noTracking.title} hint={t.settings.noTracking.hint}>
          <Button onClick={() => ipcRenderer.send(IPC.appAction, 'privacyPolicy')}>{t.settings.noTracking.button}</Button>
        </Row>
        <Row icon="delete" title={t.settings.deleteData.title} hint={t.settings.deleteData.hint}>
          {confirmDelete ? (
            <>
              <Button onClick={() => setConfirmDelete(false)}>{t.common.cancel}</Button>
              <Button danger onClick={() => ipcRenderer.send(IPC.appAction, 'deleteAllData')}>{t.settings.deleteData.confirm}</Button>
            </>
          ) : (
            <Button danger onClick={() => setConfirmDelete(true)}>{t.settings.deleteData.ask}</Button>
          )}
        </Row>
      </Section>

      <Section title={t.settings.window.title}>
        <Row icon="window" title={t.settings.window.tray.title} hint={t.settings.window.tray.hint}>
          <Switch checked={s.tray.closeToTray} label={t.settings.window.tray.label} onChange={(closeToTray) => updateSettings('tray', { closeToTray })} />
        </Row>
        <Row icon="mini" title={t.settings.window.mini.title} hint={fill(t.settings.window.mini.hint, { keys: <Keys accelerator={s.shortcuts.miniPlayer.accelerator} muted /> })}>
          <Button onClick={() => ipcRenderer.send(IPC.appAction, 'miniPlayer')}>{t.common.open}</Button>
        </Row>
        <Row title={t.settings.window.miniPosition.title} hint={t.settings.window.miniPosition.hint}>
          <Button onClick={() => ipcRenderer.send(IPC.appAction, 'resetMiniPosition')}>{t.common.reset}</Button>
        </Row>
        <Row icon="bolt" title={t.common.performanceMode} hint={t.common.performanceHint}>
          <Switch checked={s.ui.performanceMode} label={t.common.performanceMode} onChange={(performanceMode) => updateSettings('ui', { performanceMode })} />
        </Row>
        <Row icon="play" title={t.settings.window.layout.title} hint={t.settings.window.layout.hint}>
          <select class="select" aria-label={t.settings.window.layout.title} value={s.ui.playerLayout}
            onChange={(e) => updateSettings('ui', { playerLayout: playerLayout((e.target as HTMLSelectElement).value) })}>
            {PLAYER_LAYOUTS.map((l) => <option key={l.id} value={l.id}>{t.settings.window.layout.options[l.id]}</option>)}
          </select>
        </Row>
      </Section>

      <Section title={t.settings.help.title}>
        <Row icon="note" title={t.settings.help.whatsNew.title} hint={t.settings.help.whatsNew.hint}>
          <Button onClick={() => setState({ whatsNew: true, panel: null })}>{t.common.show}</Button>
        </Row>
        <Row icon="sparkle" title={t.settings.help.welcome.title} hint={t.settings.help.welcome.hint}>
          <Button onClick={() => setState({ welcome: true, panel: null })}>{t.common.show}</Button>
        </Row>
        <Row icon="keyboard" title={t.settings.help.shortcuts.title} hint={<Keys accelerator={s.shortcuts.cheatSheet.accelerator} muted />}>
          <Button onClick={() => setState({ cheatSheet: true, panel: null })}>{t.common.show}</Button>
        </Row>
        <Row icon="info" title={t.settings.help.about(version)} hint={t.settings.help.signIn} />
      </Section>
    </div>
  )
}
