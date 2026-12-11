/**
 * The App menu's template, as a pure function so a test can check it speaks the given language.
 * Electron only localises role labels on macOS, so every role item carries its label from the table.
 */
import type { MenuItemConstructorOptions } from 'electron'
import type { Messages } from '../shared/i18n'
import type { Identity } from '../shared/settings'

export const IDENTITIES: readonly Identity[] = ['native', 'chrome', 'firefox']

export interface MenuActions {
  identity: Identity
  setIdentity(id: Identity): void
  deleteData(): void
  checkUpdates(): void
  quit(): void
}

export function appMenuTemplate(t: Messages['menu'], a: MenuActions): MenuItemConstructorOptions[] {
  return [
    {
      label: t.app,
      submenu: [
        { role: 'reload', label: t.reload },
        { role: 'toggleDevTools', label: t.devTools },
        { type: 'separator' },
        {
          label: t.signInIdentity,
          submenu: IDENTITIES.map((id) => ({
            label: t.identities[id],
            type: 'radio' as const,
            checked: a.identity === id,
            click: () => a.setIdentity(id),
          })),
        },
        { label: t.deleteData, click: a.deleteData },
        { type: 'separator' },
        { label: t.checkUpdates, click: a.checkUpdates },
        { type: 'separator' },
        { label: t.quit, accelerator: 'Ctrl+Q', click: a.quit },
      ],
    },
    {
      // What Electron's editMenu holds on Windows and Linux; the roles keep their accelerators and behaviour.
      label: t.edit,
      submenu: [
        { role: 'undo', label: t.undo },
        { role: 'redo', label: t.redo },
        { type: 'separator' },
        { role: 'cut', label: t.cut },
        { role: 'copy', label: t.copy },
        { role: 'paste', label: t.paste },
        { role: 'delete', label: t.delete },
        { type: 'separator' },
        { role: 'selectAll', label: t.selectAll },
      ],
    },
  ]
}
