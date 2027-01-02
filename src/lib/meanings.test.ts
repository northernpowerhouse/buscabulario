import { describe as group, expect, it } from 'vitest'
import { defaultMeanings, line, preferRegion, splitGloss, type Region } from './meanings'
import type { Direction, Result, Sense } from './sources/types'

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

const saved = (results: Result[], direction: Direction, region: Region = 'peninsular') =>
  defaultMeanings(results, direction, region).map((m) => line(m, results[0].word))

group('region', () => {
  it('puts the chosen variety first', () => {
    const words = (region: 'peninsular' | 'latam') => preferRegion(computer, region)[0].senses[0].translations.map((t) => t.word)
    expect(words('peninsular')).toEqual(['ordenador', 'computadora', 'computador'])
    expect(words('latam')).toEqual(['computadora', 'computador', 'ordenador'])
    expect(defaultMeanings(preferRegion(computer, 'peninsular'), 'en-es', 'peninsular')).toMatchObject([{ translation: 'ordenador' }])
    expect(defaultMeanings(preferRegion(computer, 'latam'), 'en-es', 'latam')).toMatchObject([{ translation: 'computadora' }])
  })

  it('moves meanings of the other variety down', () => {
    const word = [result('coger', { ...sense('to have sex'), tags: ['Mexico'] }, sense('to take'))]
    expect(preferRegion(word, 'peninsular')[0].senses[0].gloss).toBe('to take')
    expect(preferRegion(word, 'latam')[0].senses[0].gloss).toBe('to have sex')
  })
})

group('meanings first saved', () => {
  it('describes each one', () => {
    const go = [result('go', sense('to move', ['ir']), sense('to become', ['hacerse'], ['ponerse']))]
    expect(saved(go, 'en-es')).toEqual(['ir (to move)', 'hacerse, ponerse (to become)'])
  })

  it('belong to the base words of a form, which share the places', () => {
    const fuimos = [result('ir', sense('to go'), sense('to suit'), sense('to lead')), result('ser', sense('to be (essentially)'))]
    const meanings = defaultMeanings(fuimos, 'es-en', 'peninsular')
    expect(meanings.map((m) => m.word)).toEqual(['ir', 'ser', 'ir'])
    expect(line(meanings[1], 'fuimos')).toBe('ser: to be (essentially)')
  })

  it('leave out linked ones, unless there is nothing else', () => {
    const linked = { ...sense('place (home)'), linked: true }
    expect(saved([result('casa', linked, sense('house'))], 'es-en')).toEqual(['house'])
    expect(saved([result('casa', linked)], 'es-en')).toEqual(['place (home)'])
  })

  it('keep the whole description, shortened only in lists', () => {
    const long = `to move ${'on and '.repeat(20)}on`
    const [m] = defaultMeanings([result('go', sense(long, ['ir']))], 'en-es', 'peninsular')
    expect(m.description).toBe(long)
    expect(line(m, 'go').length).toBeLessThan(75)
  })

  it('splits the note off a Spanish word’s meaning', () => {
    expect(splitGloss('tree (perennial woody plant)')).toEqual({ text: 'tree', note: 'perennial woody plant' })
    expect(splitGloss('house')).toEqual({ text: 'house', note: '' })
  })
})
