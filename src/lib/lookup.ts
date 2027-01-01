import { fold } from './fold'
import { splitGloss } from './meanings'
import { createTatoeba } from './sources/tatoeba'
import type { Direction, Loader, Result, Sense } from './sources/types'
import { sourceLang } from './sources/types'
import { createWiktionary } from './sources/wiktionary'

const SENTENCES_PER_MEANING = 2

/** The single words a meaning can be translated by. Same rule as targets_of() in data/build_tatoeba.py. */
export function senseTargets(sense: Sense): string[] {
  const words = sense.translations.length
    ? sense.translations.map((t) => t.word)
    : splitGloss(sense.gloss).text.split(/[,;]/)
  return [...new Set(words.map((w) => fold(w.trim().replace(/^to /, ''))).filter((w) => /^\p{L}+$/u.test(w)))]
}

/** Looks a word up in every source and adds example sentences to each result. */
export function createLookup(load: Loader) {
  const wiktionary = createWiktionary(load)
  const examples = createTatoeba(load, async () => (await wiktionary.meta()).shardPrefix[1])
  const sources = [wiktionary]

  return async function lookup(query: string, direction: Direction): Promise<Result[]> {
    const results = (await Promise.all(sources.map((s) => s.lookup(query, direction)))).flat()
    results.sort((a, b) => a.rank - b.rank)
    const lang = sourceLang(direction)
    const shown = new Set<string>()
    await Promise.all(
      results.map(async (r) => {
        r.examples = await examples(r.word, lang).catch(() => [])
        for (const sense of r.senses) {
          const found = await Promise.all(
            senseTargets(sense).map((t) => examples(`${r.word}>${t}`, lang).catch(() => [])),
          )
          sense.sentences = found.flat()
        }
      }),
    )
    // A sentence illustrates one meaning only: the first listed that it fits.
    const used = new Set<number>()
    for (const sense of results.flatMap((r) => r.senses)) {
      sense.sentences = sense.sentences!.filter((s) => !used.has(s.id)).slice(0, SENTENCES_PER_MEANING)
      for (const s of sense.sentences) used.add(s.id)
    }
    // Words that fold the same share sentences; show them once, under the first result.
    for (const r of results) {
      const key = fold(r.word)
      if (shown.has(key)) r.examples = []
      else shown.add(key)
    }
    return results
  }
}
