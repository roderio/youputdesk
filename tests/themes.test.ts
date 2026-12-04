import { describe, expect, it } from 'vitest'
import { artBackgroundCss, BUILT_IN_THEMES, isTheme, PAGE_MOTION_CSS, safeColor, SPINNER_CSS, themeCss, wantsPageMotion } from '../src/shared/themes'
import { DEFAULT_SETTINGS, withDefaults, type Settings } from '../src/shared/settings'

const midnight = BUILT_IN_THEMES.find((t) => t.id === 'midnight')!

describe('themeCss', () => {
  it('adds nothing for the original YouTube Music look', () => {
    expect(themeCss(BUILT_IN_THEMES[0])).toBe('')
  })
  it('maps theme colours onto YTM variables', () => {
    const css = themeCss(midnight)
    expect(css).toContain(`--ytmusic-general-background-c: ${midnight.background} !important`)
    expect(css).toContain(`--yt-sys-color-baseline--static-brand-red: ${midnight.accent} !important`)
  })
  it('uses the album-art palette for dynamic themes', () => {
    const dynamic = BUILT_IN_THEMES.find((t) => t.dynamic)!
    const css = themeCss(dynamic, { accent: 'hsl(11 68% 66%)', background: 'hsl(11 41% 6%)', surface: 'hsl(11 34% 12%)' })
    expect(css).toContain('--ypd-accent: hsl(11 68% 66%)')
  })
  it('refuses colours that could inject CSS', () => {
    const css = themeCss({ ...midnight, accent: 'red; } body { display: none' })
    expect(css).not.toContain('display: none')
    expect(css).toContain('--ypd-accent: #ff4e45')
  })
})

describe('safeColor / isTheme', () => {
  it('accepts hex, rgb and hsl', () => {
    expect(safeColor('#abc', 'x')).toBe('#abc')
    expect(safeColor('rgba(1, 2, 3, 0.5)', 'x')).toBe('rgba(1, 2, 3, 0.5)')
    expect(safeColor('hsl(11 68% 66%)', 'x')).toBe('hsl(11 68% 66%)')
    expect(safeColor('url(x)', 'x')).toBe('x')
  })
  it('validates imported theme JSON', () => {
    expect(isTheme(midnight)).toBe(true)
    expect(isTheme({ name: 'x' })).toBe(false)
  })
  it('strips quotes from the art URL', () => {
    expect(artBackgroundCss('https://a/b"); x: y; ("')).not.toContain('");')
  })
})

describe('the browse-page gradient', () => {
  // YouTube Music sizes it to half the screen and lets it repeat: invisible on its own black, dark bands on a theme.
  it('stops repeating under a theme', () => {
    const midnight = BUILT_IN_THEMES.find((t) => t.id === 'midnight')!
    expect(themeCss(midnight)).toMatch(/ytmusic-browse-response \.background-gradient\s*\{[^}]*background-repeat:\s*no-repeat !important/)
  })
  // It starts at a hard-coded 60% black over the page's hero image, which kept the top of every page YouTube Music's
  // own dark grey while the theme coloured everything below it.
  it('fades from the theme colour instead of black, so the top of a page matches the rest', () => {
    const dynamic = BUILT_IN_THEMES.find((t) => t.dynamic)!
    const bg = 'hsl(216 27% 6%)'
    const css = themeCss(dynamic, { accent: 'hsl(216 45% 66%)', background: bg, surface: 'hsl(216 23% 12%)' })
    const fade = `linear-gradient(to bottom, color-mix(in srgb, ${bg} 60%, transparent), ${bg}) !important`
    for (const gradient of ['ytmusic-browse-response .background-gradient', 'ytmusic-immersive-carousel-shelf-renderer .background-gradient']) {
      const rule = css.match(new RegExp(`${gradient.replace(/\./g, '\\.')}[^{]*\\{([^}]*)\\}`))?.[1] ?? ''
      expect(rule, gradient).toContain(`background-image: ${fade}`)
    }
  })
  it('leaves YouTube Music\'s own theme alone', () => {
    expect(themeCss(BUILT_IN_THEMES.find((t) => t.original)!)).toBe('')
  })
  // Home's decorative header picture used to be faded out by that gradient. Without it, it sat on top of the album
  // art with a hard edge, so the top of the page showed a different background from the rest.
  it('hides the home page header picture behind the album-art background', () => {
    expect(artBackgroundCss('https://example.com/a.jpg')).toMatch(/ytmusic-browse-response \.immersive-background\s*\{[^}]*display:\s*none !important/)
  })
  it("doesn't paint over the album-art background", () => {
    expect(artBackgroundCss('https://example.com/a.jpg')).toMatch(/ytmusic-browse-response \.background-gradient\s*\{[^}]*background-image:\s*none !important/)
  })
})

describe('page motion', () => {
  const s = (ui: Partial<Settings['ui']>, a11y: Partial<Settings['accessibility']> = {}) =>
    withDefaults(DEFAULT_SETTINGS, { ui, accessibility: a11y })
  it('is on by default and off in Performance mode or with Reduce motion', () => {
    expect(wantsPageMotion(s({}))).toBe(true)
    expect(wantsPageMotion(s({ performanceMode: true }))).toBe(false)
    expect(wantsPageMotion(s({}, { reduceMotion: true }))).toBe(false)
  })
  it('only animates transform and opacity, so it stays on the compositor', () => {
    const frames = [...PAGE_MOTION_CSS.matchAll(/@keyframes[^{]+\{([\s\S]*?\})\s*\}/g)].map((m) => m[1])
    expect(frames.length).toBeGreaterThan(0)
    for (const f of frames) {
      for (const [, prop] of f.matchAll(/([a-z-]+)\s*:/g)) expect(['opacity', 'transform']).toContain(prop)
    }
  })
  it('targets the page sections and the cover cards', () => {
    expect(PAGE_MOTION_CSS).toContain('ytmusic-section-list-renderer')
    expect(PAGE_MOTION_CSS).toContain('ytmusic-two-row-item-renderer')
  })
  // Holding the end state ("both" / "forwards") kept every section, a 100-song list included, on its own GPU layer
  // for as long as the page was open, which made each frame of a playlist page cost 3.4 times as much.
  it('lets go of the sections once they have risen in', () => {
    const fills = [...PAGE_MOTION_CSS.matchAll(/animation:\s*ypd-rise[^;]*;/g)].map((m) => m[0])
    expect(fills.length).toBeGreaterThan(0)
    for (const f of fills) {
      expect(f).toContain('backwards')
      expect(f).not.toMatch(/\b(both|forwards)\b/)
    }
  })
})

describe('offscreen spinners', () => {
  // YouTube Music leaves a loading spinner spinning under finished lists, which redraws the page all the time.
  it('pauses the animations of a spinner marked as off screen', () => {
    expect(SPINNER_CSS).toMatch(/\[ypd-offscreen\][^{]*\{[^}]*animation-play-state:\s*paused !important/)
    expect(SPINNER_CSS).toMatch(/\[ypd-offscreen\] \*/)
  })
})
