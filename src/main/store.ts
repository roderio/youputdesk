import Store from 'electron-store'
import { setMaxListeners } from 'node:events'
import { DEFAULT_SETTINGS, withDefaults, type Settings } from '../shared/settings'

export type { Identity } from '../shared/settings'

export const store = new Store<Settings>({ defaults: DEFAULT_SETTINGS })

// A dozen features each watch the settings once. Node takes more than 10 for a leak and warns.
setMaxListeners(20, store.events)

// electron-store only fills missing top-level keys; fill nested ones added in newer versions too.
store.store = withDefaults(DEFAULT_SETTINGS, store.store)
