import { ipcRenderer } from 'electron'
import { useEffect, useRef, useState } from 'preact/hooks'
import { formatDate, formatNumber } from '../../shared/i18n'
import { IPC } from '../../shared/ipc'
import { allows } from '../../shared/settings'
import type { Period, Stats } from '../../shared/stats'
import { loadVideo } from '../page'
import { drawRecap, listeningTime, periodName, toPng } from '../recap-card'
import { getState, toast, updateSettings, useT, useUi } from '../store'
import { accentOf } from '../theme'
import { Icon } from './icons'
import { Button, Row, Section, Switch } from './ui'

function Chart({ stats }: { stats: Stats }) {
  const t = useT()
  const lang = useUi((s) => s.language)
  const most = Math.max(1, ...stats.bars.map((b) => b.seconds))
  const daily = stats.period === 'week' || stats.period === 'month'
  const label = (at: number, i: number): string => {
    if (stats.period === 'week') return formatDate(lang, at, 'weekday')
    if (stats.period === 'month') return i % 5 === 4 ? formatDate(lang, at, 'day') : ''
    return formatDate(lang, at, 'month')
  }
  return (
    <div class="st-chart">
      {stats.bars.map((b, i) => {
        const when = formatDate(lang, b.at, daily ? 'dayMonth' : 'monthYear')
        const tip = `${when} · ${listeningTime(t, lang, b.seconds)}`
        return (
          <div class="st-col" key={b.at} role="img" aria-label={tip} title={tip}>
            <span class="st-track"><span class="st-bar" style={{ height: `${b.seconds > 0 ? Math.max(3, (b.seconds / most) * 100) : 0}%` }} /></span>
            <span class="st-label">{label(b.at, i)}</span>
          </div>
        )
      })}
    </div>
  )
}

/** The picture to share, with buttons to copy or save it. */
function Recap({ stats, onClose }: { stats: Stats; onClose: () => void }) {
  const t = useT()
  const lang = useUi((s) => s.language)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let gone = false
    setReady(false)
    if (canvas.current) drawRecap(canvas.current, stats, t, lang, accentOf(getState())).then(() => !gone && setReady(true))
    return () => {
      gone = true
    }
  }, [stats, lang])

  const copy = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': await toPng(canvas.current!) })])
      toast(t.stats.copied, 'copy')
    } catch {
      toast(t.stats.imageFailed, 'warning')
    }
  }
  const save = async () => {
    try {
      const url = URL.createObjectURL(await toPng(canvas.current!))
      const a = document.createElement('a')
      a.href = url
      a.download = `youputdesk-recap-${stats.period}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      toast(t.stats.imageFailed, 'warning')
    }
  }
  return (
    <div class="st-recap">
      <canvas ref={canvas} role="img" aria-label={`${t.stats.recapTitle}: ${periodName(t, stats.period)}`} />
      <div class="actions">
        <Button primary icon="copy" disabled={!ready} onClick={copy}>{t.stats.copyImage}</Button>
        <Button icon="down" disabled={!ready} onClick={save}>{t.stats.saveImage}</Button>
        <Button onClick={onClose}>{t.common.close}</Button>
      </div>
    </div>
  )
}

export function StatsPanel() {
  const t = useT()
  const lang = useUi((s) => s.language)
  const on = useUi((s) => allows(s.settings, 'stats'))
  const song = useUi((s) => s.player?.videoId)
  const roomed = useUi((s) => s.room.phase !== 'idle')
  const [period, setPeriod] = useState<Period>('week')
  const [stats, setStats] = useState<Stats | null>(null)
  const [recap, setRecap] = useState<Stats | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [cleared, setCleared] = useState(0)

  // Again whenever the song changes, since that's when a play is added.
  useEffect(() => {
    let gone = false
    ipcRenderer.invoke(IPC.statsGet, period).then((s: Stats | null) => !gone && setStats(s)).catch(() => {})
    return () => {
      gone = true
    }
  }, [period, song, on, cleared])

  const pick = (p: Period) => {
    setPeriod(p)
    setRecap(null)
  }
  const clear = async () => {
    setConfirming(false)
    try {
      await ipcRenderer.invoke(IPC.statsClear)
      setRecap(null)
      setCleared((n) => n + 1)
      toast(t.stats.cleared, 'delete')
    } catch {
      toast(t.stats.clearFailed, 'warning')
    }
  }

  if (!stats) return <div class="panel-body" />
  if (!on && !stats.any) {
    return (
      <div class="panel-body">
        <div class="hero-title">{t.stats.intro.title}</div>
        <p class="lead">{t.stats.intro.text}</p>
        <div class="note"><Icon name="lock" size={16} /><span>{t.stats.intro.privacy}</span></div>
        <div class="actions"><Button primary icon="check" onClick={() => updateSettings('privacy', { stats: true })}>{t.stats.intro.start}</Button></div>
      </div>
    )
  }

  const count = (n: number) => formatNumber(lang, n)
  return (
    <div class="panel-body stats">
      <div class="chips" role="group" aria-label={t.stats.period}>
        {(['week', 'month', ...stats.years, 'all'] as Period[]).map((p) => (
          <button type="button" key={p} class={`chip ${p === period ? 'selected' : ''}`} aria-pressed={p === period} onClick={() => pick(p)}>
            {periodName(t, p)}
          </button>
        ))}
      </div>

      {stats.plays === 0 ? (
        <p class="lead">{stats.any ? t.stats.emptyPeriod : t.stats.empty}</p>
      ) : (
        <>
          <div>
            <div class="st-time">{listeningTime(t, lang, stats.seconds)}</div>
            <div class="hero-sub">{t.stats.time}</div>
          </div>
          <Chart stats={stats} />
          <dl class="st-tiles">
            {([[t.stats.plays, stats.plays], [t.stats.songs, stats.songs], [t.stats.artists, stats.artists]] as const).map(([label, n]) => (
              <div key={label}><dt>{label}</dt><dd>{count(n)}</dd></div>
            ))}
          </dl>
          {recap ? <Recap stats={recap} onClose={() => setRecap(null)} /> : (
            <div class="actions"><Button primary icon="sparkle" onClick={() => setRecap(stats)}>{t.stats.makeRecap}</Button></div>
          )}
          <div class="st-lists">
            <Section title={t.stats.topSongs}>
              {stats.topSongs.map((s, i) => (
                <button type="button" class="st-item" key={s.id + s.title} disabled={roomed} aria-label={t.stats.playSong(s.title)} onClick={() => loadVideo(s.id)}>
                  <span class="num">{count(i + 1)}</span>
                  {s.art ? <img src={s.art} alt="" loading="lazy" /> : <span class="st-noart"><Icon name="note" size={18} /></span>}
                  <span class="st-text"><bdi class="st-name">{s.title}</bdi><bdi class="st-sub">{s.artist}</bdi></span>
                  <span class="value">{t.stats.playCount(s.plays)}</span>
                </button>
              ))}
            </Section>
            {stats.topArtists.length > 0 && (
              <Section title={t.stats.topArtists}>
                {stats.topArtists.map((a, i) => (
                  <div class="st-item" key={a.name}>
                    <span class="num">{count(i + 1)}</span>
                    <span class="st-text"><bdi class="st-name">{a.name}</bdi></span>
                    <span class="value">{listeningTime(t, lang, a.seconds)}</span>
                  </div>
                ))}
              </Section>
            )}
          </div>
        </>
      )}

      <Section title={t.stats.history}>
        <Row icon="stats" title={t.privacy.stats.title} hint={t.privacy.stats.hint}>
          <Switch checked={on} label={t.privacy.stats.title} onChange={(stats) => updateSettings('privacy', { stats })} />
        </Row>
        {stats.any && (
          <Row icon="delete" title={t.stats.clear.title} hint={t.stats.clear.hint}>
            {confirming ? (
              <>
                <Button onClick={() => setConfirming(false)}>{t.common.cancel}</Button>
                <Button danger onClick={clear}>{t.stats.clear.confirm}</Button>
              </>
            ) : (
              <Button danger onClick={() => setConfirming(true)}>{t.settings.deleteData.ask}</Button>
            )}
          </Row>
        )}
      </Section>
    </div>
  )
}
