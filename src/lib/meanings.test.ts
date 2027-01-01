import { describe as group, expect, it } from 'vitest'
import { defaultTranslation, preferRegion, splitGloss } from './meanings'
import type { Result, Sense } from './sources/types'

const sense = (gloss: string, ...translations: [string, ...string[]][]): Sense => ({
  gloss,
  tags: [],
  examples: [],
  translations: translations.map(([word, ...tags]) => ({ word, tags })),
})
const result = (word: string, ...senses: Sense[]): Result => ({
  source: 'wiktionary',
  word,
  pos: 'verb',
  senses,
  via: [],
  rank: 0,
  attribution: { name: 'Wiktionary', licence: '', licenceUrl: '' },
  examples: [],
})

const computer = [
  result('computer', sense('electronic device', ['computadora', 'Latin-America'], ['computador', 'Chile'], ['ordenador', 'Spain'])),
]

group('region', () => {
  it('puts the chosen variety first', () => {
    const words = (region: 'peninsular' | 'latam') => preferRegion(computer, region)[0].senses[0].translations.map((t) => t.word)
    expect(words('peninsular')).toEqual(['ordenador', 'computadora', 'computador'])
    expect(words('latam')).toEqual(['computadora', 'computador', 'ordenador'])
    expect(defaultTranslation(preferRegion(computer, 'peninsular'), 'en-es', 'peninsular')).toBe('ordenador')
    expect(defaultTranslation(preferRegion(computer, 'latam'), 'en-es', 'latam')).toBe('computadora')
  })

  it('moves meanings of the other variety down', () => {
    const word = [result('coger', { ...sense('to have sex'), tags: ['Mexico'] }, sense('to take'))]
    expect(preferRegion(word, 'peninsular')[0].senses[0].gloss).toBe('to take')
    expect(preferRegion(word, 'latam')[0].senses[0].gloss).toBe('to have sex')
  })
})

group('saved translation', () => {
  it('describes each meaning when there are several', () => {
    const go = [result('go', sense('to move', ['ir']), sense('to become', ['hacerse'], ['ponerse']))]
    expect(defaultTranslation(go, 'en-es', 'peninsular')).toBe('ir (to move)\nhacerse, ponerse (to become)')
  })

  it('gives each base word of a form a line', () => {
    const fuimos = [result('ir', sense('to go')), result('ser', sense('to be (essentially)'))]
    expect(defaultTranslation(fuimos, 'es-en', 'peninsular')).toBe('ir: to go\nser: to be (essentially)')
  })

  it('splits the note off a Spanish word’s meaning', () => {
    expect(splitGloss('tree (perennial woody plant)')).toEqual({ text: 'tree', note: 'perennial woody plant' })
    expect(splitGloss('house')).toEqual({ text: 'house', note: '' })
  })
})
