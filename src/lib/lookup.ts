import { fold } from './fold'
import { createTatoeba } from './sources/tatoeba'
import type { Direction, Loader, Result } from './sources/types'
import { sourceLang } from './sources/types'
import { createWiktionary } from './sources/wiktionary'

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
      }),
    )
    // Words that fold the same share sentences; show them once, under the first result.
    for (const r of results) {
      const key = fold(r.word)
      if (shown.has(key)) r.examples = []
      else shown.add(key)
    }
    return results
  }
}
