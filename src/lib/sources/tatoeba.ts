import { fold, shardFor } from '../fold'
import type { Example, Lang, Loader } from './types'

// File format is described in data/build_tatoeba.py.
type RawExample = [string, string, string, string, number, number]
interface TatoebaMeta {
  es: { shards: string[] }
  en: { shards: string[] }
}

export const TATOEBA_ATTRIBUTION = {
  name: 'Tatoeba',
  licence: 'CC BY 2.0 FR',
  licenceUrl: 'https://creativecommons.org/licenses/by/2.0/fr/',
}

export const sentenceUrl = (id: number) => `https://tatoeba.org/en/sentences/show/${id}`

/** Example sentences for a base word, or for one of its meanings ("go>ir"). */
export function createTatoeba(load: Loader, maxShardLength: () => Promise<number>) {
  let sets: Promise<Record<Lang, Set<string>>> | undefined
  const shards = () => {
    sets ??= (load('tatoeba/meta.json') as Promise<TatoebaMeta>).then((m) => ({
      es: new Set(m.es.shards),
      en: new Set(m.en.shards),
    }))
    sets.catch(() => (sets = undefined))
    return sets
  }

  return async function examples(word: string, lang: Lang): Promise<Example[]> {
    const key = fold(word)
    const name = shardFor(key.split('>')[0], (await shards())[lang], await maxShardLength())
    if (!name) return []
    const data = (await load(`tatoeba/${lang}/${name}.json`)) as Record<string, RawExample[]>
    return (data[key] ?? []).map(([text, translation, author, translationAuthor, id, translationId]) => ({
      text,
      translation,
      author,
      translationAuthor,
      id,
      translationId,
    }))
  }
}
