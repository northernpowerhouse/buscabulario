import { db, SCHEMA_VERSION, type SavedWord, type Setting } from './db'
import { wordKey } from './words'

const APP = 'buscabulario'

export interface Backup {
  app: typeof APP
  schemaVersion: number
  exportedAt: number
  words: SavedWord[]
  settings: Setting[]
}

export async function exportBackup(): Promise<Backup> {
  return db.transaction('r', db.words, db.settings, async () => ({
    app: APP,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    words: await db.words.toArray(),
    settings: await db.settings.toArray(),
  }))
}

type Check = (v: unknown) => boolean
const text: Check = (v) => typeof v === 'string'
const time: Check = (v) => typeof v === 'number' && Number.isFinite(v)
const bool: Check = (v) => typeof v === 'boolean'
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const sense: Check = (v) =>
  v === null || (object(v) && text(v.source) && text(v.gloss) && object(v.entryRef) && text(v.entryRef.word) && text(v.entryRef.pos))

const WORD: Record<keyof SavedWord, Check> = {
  id: (v) => text(v) && v !== '',
  key: text,
  word: text,
  direction: (v) => v === 'es-en' || v === 'en-es',
  firstLookedUpAt: time,
  lastLookedUpAt: time,
  lookupCount: time,
  starred: bool,
  chosenSense: sense,
  translation: text,
  note: text,
  source: text,
  found: bool,
  createdAt: time,
  updatedAt: time,
  deletedAt: (v) => v === null || time(v),
  schemaVersion: time,
}

const SETTING: Record<Setting['id'], Check> = {
  uiLang: (v) => v === 'en' || v === 'es',
  direction: (v) => v === 'es-en' || v === 'en-es',
  autoStudy: bool,
  region: (v) => v === 'peninsular' || v === 'latam',
}

/** Reads a backup file, throwing if any part of it isn't what the app writes. */
export function parseBackup(json: string): Backup {
  const data: unknown = JSON.parse(json)
  if (!object(data) || data.app !== APP || data.schemaVersion !== SCHEMA_VERSION) throw new Error('not a backup')
  const { words, settings } = data
  const validWord = (w: unknown) => object(w) && Object.entries(WORD).every(([k, ok]) => ok(w[k]))
  const validSetting = (s: unknown) =>
    object(s) && time(s.updatedAt) && Object.hasOwn(SETTING, s.id as string) && SETTING[s.id as Setting['id']](s.value)
  if (!Array.isArray(words) || !words.every(validWord) || !Array.isArray(settings) || !settings.every(validSetting)) {
    throw new Error('damaged backup')
  }
  return data as unknown as Backup
}

/** Merges a backup into the saved words: for each word, the newest change wins. */
export async function restoreBackup(backup: Backup): Promise<{ added: number; updated: number }> {
  let added = 0
  let updated = 0
  await db.transaction('rw', db.words, db.settings, async () => {
    for (const raw of backup.words) {
      const incoming = { ...raw, key: wordKey(raw.word, raw.direction) }
      // The same word saved on two devices has two ids, so match on the key as well.
      const byId = await db.words.get(incoming.id)
      const byKey = await db.words.where('key').equals(incoming.key).first()
      const local = byKey ?? byId
      if (!local) {
        await db.words.add(incoming)
        if (incoming.deletedAt === null) added++
      } else if (incoming.updatedAt > local.updatedAt) {
        await db.words.put({ ...incoming, id: local.id })
        updated++
      }
    }
    for (const incoming of backup.settings) {
      const local = await db.settings.get(incoming.id)
      if (!local || incoming.updatedAt > local.updatedAt) await db.settings.put(incoming)
    }
  })
  return { added, updated }
}
