/**
 * The new YouTube Music player for everyone. YouTube Music decides per account which player bar to show,
 * through an experiment flag in its page config (ytcfg → EXPERIMENT_FLAGS). Switching that flag on before
 * its code reads it gives every account the new bar, with the controls in the middle.
 *
 * forceFlagsInPage runs in the page's main world (index.ts passes it to executeInMainWorld at preload start),
 * so it's serialised: self-contained, no imports. It only ever touches the flag list. An earlier try that
 * wrapped ytcfg itself in an accessor broke the page.
 */

/** The flags that give the new player bar (its controls are ytmusic-wiz-player-controls). */
export const NEW_PLAYER_FLAGS = ['music_web_enable_wiz_miniplayer']

export function forceFlagsInPage(flags: string[]): void {
  type Cfg = { data_?: { EXPERIMENT_FLAGS?: Record<string, unknown> }; set?: (...a: unknown[]) => unknown }
  const page = window as unknown as { ytcfg?: Cfg }
  let wrapped: Cfg | null = null

  const apply = () => {
    const list = page.ytcfg?.data_?.EXPERIMENT_FLAGS
    if (list && typeof list === 'object') for (const flag of flags) list[flag] = true
  }
  // YouTube Music's later ytcfg.set calls can replace the whole flag list, so put the flags back after each one.
  const wrap = () => {
    const cfg = page.ytcfg
    if (cfg && cfg !== wrapped && typeof cfg.set === 'function') {
      const set = cfg.set
      cfg.set = function (this: unknown, ...a: unknown[]) {
        const answer = set.apply(this, a)
        apply()
        return answer
      }
      wrapped = cfg
    }
    apply()
  }

  wrap()
  if (document.readyState !== 'loading') return
  // The page's config comes from inline scripts. Each script the parser adds comes after the previous one
  // has run, so checking then catches the config before YouTube Music's own code starts.
  const watch = new MutationObserver(wrap)
  watch.observe(document, { childList: true, subtree: true })
  document.addEventListener('DOMContentLoaded', () => {
    watch.disconnect()
    wrap()
  }, { once: true })
}
