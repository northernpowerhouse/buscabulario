import type { Direction, Result, Sense, Translation } from './sources/types'
import { SPAIN_TAGS, isRegion } from './tags'

export type Region = 'peninsular' | 'latam'

export const PREFERRED_TAG: Record<Region, (tag: string) => boolean> = {
  peninsular: (tag) => SPAIN_TAGS.has(tag),
  latam: (tag) => tag === 'Latin-America',
}

/** 0 for the chosen variety, 1 for no region, then single countries of it, then the other one. */
export function regionRank(tags: string[], region: Region): number {
  const regions = tags.filter(isRegion)
  if (!regions.length) return 1
  if (regions.some(PREFERRED_TAG[region])) return 0
  if (region === 'latam' && !regions.some((t) => SPAIN_TAGS.has(t))) return 2
  return 3
}

const senseRank = (s: Sense, region: Region) => {
  const best = s.translations.length
    ? Math.min(...s.translations.map((t) => regionRank(t.tags, region)))
    : regionRank(s.tags, region)
  return (s.linked ? 2 : 0) + (best === 3 ? 1 : 0)
}

/** Puts the chosen variety's words first, and meanings only used in the other one after the rest. */
export function preferRegion(results: Result[], region: Region): Result[] {
  const byRegion = (a: Translation, b: Translation) => regionRank(a.tags, region) - regionRank(b.tags, region)
  return results.map((r) => ({
    ...r,
    senses: r.senses
      .map((s) => ({ ...s, translations: [...s.translations].sort(byRegion) }))
      .sort((a, b) => senseRank(a, region) - senseRank(b, region)),
  }))
}

/** "to go (away from the speaker)" → the translation and the note saying which use it is. */
export function splitGloss(gloss: string): { text: string; note: string } {
  const m = /^(.+?)\s*\((.*)\)\.?$/.exec(gloss)
  return m ? { text: m[1], note: m[2] } : { text: gloss, note: '' }
}

/** One meaning as a translation and a short description of the use. */
export function describe(sense: Sense, direction: Direction, region: Region): { translation: string; note: string } {
  if (direction === 'es-en' || !sense.translations.length) {
    const { text, note } = splitGloss(sense.gloss)
    return { translation: text, note }
  }
  const best = regionRank(sense.translations[0].tags, region)
  const words = sense.translations.filter((t) => regionRank(t.tags, region) === best).slice(0, 3)
  return { translation: words.map((t) => t.word).join(', '), note: sense.gloss }
}

/** One meaning to learn. It belongs to the base word: "ir", never "fuimos". */
export interface Meaning {
  id: string
  word: string
  pos: string
  direction: Direction
  /** Empty for a meaning the user typed. */
  source: string
  /** The dictionary's own wording, which identifies the meaning; empty for a typed one. */
  gloss: string
  translation: string
  /** Which use it is, to tell apart cards for the same word. */
  description: string
}

export const meaningId = (m: Pick<Meaning, 'direction' | 'source' | 'word' | 'pos' | 'gloss'>) =>
  [m.direction, m.source, m.word, m.pos, m.gloss].join('|')

export function meaningOf(result: Result, sense: Sense, direction: Direction, region: Region): Meaning {
  const { translation, note } = describe(sense, direction, region)
  const of = { direction, source: result.source, word: result.word, pos: result.pos, gloss: sense.gloss }
  return { ...of, id: meaningId(of), translation, description: note }
}

const MAX_NOTE = 60
const MAX_MEANINGS = 3

export function shorten(note: string): string {
  // Brackets inside the note are detail a short line can do without.
  const plain = note.replace(/\s*\([^()]*\)/g, '') || note
  return plain.length > MAX_NOTE ? `${plain.slice(0, MAX_NOTE).replace(/\s+\S*$/, '')}…` : plain
}

/** One line for lists: "ir: to go (away from the speaker)", naming the base word when it isn't the saved one. */
export function line(m: Meaning, savedWord: string): string {
  const note = shorten(m.description)
  return `${m.word === savedWord ? '' : `${m.word}: `}${m.translation}${note ? ` (${note})` : ''}`
}

/** The meanings first saved for a word: up to three, sharing the places between its base words. */
export function defaultMeanings(results: Result[], direction: Direction, region: Region): Meaning[] {
  // The base words of a form ("fuimos" → ir, ser) rank equally and each needs a place.
  const first = results.filter((r) => r.rank === results[0].rank && r.senses.length)
  const own = first.map((r) => ({ ...r, senses: r.senses.filter((s) => !s.linked) })).filter((r) => r.senses.length)
  const top = own.length ? own : first
  const chosen = new Map<string, Meaning>()
  for (let i = 0; chosen.size < MAX_MEANINGS && top.some((r) => r.senses[i]); i++) {
    for (const r of top) {
      if (!r.senses[i] || chosen.size === MAX_MEANINGS) continue
      const m = meaningOf(r, r.senses[i], direction, region)
      const answer = `${m.word}|${m.translation}`
      if (!chosen.has(answer)) chosen.set(answer, m)
    }
  }
  return [...chosen.values()]
}
