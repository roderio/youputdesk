import { describe, expect, it, vi } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'
import { en } from '../src/shared/i18n/en'
import { appMenuTemplate } from '../src/main/menu-template'

const actions = { identity: 'chrome' as const, setIdentity: vi.fn(), deleteData: vi.fn(), checkUpdates: vi.fn(), quit: vi.fn() }
const items = (menu: MenuItemConstructorOptions): MenuItemConstructorOptions[] => menu.submenu as MenuItemConstructorOptions[]

/** Every label in the template, submenus included. */
const labels = (list: MenuItemConstructorOptions[]): string[] =>
  list.flatMap((i) => [...(i.label ? [i.label] : []), ...(Array.isArray(i.submenu) ? labels(i.submenu) : [])])

describe('appMenuTemplate', () => {
  it('shows Electron’s English labels for the English table', () => {
    const [app, edit] = appMenuTemplate(en.menu, actions)
    expect(items(app).filter((i) => i.role).map((i) => [i.role, i.label])).toEqual([
      ['reload', 'Reload'],
      ['toggleDevTools', 'Toggle Developer Tools'],
    ])
    expect(edit.label).toBe('Edit')
    expect(items(edit).filter((i) => i.role).map((i) => [i.role, i.label])).toEqual([
      ['undo', 'Undo'],
      ['redo', 'Redo'],
      ['cut', 'Cut'],
      ['copy', 'Copy'],
      ['paste', 'Paste'],
      ['delete', 'Delete'],
      ['selectAll', 'Select All'],
    ])
  })

  it('takes every label from the table it is given, and gives every role item one', () => {
    const stub = JSON.parse(JSON.stringify(en.menu), (_k, v) => (typeof v === 'string' ? `«${v}»` : v))
    const template = appMenuTemplate(stub, actions)
    const all = labels(template)
    expect(all.length).toBeGreaterThan(15)
    expect(all.every((l) => l.startsWith('«'))).toBe(true)
    const everyItem = (list: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] =>
      list.flatMap((i) => [i, ...(Array.isArray(i.submenu) ? everyItem(i.submenu) : [])])
    expect(everyItem(template).filter((i) => i.role && !i.label)).toEqual([])
  })

  it('marks the current identity', () => {
    const [app] = appMenuTemplate(en.menu, actions)
    const identity = items(app).find((i) => i.label === en.menu.signInIdentity)!.submenu as MenuItemConstructorOptions[]
    expect(identity.filter((i) => i.checked).map((i) => i.label)).toEqual([en.menu.identities.chrome])
  })
})
