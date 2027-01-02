import { fold } from '../fold'
import { defaultMeanings, type Meaning, type Region } from '../meanings'
import type { Direction, Result } from '../sources/types'
import { cardId, db, SCHEMA_VERSION, SIDES, type SavedMeaning, type SavedWord } from './db'

/** Like fold(), except that ñ stays a letter of its own: "año" and "ano" are different words. */
export function foldForSaving(word: string): string {
  const parts = word.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase().split('ñ')
  return parts.map(fold).join('ñ')
}

export const wordKey = (word: string, direction: Direction) => `${direction}:${foldForSaving(word)}`

/** The dictionary's spelling when it differs only by accents or capitals, otherwise what was typed. */
function spelling(query: string, results: Result[]): string {
  const key = foldForSaving(query)
  return results.find((r) => foldForSaving(r.word) === key)?.word ?? query.trim()
}

const isLive = (r: { deletedAt: number | null } | undefined) => r?.deletedAt === null

/** Saves a meaning unless it's there already, perhaps edited or added through another word. */
async function keepMeaning(meaning: Meaning, now: number): Promise<void> {
  if (isLive(await db.meanings.get(meaning.id))) return
  await db.meanings.put({ ...meaning, createdAt: now, updatedAt: now, deletedAt: null, schemaVersion: SCHEMA_VERSION })
}

/** Deletes meanings no saved word uses any more, with their cards. */
async function dropUnused(ids: string[], now: number): Promise<void> {
  const used = new Set((await listWords()).flatMap((w) => w.meaningIds))
  const unused = ids.filter((id) => !used.has(id))
  const gone = { deletedAt: now, updatedAt: now }
  await db.meanings.where('id').anyOf(unused).modify(gone)
  await db.cards.where('id').anyOf(unused.flatMap((id) => SIDES.map((side) => cardId(id, side)))).modify(gone)
}

/** Records one submitted search. The same word again raises its count instead of adding a row. */
export function recordLookup(
  query: string,
  direction: Direction,
  results: Result[],
  { autoStudy = false, now = Date.now(), region = 'peninsular' as Region } = {},
): Promise<SavedWord> {
  const key = wordKey(query, direction)
  const meanings = results.length ? defaultMeanings(results, direction, region) : []

  return db.transaction('rw', db.words, db.meanings, async () => {
    const old = await db.words.where('key').equals(key).first()
    let word: SavedWord
    if (old && old.deletedAt === null) {
      word = { ...old, lookupCount: old.lookupCount + 1, lastLookedUpAt: now, updatedAt: now }
      if (autoStudy) word.starred = true
    } else {
      // A deleted word that is looked up again starts afresh, under the same id.
      word = {
        id: old?.id ?? crypto.randomUUID(),
        key,
        word: spelling(query, results),
        direction,
        firstLookedUpAt: now,
        lastLookedUpAt: now,
        lookupCount: 1,
        starred: autoStudy,
        meaningIds: [],
        note: '',
        source: '',
        found: false,
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
        schemaVersion: SCHEMA_VERSION,
      }
    }
    if (meanings.length) {
      // Also fills in a word that failed to load or wasn't found earlier, keeping anything typed.
      if (!word.found) word.word = spelling(query, results)
      word.found = true
      word.source = results[0].source
      const kept = await db.meanings.bulkGet(word.meaningIds)
      if (!kept.some((m) => isLive(m) && m!.translation)) {
        word.meaningIds = meanings.map((m) => m.id)
        for (const m of meanings) await keepMeaning(m, now)
      }
    }
    await db.words.put(word)
    return word
  })
}

async function change(id: string, changes: Partial<SavedWord>): Promise<void> {
  await db.words.update(id, { ...changes, updatedAt: Date.now() })
}

export const setStarred = (id: string, starred: boolean) => change(id, { starred })
export const setNote = (id: string, note: string) => change(id, { note })

export function deleteWord(id: string): Promise<void> {
  return db.transaction('rw', db.words, db.meanings, db.cards, async () => {
    const now = Date.now()
    const word = await db.words.get(id)
    await change(id, { deletedAt: now })
    await dropUnused(word?.meaningIds ?? [], now)
  })
}

/** Adds a meaning to the ones to learn for a word. */
export function addMeaning(wordId: string, meaning: Meaning): Promise<void> {
  return db.transaction('rw', db.words, db.meanings, async () => {
    const word = await db.words.get(wordId)
    if (!word) return
    await keepMeaning(meaning, Date.now())
    await change(wordId, { meaningIds: [...new Set([...word.meaningIds, meaning.id])] })
  })
}

/** Stops learning a meaning. A dictionary meaning keeps its edits and progress in case it's chosen again. */
export function removeMeaning(wordId: string, id: string): Promise<void> {
  return db.transaction('rw', db.words, db.meanings, db.cards, async () => {
    const word = await db.words.get(wordId)
    if (!word) return
    await change(wordId, { meaningIds: word.meaningIds.filter((m) => m !== id) })
    if (isOwn(id)) await dropUnused([id], Date.now())
  })
}

export const isOwn = (meaningId: string) => meaningId.startsWith('own:')

/** An empty meaning for the user to fill in. The first one of a word has a fixed id, so it can be shown before it's saved. */
export function ownMeaning(word: SavedWord, beside?: Meaning): Meaning {
  return {
    id: beside ? `own:${crypto.randomUUID()}` : `own:${word.id}`,
    word: beside?.word ?? word.word,
    pos: beside?.pos ?? '',
    direction: word.direction,
    source: '',
    gloss: '',
    translation: '',
    description: '',
  }
}

/** Saves a typed change, adding the meaning to the word if it isn't there yet. */
export function editMeaning(
  wordId: string,
  meaning: Meaning,
  changes: Partial<Pick<Meaning, 'translation' | 'description'>>,
): Promise<void> {
  return db.transaction('rw', db.words, db.meanings, async () => {
    if (!(await db.words.get(wordId))?.meaningIds.includes(meaning.id)) await addMeaning(wordId, meaning)
    await db.meanings.update(meaning.id, { ...changes, updatedAt: Date.now() })
  })
}

/** The meanings of a word, in the order they were added. */
export async function meaningsOf(word: SavedWord): Promise<SavedMeaning[]> {
  return (await db.meanings.bulkGet(word.meaningIds)).filter((m) => m !== undefined).filter(isLive)
}

/** Saved words, most recently looked up first. */
export async function listWords(): Promise<SavedWord[]> {
  const all = await db.words.toArray()
  return all.filter((w) => w.deletedAt === null).sort((a, b) => b.lastLookedUpAt - a.lastLookedUpAt)
}
