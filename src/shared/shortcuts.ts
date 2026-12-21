/**
 * Keyboard shortcuts. Accelerators use Electron's format ("Ctrl+Alt+Space") so global
 * bindings can go straight to globalShortcut; in-app bindings are matched in the page.
 */

export interface ActionInfo {
  /** Which heading it sits under; the names of both come from the text tables. */
  group: 'playback' | 'panels' | 'app'
  accelerator: string
  global: boolean
}

export const ACTIONS = {
  playPause: { group: 'playback', accelerator: 'Ctrl+Alt+Space', global: true },
  next: { group: 'playback', accelerator: 'Ctrl+Alt+Right', global: true },
  previous: { group: 'playback', accelerator: 'Ctrl+Alt+Left', global: true },
  volumeUp: { group: 'playback', accelerator: 'Ctrl+Alt+Up', global: true },
  volumeDown: { group: 'playback', accelerator: 'Ctrl+Alt+Down', global: true },
  seekForward: { group: 'playback', accelerator: 'Ctrl+Right', global: false },
  seekBack: { group: 'playback', accelerator: 'Ctrl+Left', global: false },
  like: { group: 'playback', accelerator: 'Ctrl+Alt+L', global: true },
  dislike: { group: 'playback', accelerator: 'Ctrl+Alt+D', global: false },
  shuffle: { group: 'playback', accelerator: 'Ctrl+Alt+S', global: false },
  repeat: { group: 'playback', accelerator: 'Ctrl+Alt+R', global: false },
  skipAd: { group: 'playback', accelerator: 'Ctrl+Shift+S', global: true },
  toggleEq: { group: 'playback', accelerator: 'Ctrl+Shift+E', global: false },
  openEqualizer: { group: 'panels', accelerator: 'Ctrl+E', global: false },
  openLyrics: { group: 'panels', accelerator: 'Ctrl+L', global: false },
  fullLyrics: { group: 'panels', accelerator: 'Ctrl+Shift+L', global: false },
  openThemes: { group: 'panels', accelerator: 'Ctrl+T', global: false },
  openShortcuts: { group: 'panels', accelerator: 'Ctrl+K', global: false },
  openSettings: { group: 'panels', accelerator: 'Ctrl+,', global: false },
  openRoom: { group: 'panels', accelerator: '', global: false },
  openStats: { group: 'panels', accelerator: '', global: false },
  cheatSheet: { group: 'app', accelerator: 'Ctrl+/', global: false },
  toggleWindow: { group: 'app', accelerator: 'Ctrl+Alt+M', global: true },
  miniPlayer: { group: 'app', accelerator: 'Ctrl+Alt+P', global: true },
} as const satisfies Record<string, ActionInfo>

export type ActionId = keyof typeof ACTIONS
export const ACTION_IDS = Object.keys(ACTIONS) as ActionId[]

export interface Binding {
  accelerator: string
  global: boolean
}

export type Bindings = Record<ActionId, Binding>

export const defaultBindings = (): Bindings =>
  Object.fromEntries(ACTION_IDS.map((id) => [id, { accelerator: ACTIONS[id].accelerator, global: ACTIONS[id].global }])) as Bindings

const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Super'] as const
const MOD_ALIASES: Record<string, (typeof MODIFIERS)[number]> = {
  ctrl: 'Ctrl', control: 'Ctrl', commandorcontrol: 'Ctrl', cmdorctrl: 'Ctrl',
  alt: 'Alt', option: 'Alt', shift: 'Shift', super: 'Super', meta: 'Super', win: 'Super',
}

/** Canonical form: modifiers in a fixed order, key last. "alt+ctrl+l" → "Ctrl+Alt+L". */
export function normalize(accelerator: string): string {
  const parts = accelerator.split('+').map((p) => p.trim())
  // "Ctrl++" means the plus key.
  if (accelerator.endsWith('++')) parts.splice(-2, 2, 'Plus')
  const mods = new Set<string>()
  let key = ''
  for (const part of parts) {
    const mod = MOD_ALIASES[part.toLowerCase()]
    if (mod) mods.add(mod)
    else if (part) key = part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)
  }
  return [...MODIFIERS.filter((m) => mods.has(m)), key].filter(Boolean).join('+')
}

const CODE_KEYS: Record<string, string> = {
  Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'",
  BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
  Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert',
  Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
}

/** Accelerator for a keydown event, or null for a lone modifier press. Uses physical keys so it works on any layout. */
export function eventToAccelerator(e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>): string | null {
  let key: string | undefined
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3)
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5)
  else if (/^Numpad\d$/.test(e.code)) key = `num${e.code.slice(6)}`
  else if (/^F\d{1,2}$/.test(e.code)) key = e.code
  else key = CODE_KEYS[e.code]
  if (!key) return null
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean)
  return [...mods, key].join('+')
}

/** Groups of actions that share the same accelerator. */
export function findConflicts(bindings: Bindings): ActionId[][] {
  const byAccel = new Map<string, ActionId[]>()
  for (const id of ACTION_IDS) {
    const accel = bindings[id]?.accelerator
    if (!accel) continue
    const key = normalize(accel)
    byAccel.set(key, [...(byAccel.get(key) ?? []), id])
  }
  return [...byAccel.values()].filter((ids) => ids.length > 1)
}

/** Global shortcuts without Ctrl/Alt/Super would swallow ordinary typing in every other app. */
export function isSafeGlobal(accelerator: string): boolean {
  return /(^|\+)(Ctrl|Alt|Super)\+/.test(normalize(accelerator)) || /^F\d{1,2}$/.test(normalize(accelerator))
}

/** Display form for UI, e.g. "Ctrl + Alt + Space". */
export const prettyAccelerator = (accelerator: string): string[] => (accelerator ? normalize(accelerator).split('+') : [])
