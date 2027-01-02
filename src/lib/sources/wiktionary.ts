import { fold, shardFor } from '../fold'
import type { Direction, DictionarySource, Lang, Loader, Result, Sense } from './types'
import { sourceLang } from './types'

// File formats are described in data/build_wiktionary.py.
interface RawSense {
  g: string
  t?: string[]
  x?: [string, string][]
  tr?: [string, string[]][]
  r?: 1
}
interface RawEntry {
  w: string
  p: string
  gen?: 'm' | 'f' | 'mf'
  s: RawSense[]
}
type RawForm = [lemma: string, label: number, form?: string]
interface Shard {
  e: Record<string, RawEntry[]>
  f: Record<string, RawForm[]>
}
interface LangMeta {
  shards: string[]
}
export interface WiktionaryMeta {
  built: string
  shardPrefix: [number, number]
  es: LangMeta & { dump: string }
  en: LangMeta & { dump: string }
}

const LICENCE = { licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' }

// Exact spelling first, then case differences, then the query's own forms, then accent-only matches.
const RANK_EXACT = 0
const RANK_FORM = 1
const RANK_CASE = 2
const RANK_FORM_ACCENT = 3
const RANK_ACCENT = 4
const RANK_NAME_PENALTY = 4

export function pageUrl(word: string, lang: Lang): string {
  return `https://en.wiktionary.org/wiki/${encodeURIComponent(word.replace(/ /g, '_'))}#${lang === 'es' ? 'Spanish' : 'English'}`
}

function toSense(s: RawSense): Sense {
  return {
    gloss: s.g,
    tags: s.t ?? [],
    examples: s.x ?? [],
    translations: (s.tr ?? []).map(([word, tags]) => ({ word, tags })),
    linked: s.r === 1,
  }
}

export function createWiktionary(load: Loader): DictionarySource & { meta(): Promise<WiktionaryMeta> } {
  let metaPromise: Promise<{ meta: WiktionaryMeta; sets: Record<Lang, Set<string>> }> | undefined
  const meta = () => {
    metaPromise ??= (load('wiktionary/meta.json') as Promise<WiktionaryMeta>).then((meta) => ({
      meta,
      sets: { es: new Set(meta.es.shards), en: new Set(meta.en.shards) },
    }))
    metaPromise.catch(() => (metaPromise = undefined))
    return metaPromise
  }

  async function shard(lang: Lang, key: string): Promise<Shard | null> {
    const { meta: m, sets } = await meta()
    const name = shardFor(key, sets[lang], m.shardPrefix[1])
    return name ? ((await load(`wiktionary/${lang}/${name}.json`)) as Shard) : null
  }

  const labels = (lang: Lang) => load(`wiktionary/labels-${lang}.json`) as Promise<[template: string, pos: string][]>

  async function lookup(query: string, direction: Direction): Promise<Result[]> {
    const q = query.trim()
    if (!q) return []
    const lang = sourceLang(direction)
    const key = fold(q)
    const lower = q.toLowerCase()
    const home = await shard(lang, key)
    if (!home) return []

    const results = new Map<string, Result>()
    // A word can have several entries of one type ("bank": money, river), so its place in the
    // file is part of what identifies it.
    const add = (e: RawEntry, place: number, rank: number) => {
      if (e.p === 'name') rank += RANK_NAME_PENALTY
      const id = `${e.w}|${e.p}|${place}`
      const existing = results.get(id)
      if (existing) {
        existing.rank = Math.min(existing.rank, rank)
        return existing
      }
      const r: Result = {
        source: 'wiktionary',
        word: e.w,
        pos: e.p,
        gender: e.gen,
        senses: e.s.map(toSense),
        via: [],
        rank,
        attribution: { name: 'Wiktionary', url: pageUrl(e.w, lang), ...LICENCE },
        examples: [],
      }
      results.set(id, r)
      return r
    }

    for (const [place, e] of (home.e[key] ?? []).entries()) {
      add(e, place, e.w === q ? RANK_EXACT : e.w.toLowerCase() === lower ? RANK_CASE : RANK_ACCENT)
    }

    const forms = home.f[key] ?? []
    if (forms.length) {
      const templates = await labels(lang)
      for (const [lemma, label, form = key] of forms) {
        const lemmaKey = fold(lemma)
        const lemmaShard = await shard(lang, lemmaKey)
        const candidates = lemmaShard?.e[lemmaKey] ?? []
        const [template = '~', pos] = templates[label] ?? []
        // Only the exact base word: "went" → "go", never a capitalised "Wend".
        const exact = candidates.filter((e) => e.w === lemma)
        // "fuimos" is a verb form, so it leads to the verb ser, not the noun.
        const samePos = exact.filter((e) => e.p === pos)
        const rank = form === lower ? RANK_FORM : RANK_FORM_ACCENT
        for (const e of samePos.length ? samePos : exact) {
          const r = add(e, candidates.indexOf(e), rank)
          const text = template.replace('~', lemma)
          if (!r.via.some((v) => v.form === form && v.label === text)) r.via.push({ form, label: text })
        }
      }
    }

    return [...results.values()].sort((a, b) => a.rank - b.rank)
  }

  return { id: 'wiktionary', name: 'Wiktionary', lookup, meta: async () => (await meta()).meta }
}
