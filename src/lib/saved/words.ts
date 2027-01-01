import { fold } from '../fold'
import { defaultTranslation, describe, line, type Region } from '../meanings'
import type { Direction, Result, Sense } from '../sources/types'
import { db, SCHEMA_VERSION, type ChosenSense, type SavedWord } from './db'

/** Like fold(), except that ñ stays a letter of its own: "año" and "ano" are different words. */
export function foldForSaving(word: string): string {
  const parts = word.trim().replace(/\s+/g, ' ').normalize('NFC').toLowerCase().split('ñ')
  return parts.map(fold).join('ñ')
}

export const wordKey = (word: string, direction: Direction) => `${direction}:${foldForSaving(word)}`

export interface Meaning {
  chosenSense: ChosenSense
  translation: string
}

export function meaningOf(
  result: Result,
  sense: Sense,
  direction: Direction,
  region: Region,
  ambiguous: boolean,
): Meaning {
  const { translation, note } = describe(sense, direction, region)
  return {
    chosenSense: { source: result.source, entryRef: { word: result.word, pos: result.pos }, gloss: sense.gloss },
    translation: line(translation, ambiguous ? note : ''),
  }
}

/** The dictionary's spelling when it differs only by accents or capitals, otherwise what was typed. */
function spelling(query: string, results: Result[]): string {
  const key = foldForSaving(query)
  return results.find((r) => foldForSaving(r.word) === key)?.word ?? query.trim()
}

/** Records one submitted search. The same word again raises its count instead of adding a row. */
export function recordLookup(
  query: string,
  direction: Direction,
  results: Result[],
  { autoStudy = false, now = Date.now(), region = 'peninsular' as Region } = {},
): Promise<SavedWord> {
  const key = wordKey(query, direction)
  const translation = results[0]?.senses.length ? defaultTranslation(results, direction, region) : ''
  // With several meanings listed, none is marked as the chosen one until the user picks.
  const first = translation.includes('\n') ? undefined : results[0]?.senses[0]
  const chosen = first ? meaningOf(results[0], first, direction, region, false).chosenSense : null

  return db.transaction('rw', db.words, async () => {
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
        chosenSense: null,
        translation: '',
        note: '',
        source: '',
        found: false,
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
        deletedAt: null,
        schemaVersion: SCHEMA_VERSION,
      }
    }
    if (translation) {
      // Also fills in a word that failed to load or wasn't found earlier, keeping anything typed.
      if (!word.found) word.word = spelling(query, results)
      word.found = true
      word.source = results[0].source
      if (!word.translation) {
        word.translation = translation
        word.chosenSense = chosen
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
export const setTranslation = (id: string, translation: string) => change(id, { translation })
export const setNote = (id: string, note: string) => change(id, { note })
export const deleteWord = (id: string) => change(id, { deletedAt: Date.now() })
export const chooseMeaning = (id: string, meaning: Meaning) => change(id, meaning)

/** Saved words, most recently looked up first. */
export async function listWords(): Promise<SavedWord[]> {
  const all = await db.words.toArray()
  return all.filter((w) => w.deletedAt === null).sort((a, b) => b.lastLookedUpAt - a.lastLookedUpAt)
}
