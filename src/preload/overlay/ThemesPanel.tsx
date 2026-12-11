import { useState } from 'preact/hooks'
import { BUILT_IN_THEMES, FONTS, isTheme, safeColor, themeName, type Theme } from '../../shared/themes'
import { getState, setState, toast, updateSettings, useT, useUi } from '../store'
import { activeTheme, allThemes } from '../theme'
import { Icon } from './icons'
import { Button, IconButton, Row, Section, Switch } from './ui'

const BUILTIN_IDS = new Set(BUILT_IN_THEMES.map((t) => t.id))

function Swatch({ theme, palette }: { theme: Theme; palette?: { accent: string; background: string; surface: string } | null }) {
  const c = theme.dynamic && palette ? palette : theme
  return (
    <div class={`swatch ${theme.dynamic ? 'dynamic' : ''}`} style={{ background: c.background }}>
      <span class="sw-side" style={{ background: c.surface }} />
      <span class="sw-card" style={{ background: c.surface }} />
      <span class="sw-card" style={{ background: c.surface }} />
      <span class="sw-bar" style={{ background: c.surface }}>
        <span class="sw-progress" style={{ background: c.accent }} />
      </span>
      {theme.dynamic && <span class="sw-badge"><Icon name="sparkle" size={14} /></span>}
    </div>
  )
}

const COLOR_FIELDS = ['accent', 'background', 'surface', 'text'] as const

/** <input type=color> only takes #rrggbb. */
const toHex = (c: string): string => (/^#[0-9a-f]{6}$/i.test(c) ? c : /^#[0-9a-f]{3}$/i.test(c) ? `#${[...c.slice(1)].map((x) => x + x).join('')}` : '#000000')

function Editor({ draft }: { draft: Theme }) {
  const t = useT()
  const isNew = !getState().settings.theme.custom.some((t) => t.id === draft.id)
  const set = (patch: Partial<Theme>) => setState({ draftTheme: { ...draft, ...patch } })
  const save = () => {
    const theme: Theme = { ...draft, name: draft.name.trim().slice(0, 32) || t.themes.myTheme, dynamic: false, original: false }
    const custom = getState().settings.theme.custom.filter((t) => t.id !== theme.id)
    updateSettings('theme', { custom: [...custom, theme], id: theme.id })
    setState({ draftTheme: null })
    toast(t.themes.saved(theme.name), 'check')
  }
  return (
    <div class="editor">
      <div class="editor-head">
        <input class="text title-input" value={draft.name} maxLength={32} aria-label={t.themes.nameLabel}
          onInput={(e) => set({ name: (e.target as HTMLInputElement).value })} />
        <span class="live-badge">{t.themes.livePreview}</span>
      </div>
      {COLOR_FIELDS.map((key) => (
        <label class="color-row" key={key}>
          <input type="color" value={toHex(draft[key])} onInput={(e) => set({ [key]: (e.target as HTMLInputElement).value })} />
          <span>{t.themes.colors[key]}</span>
          <code>{toHex(draft[key])}</code>
        </label>
      ))}
      <Row title={t.themes.corners.title} hint={t.themes.corners.hint}>
        <span class="value"><bdi dir="ltr">{draft.radius ?? 0}px</bdi></span>
        <input type="range" class="hslider" min={0} max={24} value={draft.radius ?? 0}
          onInput={(e) => set({ radius: Number((e.target as HTMLInputElement).value) })} />
      </Row>
      <Row title={t.themes.font.title}>
        <select class="select" value={draft.font ?? ''} onChange={(e) => set({ font: (e.target as HTMLSelectElement).value || undefined })}>
          <option value="">{t.themes.font.default}</option>
          {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </Row>
      <div class="actions">
        <Button primary icon="check" onClick={save}>{isNew ? t.themes.saveTheme : t.themes.saveChanges}</Button>
        <Button onClick={() => setState({ draftTheme: null })}>{t.common.cancel}</Button>
      </div>
    </div>
  )
}

export function ThemesPanel() {
  const t = useT()
  const s = useUi((x) => x)
  const [importing, setImporting] = useState(false)
  const [importText, setImportText] = useState('')
  const themes = allThemes(s)
  const selected = s.settings.theme.id
  const draft = s.draftTheme

  const newTheme = () => {
    const base = activeTheme(s)
    const colors = base.dynamic && s.palette ? s.palette : base
    setState({
      draftTheme: {
        id: `custom-${Date.now().toString(36)}`, name: t.themes.myTheme,
        accent: colors.accent.startsWith('#') ? colors.accent : '#ff4e45',
        background: colors.background.startsWith('#') ? colors.background : '#0b0b10',
        surface: colors.surface.startsWith('#') ? colors.surface : '#17171f',
        text: base.text, radius: base.radius ?? 8, font: base.font,
      },
    })
  }
  const remove = (theme: Theme) => {
    updateSettings('theme', {
      custom: s.settings.theme.custom.filter((x) => x.id !== theme.id),
      ...(selected === theme.id ? { id: 'original' } : {}),
    })
    toast(t.themes.deleted(theme.name), 'delete')
  }
  const exportTheme = async () => {
    const active = activeTheme(s)
    await navigator.clipboard.writeText(JSON.stringify({ ...active, original: undefined }, null, 2))
    toast(t.themes.copied, 'copy')
  }
  const importTheme = () => {
    try {
      const parsed: unknown = JSON.parse(importText)
      if (!isTheme(parsed)) throw new Error('not a theme')
      const theme: Theme = {
        id: `custom-${Date.now().toString(36)}`,
        name: String(parsed.name).slice(0, 32),
        accent: safeColor(parsed.accent, '#ff4e45'),
        background: safeColor(parsed.background, '#0b0b10'),
        surface: safeColor(parsed.surface, '#17171f'),
        text: safeColor(parsed.text, '#ffffff'),
        radius: typeof parsed.radius === 'number' ? parsed.radius : undefined,
        font: typeof parsed.font === 'string' ? parsed.font : undefined,
      }
      updateSettings('theme', { custom: [...s.settings.theme.custom, theme], id: theme.id })
      setImporting(false)
      setImportText('')
      toast(t.themes.imported(theme.name), 'check')
    } catch {
      toast(t.themes.invalid, 'warning')
    }
  }

  return (
    <div class="panel-body themes">
      {draft ? (
        <Editor draft={draft} />
      ) : (
        <>
          <div class="theme-grid">
            {themes.map((theme) => (
              <div key={theme.id} class={`theme-card ${theme.id === selected ? 'selected' : ''}`}>
                <button type="button" class="theme-pick" onClick={() => updateSettings('theme', { id: theme.id })} aria-pressed={theme.id === selected}>
                  <Swatch theme={theme} palette={s.palette} />
                  <span class="theme-name">
                    {theme.id === selected && <Icon name="check" size={16} />}
                    {themeName(theme, t.themes.names)}
                  </span>
                </button>
                {!BUILTIN_IDS.has(theme.id) && (
                  <span class="theme-tools">
                    <IconButton icon="edit" size={16} label={t.themes.edit} onClick={() => setState({ draftTheme: { ...theme } })} />
                    <IconButton icon="delete" size={16} label={t.themes.delete} onClick={() => remove(theme)} />
                  </span>
                )}
              </div>
            ))}
            <button type="button" class="theme-card new" onClick={newTheme}>
              <Icon name="add" size={28} />
              <span>{t.themes.create}</span>
            </button>
          </div>

          <Section title={t.themes.effects.title}>
            <Row icon="sparkle" title={t.themes.effects.art.title} hint={t.themes.effects.art.hint}>
              <Switch checked={s.settings.theme.artBackground} label={t.themes.effects.art.title}
                onChange={(artBackground) => updateSettings('theme', { artBackground })} />
            </Row>
            <Row icon="bolt" title={t.common.performanceMode} hint={t.common.performanceHint}>
              <Switch checked={s.settings.ui.performanceMode} label={t.common.performanceMode}
                onChange={(performanceMode) => updateSettings('ui', { performanceMode })} />
            </Row>
          </Section>

          <Section title={t.themes.share.title}>
            {importing ? (
              <div class="import">
                <textarea class="text" rows={5} placeholder={t.themes.share.paste} value={importText}
                  onInput={(e) => setImportText((e.target as HTMLTextAreaElement).value)} />
                <div class="actions">
                  <Button primary icon="check" onClick={importTheme} disabled={!importText.trim()}>{t.themes.share.import}</Button>
                  <Button onClick={() => setImporting(false)}>{t.common.cancel}</Button>
                </div>
              </div>
            ) : (
              <div class="actions">
                <Button icon="copy" onClick={exportTheme}>{t.themes.share.copy}</Button>
                <Button icon="paste" onClick={() => setImporting(true)}>{t.themes.share.importTheme}</Button>
              </div>
            )}
          </Section>
        </>
      )}
    </div>
  )
}
