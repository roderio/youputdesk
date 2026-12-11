// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { h, render } from 'preact'
import { describe, expect, it, vi } from 'vitest'
import { formatNumber, formatSigned } from '../src/shared/i18n'
import { STYLES } from '../src/preload/overlay/styles'

vi.mock('electron', () => ({ ipcRenderer: { invoke: () => Promise.resolve(), send: () => {}, on: () => {} } }))

import { Icon } from '../src/preload/overlay/icons'
import { Keys } from '../src/preload/overlay/ui'
import { EqPanel } from '../src/preload/overlay/EqPanel'
import { initState, type UiState } from '../src/preload/store'
import { DEFAULT_SETTINGS } from '../src/shared/settings'

/** A physical side or text direction in CSS: these should be logical (start/end) so the layout mirrors. */
const PHYSICAL = /(^|[\s{;])(left|right)\s*:|(margin|padding|border)-(left|right)|text-align:\s*(left|right)|transform-origin:\s*(left|right)|\bfloat:/

/** Lines that stay physical on purpose; each needs a reason. */
const ALLOWED: Array<[RegExp, string]> = [
  [/left: 50%/, 'centring: left 50% with translate(-50%)'],
  [/top: 72px; right: 12px|translateX\(calc\(100%|ytm-rtl|translateX\(calc\(-100%/, 'the drawer sits on the side YouTube Music uses, not ours'],
  [/\.db-scale|\.vslider|\.bands/, 'EQ: the frequency axis and its dB scale stay left to right'],
  [/\.sw-|\.swatch/, 'theme swatch draws YouTube Music itself, not our layout'],
  [/\.global-toggle\[data-tip\]/, 'tooltip pinned to the button edge, with an explicit rtl pair'],
  [/:host\(\[dir=rtl\]\)/, 'the rtl overrides themselves'],
  [/:dir\(rtl\)/, 'per-line direction of song text'],
  [/\.lyrics\.synced p \{/, 'transform origin of a line follows its own script via :dir()'],
  [/\.lyrics\.synced p\.right/, 'second singer: text-align end, origin by :dir()'],
  [/\.fill \{|\.progress::before|top: 3px; right: 3px|transform-origin: left; transform: scaleX\(0\)|\.controls|\.times/, 'mini player and updater: seek/progress bars and controls keep their direction'],
  [/:root\[dir=rtl\]/, 'rtl overrides of the small windows'],
]

const offenders = (css: string): string[] =>
  css.split('\n').filter((l) => PHYSICAL.test(l) && !ALLOWED.some(([re]) => re.test(l)))

const SMALL = ['mini/mini.css', 'offline/offline.css', 'updater/updater.css']

describe('physical left/right in styles', () => {
  it('the overlay styles use logical properties', () => {
    expect(offenders(STYLES)).toEqual([])
  })
  for (const f of SMALL) {
    it(`${f} uses logical properties`, () => {
      expect(offenders(readFileSync(`src/renderer/${f}`, 'utf8'))).toEqual([])
    })
  }
  it('the drawer follows the YouTube Music direction and the flip class follows our language', () => {
    expect(STYLES).toMatch(/:host\(\[dir=rtl\]\) \.flip\s*\{\s*transform:\s*scaleX\(-1\)/)
    expect(STYLES).toMatch(/:host\(\.ytm-rtl\) \.drawer/)
  })
  it('the font stacks have an Arabic-capable fallback', () => {
    for (const css of [STYLES, ...SMALL.map((f) => readFileSync(`src/renderer/${f}`, 'utf8'))]) {
      expect(css).toContain('"Noto Sans Arabic"')
    }
  })
})

describe('Keys', () => {
  it('stays left to right so Ctrl+Alt+L does not reverse', () => {
    initState({ language: 'ar' } as UiState)
    const box = document.createElement('div')
    render(h(Keys, { accelerator: 'Ctrl+Alt+L' }), box)
    expect(box.querySelector('.keys')?.getAttribute('dir')).toBe('ltr')
  })
})

describe('directional icons', () => {
  const cls = (name: string): string => {
    const box = document.createElement('div')
    render(h(Icon, { name }), box)
    return box.querySelector('svg')?.getAttribute('class') ?? ''
  }
  it('next and previous flip in rtl', () => {
    expect(cls('next')).toContain('flip')
    expect(cls('previous')).toContain('flip')
  })
  it('play, pause and others do not', () => {
    expect(cls('play')).not.toContain('flip')
    expect(cls('pause')).not.toContain('flip')
    expect(cls('close')).not.toContain('flip')
  })
})

describe('formatSigned', () => {
  it('matches the old English rendering', () => {
    expect(formatSigned('en', 3, 1)).toBe('+3')
    expect(formatSigned('en', 2.5, 1)).toBe('+2.5')
    expect(formatSigned('en', -3, 1)).toBe(formatNumber('en', -3, 1))
    expect(formatSigned('en', 0, 1)).toBe('0')
  })
  it('uses Western digits in Arabic and Kurdish', () => {
    expect(formatSigned('ar', 3, 1)).toBe('+3')
    expect(formatSigned('ckb', 3, 1)).toBe('+3')
  })
})

describe('EQ values in right-to-left text', () => {
  it('isolates every signed value and value with a unit, English text unchanged', () => {
    initState({ language: 'ar', settings: { ...DEFAULT_SETTINGS, eq: { ...DEFAULT_SETTINGS.eq, bass: 3, preamp: 2 } }, player: null } as unknown as UiState)
    const box = document.createElement('div')
    render(h(EqPanel, null), box)
    const values = [...box.querySelectorAll('.value')]
    const texts = values.map((v) => v.textContent)
    expect(texts).toContain('+3 dB')
    expect(texts).toContain('+2 dB')
    for (const v of values) expect(v.querySelector('bdi[dir="ltr"]')).not.toBeNull()
  })
})
