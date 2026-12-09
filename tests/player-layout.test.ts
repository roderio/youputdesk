// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { forceFlagsInPage, NEW_PLAYER_FLAGS } from '../src/preload/player-layout'

type Cfg = { data_: Record<string, unknown>; set: (...a: unknown[]) => unknown }
const win = window as unknown as { ytcfg?: Cfg }
const flags = (): Record<string, unknown> => win.ytcfg!.data_.EXPERIMENT_FLAGS as Record<string, unknown>

/** YouTube Music's own ytcfg: set() merges top-level keys, so a later EXPERIMENT_FLAGS replaces the whole list. */
function pageConfig(): Cfg {
  const cfg: Cfg = {
    data_: {},
    set(...a: unknown[]) {
      if (typeof a[0] === 'string') cfg.data_[a[0]] = a[1]
      else Object.assign(cfg.data_, a[0])
      return 'ok'
    },
  }
  return cfg
}

/** The parser adding a script, which is when the page's config scripts have just run. */
async function scriptAdded() {
  document.head.appendChild(document.createElement('script'))
  await Promise.resolve()
}

/** The app starts while the page is still loading; DOMContentLoaded ends the watching. */
const setLoading = (loading: boolean) =>
  Object.defineProperty(document, 'readyState', { configurable: true, get: () => (loading ? 'loading' : 'complete') })

beforeEach(() => setLoading(true))
afterEach(() => {
  document.dispatchEvent(new Event('DOMContentLoaded'))
  setLoading(false)
  delete win.ytcfg
  document.head.innerHTML = ''
})

describe('forceFlagsInPage', () => {
  it('forces the new player flag', () => {
    expect(NEW_PLAYER_FLAGS).toEqual(['music_web_enable_wiz_miniplayer'])
  })

  it("switches the flags on in a config that's already there, keeping YouTube Music's own", () => {
    win.ytcfg = pageConfig()
    win.ytcfg.set({ EXPERIMENT_FLAGS: { web_modern_buttons: true } })
    forceFlagsInPage(['music_web_enable_wiz_miniplayer'])
    expect(flags()).toEqual({ web_modern_buttons: true, music_web_enable_wiz_miniplayer: true })
  })

  it('switches them on in a config the page sets up after the app started', async () => {
    forceFlagsInPage(['music_web_enable_wiz_miniplayer'])
    win.ytcfg = pageConfig()
    win.ytcfg.set({ EXPERIMENT_FLAGS: { web_modern_buttons: true } })
    await scriptAdded()
    expect(flags().music_web_enable_wiz_miniplayer).toBe(true)
  })

  it('keeps them on when a later ytcfg.set replaces the whole flag list', async () => {
    forceFlagsInPage(['music_web_enable_wiz_miniplayer'])
    win.ytcfg = pageConfig()
    await scriptAdded()
    const answer = win.ytcfg.set({ EXPERIMENT_FLAGS: { other_flag: true } })
    expect(answer).toBe('ok')
    expect(flags()).toEqual({ other_flag: true, music_web_enable_wiz_miniplayer: true })
    win.ytcfg.set('EXPERIMENT_FLAGS', {})
    expect(flags()).toEqual({ music_web_enable_wiz_miniplayer: true })
  })

  it("wraps ytcfg.set once, as a plain function, and leaves the page's other settings alone", async () => {
    forceFlagsInPage(['music_web_enable_wiz_miniplayer'])
    win.ytcfg = pageConfig()
    await scriptAdded()
    const wrapped = win.ytcfg.set
    await scriptAdded()
    expect(win.ytcfg.set).toBe(wrapped)
    expect(Object.getOwnPropertyDescriptor(win.ytcfg, 'set')?.get).toBeUndefined()
    win.ytcfg.set({ INNERTUBE_API_KEY: 'k' })
    expect(win.ytcfg.data_.INNERTUBE_API_KEY).toBe('k')
  })

  it('stops watching once the page has loaded', async () => {
    forceFlagsInPage(['music_web_enable_wiz_miniplayer'])
    document.dispatchEvent(new Event('DOMContentLoaded'))
    win.ytcfg = pageConfig()
    await scriptAdded()
    win.ytcfg.set({ EXPERIMENT_FLAGS: {} })
    expect(flags()).toEqual({})
  })

  it("doesn't watch at all when started on a page that has already loaded", async () => {
    setLoading(false)
    forceFlagsInPage(['music_web_enable_wiz_miniplayer'])
    win.ytcfg = pageConfig()
    await scriptAdded()
    win.ytcfg.set({ EXPERIMENT_FLAGS: {} })
    expect(flags()).toEqual({})
  })

  it('does nothing, and throws nothing, on a page without a config', async () => {
    expect(() => forceFlagsInPage(['music_web_enable_wiz_miniplayer'])).not.toThrow()
    await scriptAdded()
    expect(win.ytcfg).toBeUndefined()
  })
})
