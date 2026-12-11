import { describe, expect, it, vi } from 'vitest'
import { matchPreset, PRESETS } from '../src/shared/eq'
import { allows, DEFAULT_SETTINGS, needsUnisonQuestion, PAGE_WRITABLE, PLAYER_LAYOUTS, playerLayout, privacyChoices, withDefaults, type Settings } from '../src/shared/settings'
import { defaultCloseToTray } from '../src/shared/platform'

describe('withDefaults', () => {
  it('defaults the language to auto and leaves the YouTube Music language unknown', () => {
    const merged = withDefaults(DEFAULT_SETTINGS, {})
    expect(merged.ui.language).toBe('auto')
    expect(merged.ytm.language).toBe('')
  })
  it('fills keys added in newer versions without touching stored values', () => {
    const stored = { eq: { enabled: true }, theme: { id: 'midnight' } }
    const merged = withDefaults(DEFAULT_SETTINGS, stored)
    expect(merged.eq.enabled).toBe(true)
    expect(merged.eq.bands).toHaveLength(10)
    expect(merged.theme.id).toBe('midnight')
    expect(merged.shortcuts.playPause.accelerator).toBe('Ctrl+Alt+Space')
  })
  it('fills accessibility and mini player settings for older stored settings', () => {
    const merged = withDefaults(DEFAULT_SETTINGS, { notifications: { ads: false } })
    expect(merged.accessibility).toEqual(DEFAULT_SETTINGS.accessibility)
    expect(merged.accessibility.adChime).toBe(false)
    expect(merged.mini.pinned).toBe(false)
    expect(merged.notifications.ads).toBe(false)
  })
  it('turns smooth transitions on for people upgrading, keeping their saved volume', () => {
    const merged = withDefaults(DEFAULT_SETTINGS, { playback: { volume: 40 } })
    expect(merged.playback).toEqual({ volume: 40, smoothTransitions: true, fadeSeconds: 3, fadeInSeconds: 1, skipSilence: true })
  })
  it('asks existing users for privacy consent, and keeps Discord off until they give it', () => {
    const merged = withDefaults(DEFAULT_SETTINGS, { discord: { enabled: true }, onboarding: { done: true } })
    expect(merged.privacy.consented).toBe(false)
    expect(allows(merged, 'onlineLyrics')).toBe(false)
    expect(allows(merged, 'updateChecks')).toBe(false)
    // Their choice is kept, but main only connects once consented is true.
    expect(merged.discord.enabled).toBe(true)
  })
  it('shares nothing by default', () => {
    expect(DEFAULT_SETTINGS.discord.enabled).toBe(false)
    expect(allows(DEFAULT_SETTINGS, 'onlineLyrics')).toBe(false)
    expect(allows(DEFAULT_SETTINGS, 'updateChecks')).toBe(false)
    const consented = withDefaults(DEFAULT_SETTINGS, { privacy: { consented: true, onlineLyrics: false } })
    expect(allows(consented, 'onlineLyrics')).toBe(false)
    expect(allows(consented, 'updateChecks')).toBe(true)
  })
  it('keeps stored arrays as-is', () => {
    const merged = withDefaults(DEFAULT_SETTINGS, { eq: { bands: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] } })
    expect(merged.eq.bands[9]).toBe(10)
  })
})

describe('matchPreset', () => {
  it('recognises built-in and custom presets', () => {
    expect(matchPreset([...PRESETS.Rock], {})).toBe('Rock')
    expect(matchPreset([1, 1, 1, 1, 1, 1, 1, 1, 1, 1], { Mine: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1] })).toBe('Mine')
    expect(matchPreset([9, 0, 0, 0, 0, 0, 0, 0, 0, 0], {})).toBeNull()
  })
})

describe('close-to-tray default', () => {
  it('is off on Linux, where GNOME may have no tray', async () => {
    const real = Object.getOwnPropertyDescriptor(process, 'platform')!
    Object.defineProperty(process, 'platform', { value: 'linux' })
    try {
      vi.resetModules()
      const { DEFAULT_SETTINGS: linux } = await import('../src/shared/settings')
      expect(linux.tray.closeToTray).toBe(false)
    } finally {
      Object.defineProperty(process, 'platform', real)
      vi.resetModules()
    }
  })
  it('is on on Windows', () => expect(defaultCloseToTray('win32')).toBe(true))
})

describe('Unison consent', () => {
  const s = (privacy: Partial<Settings['privacy']>) => withDefaults(DEFAULT_SETTINGS, { privacy })
  it('defaults both new fields to false, also for settings saved by older versions', () => {
    expect(DEFAULT_SETTINGS.privacy).toMatchObject({ unison: false, unisonAsked: false })
    expect(s({ consented: true, onlineLyrics: true }).privacy).toMatchObject({ unison: false, unisonAsked: false })
  })
  it('allows Unison only with consent, online lyrics and unison all on', () => {
    expect(allows(s({ consented: true, onlineLyrics: true, unison: true }), 'unison')).toBe(true)
    expect(allows(s({ consented: true, onlineLyrics: false, unison: true }), 'unison')).toBe(false)
    expect(allows(s({ consented: false, onlineLyrics: true, unison: true }), 'unison')).toBe(false)
    expect(allows(s({ consented: true, onlineLyrics: true, unison: false }), 'unison')).toBe(false)
  })
  it('asks once: only when lyrics are on and the question was never answered', () => {
    expect(needsUnisonQuestion(s({ consented: true, onlineLyrics: true }))).toBe(true)
    expect(needsUnisonQuestion(s({ consented: true, onlineLyrics: true, unisonAsked: true }))).toBe(false)
    expect(needsUnisonQuestion(s({ consented: true, onlineLyrics: false }))).toBe(false)
    expect(needsUnisonQuestion(s({ consented: false, onlineLyrics: true }))).toBe(false)
  })
})

describe('privacyChoices', () => {
  it('turns Unison on with online lyrics on the first-launch screen, which names both services', () => {
    expect(privacyChoices(true, true)).toEqual({ consented: true, onlineLyrics: true, unison: true, unisonAsked: true, updateChecks: true })
  })
  it('leaves Unison unasked when lyrics stay off, so turning them on later asks', () => {
    expect(privacyChoices(false, false)).toEqual({ consented: true, onlineLyrics: false, updateChecks: false })
  })
})

describe('Listening Rooms settings', () => {
  it('keeps rooms off, also for people upgrading, until they turn them on', () => {
    expect(DEFAULT_SETTINGS.privacy.rooms).toBe(false)
    expect(withDefaults(DEFAULT_SETTINGS, { privacy: { consented: true } }).privacy.rooms).toBe(false)
    expect(allows(withDefaults(DEFAULT_SETTINGS, { privacy: { consented: true, rooms: true } }), 'rooms')).toBe(true)
    expect(allows(withDefaults(DEFAULT_SETTINGS, { privacy: { consented: false, rooms: true } }), 'rooms')).toBe(false)
  })
  it('lets the page set your display name, but never the client ID', () => {
    expect(PAGE_WRITABLE).toContain('room')
    expect(PAGE_WRITABLE).not.toContain('roomClient')
    expect(DEFAULT_SETTINGS.room.name).toBe('')
    expect(DEFAULT_SETTINGS.roomClient.id).toBe('')
  })
  it('queueIncludesPicks defaults to false', () => {
    expect(DEFAULT_SETTINGS.room.queueIncludesPicks).toBe(false)
    expect(withDefaults(DEFAULT_SETTINGS, { room: { name: 'Sam' } }).room).toEqual({ name: 'Sam', queueIncludesPicks: false })
  })
})

describe('player layout', () => {
  it('gives everyone the new player by default, including people upgrading', () => {
    expect(DEFAULT_SETTINGS.ui.playerLayout).toBe('new')
    expect(withDefaults(DEFAULT_SETTINGS, { ui: { performanceMode: true } }).ui).toEqual({ performanceMode: true, playerLayout: 'new', language: 'auto' })
  })
  it("keeps YouTube Music's choice for people who picked it", () => {
    expect(withDefaults(DEFAULT_SETTINGS, { ui: { performanceMode: false, playerLayout: 'auto' } }).ui.playerLayout).toBe('auto')
  })
  it('lists both layouts, New first', () => {
    expect(PLAYER_LAYOUTS.map((l) => l.id)).toEqual(['new', 'auto'])
  })
})

describe('playerLayout', () => {
  it("reads a stored layout defensively: only 'auto' means YouTube Music's choice", () => {
    expect(playerLayout('auto')).toBe('auto')
    expect(playerLayout('new')).toBe('new')
    expect(playerLayout(undefined)).toBe('new')
    expect(playerLayout('classic')).toBe('new')
  })
})
