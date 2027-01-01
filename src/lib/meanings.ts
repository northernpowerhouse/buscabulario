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
  return best === 3 ? 1 : 0
}

/** Puts the chosen variety's words first, and meanings only used in the other one last. */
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

const MAX_NOTE = 60
const MAX_LINES = 3

export function line(translation: string, note: string): string {
  // Brackets inside the note are detail the saved line can do without.
  const plain = note.replace(/\s*\([^()]*\)/g, '') || note
  const short = plain.length > MAX_NOTE ? `${plain.slice(0, MAX_NOTE).replace(/\s+\S*$/, '')}…` : plain
  return short ? `${translation} (${short})` : translation
}

/**
 * The translation first saved for a word: just the word when there is only one answer,
 * otherwise up to three, one per line, each with its use.
 */
export function defaultTranslation(results: Result[], direction: Direction, region: Region): string {
  // The base words of a form ("fuimos" → ir, ser) rank equally and each needs a line.
  const top = results.filter((r) => r.rank === results[0].rank && r.senses.length)
  const several = new Set(top.map((r) => r.word)).size > 1
  const lines = new Map<string, string>()
  for (let i = 0; lines.size < MAX_LINES && top.some((r) => r.senses[i]); i++) {
    for (const r of top) {
      if (!r.senses[i] || lines.size === MAX_LINES) continue
      const { translation, note } = describe(r.senses[i], direction, region)
      const name = several ? `${r.word}: ${translation}` : translation
      if (!lines.has(name)) lines.set(name, line(name, note))
    }
  }
  return lines.size === 1 ? [...lines.keys()][0] : [...lines.values()].join('\n')
}
