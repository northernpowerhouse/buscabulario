import { createLookup } from './lookup'
import { nativeApp } from './native'
import { fetchFrom, remember } from './sources/loader'
import { createOfflineStore } from './sources/offline'

const base = new URL(`${import.meta.env.BASE_URL}data/`, location.href).href

// Undefined where files can't be stored: the test app, which has them all, and pages without HTTPS.
export const offlineStore = !nativeApp && 'caches' in globalThis ? createOfflineStore(base, caches) : undefined

const create = () => createLookup(remember(offlineStore?.load ?? fetchFrom(base)))
let current = create()

export const lookup: typeof current = (query, direction) => current(query, direction)

/** Forgets the files in memory, after the stored dictionary has changed. */
export function reloadDictionary() {
  current = create()
}
