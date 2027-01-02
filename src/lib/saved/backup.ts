import { db, SCHEMA_VERSION, type Review, type SavedCard, type SavedMeaning, type SavedWord, type Setting } from './db'
import { upgradeWord, type WordV1 } from './upgrade'
import { listWords, wordKey } from './words'

const APP = 'buscabulario'

export interface Backup {
  app: typeof APP
  schemaVersion: number
  exportedAt: number
  words: SavedWord[]
  meanings: SavedMeaning[]
  cards: SavedCard[]
  reviews: Review[]
  settings: Setting[]
}

export async function exportBackup(): Promise<Backup> {
  return db.transaction('r', db.tables, async () => ({
    app: APP,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    words: await db.words.toArray(),
    meanings: await db.meanings.toArray(),
    cards: await db.cards.toArray(),
    reviews: await db.reviews.toArray(),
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

const id: Check = (v) => text(v) && v !== ''
const direction: Check = (v) => v === 'es-en' || v === 'en-es'
const side: Check = (v) => v === 'forward' || v === 'reverse'

type Checks<T> = Record<keyof T, Check>

const STAMPS = { createdAt: time, updatedAt: time, deletedAt: ((v) => v === null || time(v)) as Check, schemaVersion: time }

const WORD_BASE = {
  id,
  key: text,
  word: text,
  direction,
  firstLookedUpAt: time,
  lastLookedUpAt: time,
  lookupCount: time,
  starred: bool,
  note: text,
  source: text,
  found: bool,
  ...STAMPS,
}
const WORD_V1: Checks<WordV1> = { ...WORD_BASE, chosenSense: sense, translation: text }
const WORD: Checks<Required<SavedWord>> = {
  ...WORD_BASE,
  meaningIds: (v) => Array.isArray(v) && v.every(id),
  unlinked: (v) => v === undefined || bool(v),
}
const MEANING: Checks<SavedMeaning> = {
  id,
  word: text,
  pos: text,
  direction,
  source: text,
  gloss: text,
  translation: text,
  description: text,
  ...STAMPS,
}
const CARD: Checks<SavedCard> = {
  id,
  meaningId: id,
  side,
  dueAt: time,
  lastReviewAt: (v) => v === null || time(v),
  state: (v) => v === 0 || v === 1 || v === 2 || v === 3,
  scheduleStatus: (v) => v === 'new' || v === 'learning' || v === 'review',
  stability: time,
  stabilityFast: time,
  difficulty: time,
  reps: time,
  lapses: time,
  scheduledDays: time,
  learningStep: time,
  ...STAMPS,
}
const REVIEW: Checks<Review> = {
  id,
  cardId: id,
  rating: (v) => v === 1 || v === 2 || v === 3 || v === 4,
  reviewedAt: time,
  elapsedDays: time,
  scheduledDays: time,
  source: (v) => v === 'flashcard' || v === 'quiz',
}

const SETTING: Record<Setting['id'], Check> = {
  uiLang: (v) => v === 'en' || v === 'es',
  direction: (v) => v === 'es-en' || v === 'en-es',
  autoStudy: bool,
  region: (v) => v === 'peninsular' || v === 'latam',
}

function records<T>(list: unknown, checks: Checks<T>): T[] {
  const valid = (r: unknown) => object(r) && Object.entries<Check>(checks).every(([k, ok]) => ok(r[k]))
  if (!Array.isArray(list) || !list.every(valid)) throw new Error('damaged backup')
  return list
}

/** Reads a backup file of this or the earlier version, throwing if any part isn't what the app writes. */
export function parseBackup(json: string): Backup {
  const data: unknown = JSON.parse(json)
  if (!object(data) || data.app !== APP) throw new Error('not a backup')
  const validSetting = (s: unknown) =>
    object(s) && time(s.updatedAt) && Object.hasOwn(SETTING, s.id as string) && SETTING[s.id as Setting['id']](s.value)
  if (!Array.isArray(data.settings) || !data.settings.every(validSetting)) throw new Error('damaged backup')
  const common = { app: APP, schemaVersion: SCHEMA_VERSION, exportedAt: Number(data.exportedAt), settings: data.settings } as const
  if (data.schemaVersion === 1) {
    const upgraded = records(data.words, WORD_V1).map(upgradeWord)
    return {
      ...common,
      words: upgraded.map((u) => u.word),
      meanings: upgraded.flatMap((u) => u.meanings),
      cards: [],
      reviews: [],
    }
  }
  if (data.schemaVersion !== SCHEMA_VERSION) throw new Error('unknown version')
  return {
    ...common,
    words: records<SavedWord>(data.words, WORD),
    meanings: records(data.meanings, MEANING),
    cards: records(data.cards, CARD),
    reviews: records(data.reviews, REVIEW),
  }
}

/** Merges a backup into the saved words: for each record, the newest change wins. */
export async function restoreBackup(backup: Backup): Promise<{ added: number; updated: number }> {
  let added = 0
  let updated = 0
  const isNewer = (incoming: { updatedAt: number }, local?: { updatedAt: number }) =>
    !local || incoming.updatedAt > local.updatedAt

  await db.transaction('rw', db.tables, async () => {
    for (const raw of backup.words) {
      const incoming = { ...raw, key: wordKey(raw.word, raw.direction) }
      // The same word saved on two devices has two ids, so match on the key as well.
      const byId = await db.words.get(incoming.id)
      const byKey = await db.words.where('key').equals(incoming.key).first()
      const local = byKey ?? byId
      if (!local) {
        await db.words.add(incoming)
        if (incoming.deletedAt === null) added++
      } else if (isNewer(incoming, local)) {
        await db.words.put({ ...incoming, id: local.id })
        updated++
      }
    }
    for (const m of backup.meanings) if (isNewer(m, await db.meanings.get(m.id))) await db.meanings.put(m)
    for (const c of backup.cards) if (isNewer(c, await db.cards.get(c.id))) await db.cards.put(c)
    for (const s of backup.settings) if (isNewer(s, await db.settings.get(s.id))) await db.settings.put(s)
    await db.reviews.bulkPut(backup.reviews)

    // A meaning deleted on one device may still be used by a word on the other.
    const used = (await listWords()).flatMap((w) => w.meaningIds)
    await db.meanings
      .where('id')
      .anyOf(used)
      .and((m) => m.deletedAt !== null)
      .modify({ deletedAt: null, updatedAt: Date.now() })
  })
  return { added, updated }
}
