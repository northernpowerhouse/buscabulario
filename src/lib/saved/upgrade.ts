import { meaningId, meaningOf, shorten, splitGloss, type Meaning } from '../meanings'
import type { Direction, Result } from '../sources/types'
import { cardId, db, SIDES, type SavedMeaning, type SavedWord } from './db'

/** A saved word as stage 2 stored it: one text holding every translation, one per line. */
export interface WordV1 extends Omit<SavedWord, 'meaningIds' | 'unlinked'> {
  chosenSense: { source: string; entryRef: { word: string; pos: string }; gloss: string } | null
  translation: string
}

/**
 * Splits a version 1 word into meanings. Without a chosen meaning only the text is known, so the
 * word is marked for linkMeanings(), which needs the dictionary.
 */
export function upgradeWord(old: WordV1): { word: SavedWord; meanings: SavedMeaning[] } {
  const { chosenSense, translation, ...rest } = old
  const base = { word: old.word, pos: '', direction: old.direction, source: '', gloss: '' }
  const meanings: Meaning[] = []
  if (chosenSense) {
    const { source, gloss, entryRef } = chosenSense
    const { text, note } = splitGloss(translation.trim().replace(/\s*\n\s*/g, ', '))
    const full = old.direction === 'es-en' ? splitGloss(gloss).note : gloss
    const of = { ...base, ...entryRef, source, gloss }
    const edited = note !== '' && note !== shorten(full)
    meanings.push({ ...of, id: meaningId(of), translation: text, description: edited ? note : full })
  } else {
    for (const line of translation.split('\n').map((l) => l.trim()).filter(Boolean)) {
      // "ir: to go (away from…)": the base word was written first when there were several.
      const [, word, text] = (old.found && /^([^:()]+): (.+)$/.exec(line)) || [, old.word, line]
      const parts = splitGloss(text)
      const id = `own:${old.id}:${meanings.length}`
      meanings.push({ ...base, id, word, translation: parts.text, description: parts.note })
    }
  }
  const { createdAt, updatedAt } = old
  const unlinked = old.found && !chosenSense && meanings.length > 0
  return {
    word: { ...rest, meaningIds: meanings.map((m) => m.id), schemaVersion: 2, ...(unlinked && { unlinked }) },
    meanings: meanings.map((m) => ({ ...m, createdAt, updatedAt, deletedAt: null, schemaVersion: 2 })),
  }
}

type Lookup = (query: string, direction: Direction) => Promise<Result[]>

/** Matches carried-over meanings to dictionary entries. Words that can't be looked up now wait for next time. */
export async function linkMeanings(lookup: Lookup): Promise<void> {
  const words = (await db.words.toArray()).filter((w) => w.unlinked && w.deletedAt === null)
  for (const { id, word, direction } of words) {
    let results: Result[]
    try {
      results = await lookup(word, direction)
    } catch {
      return
    }
    await linkWord(id, direction, results)
  }
}

async function linkWord(wordId: string, direction: Direction, results: Result[]): Promise<void> {
  const top = results.filter((r) => r.rank === results[0].rank)
  const candidates = top.flatMap((r) =>
    r.senses.flatMap((s) => (['peninsular', 'latam'] as const).map((region) => meaningOf(r, s, direction, region))),
  )
  const bases = new Set(top.map((r) => r.word))

  await db.transaction('rw', db.words, db.meanings, db.cards, db.reviews, async () => {
    const word = await db.words.get(wordId)
    if (!word?.unlinked) return
    const now = Date.now()
    const ids: string[] = []
    for (const id of word.meaningIds) {
      const old = await db.meanings.get(id)
      const match =
        old &&
        candidates.find(
          (c) =>
            c.translation === old.translation &&
            shorten(c.description) === old.description &&
            (old.word === word.word || old.word === c.word),
        )
      if (match) {
        ids.push(match.id)
        const existing = await db.meanings.get(match.id)
        if (!existing || existing.deletedAt !== null) {
          await db.meanings.put({ ...old, ...match, updatedAt: now })
        }
        for (const side of SIDES) {
          const card = await db.cards.get(cardId(id, side))
          const to = cardId(match.id, side)
          if (!card || (await db.cards.get(to))) continue
          await db.cards.put({ ...card, id: to, meaningId: match.id, updatedAt: now })
          await db.cards.delete(card.id)
          await db.reviews.where('cardId').equals(card.id).modify({ cardId: to })
        }
        await db.meanings.delete(id)
      } else {
        ids.push(id)
        // Reworded by the user. The base word is still certain when there is only one.
        if (old && bases.size === 1) {
          await db.meanings.update(id, { word: top[0].word, pos: top[0].pos, updatedAt: now })
        }
      }
    }
    await db.words.update(wordId, { meaningIds: [...new Set(ids)], unlinked: undefined, updatedAt: now })
  })
}
