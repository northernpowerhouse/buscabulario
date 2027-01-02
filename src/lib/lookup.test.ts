import { describe, expect, it } from 'vitest'
import { createLookup } from './lookup'
import type { Loader } from './sources/types'
import { wordReferenceUrl } from './sources/wordreference'

// A tiny dictionary in the same format as the files data/build_*.py write.
const files: Record<string, unknown> = {
  'wiktionary/meta.json': {
    built: '2027-01-01',
    shardPrefix: [2, 4],
    es: { shards: ['ar', 'ca', 'fu', 'ir', 'se'], dump: '2026-10-30' },
    en: { shards: ['co', 'go', 'we'], dump: '2026-10-30' },
  },
  'wiktionary/labels-es.json': [
    ['plural of ~', 'noun'],
    ['first-person plural preterite indicative of ~', 'verb'],
    ['second-person singular present indicative of ~', 'verb'],
  ],
  'wiktionary/labels-en.json': [['simple past of ~', 'verb']],
  'wiktionary/es/ar.json': {
    e: { arbol: [{ w: 'árbol', p: 'noun', gen: 'm', s: [{ g: 'tree' }] }] },
    f: { arboles: [['árbol', 0, 'árboles']] },
  },
  'wiktionary/es/ca.json': {
    e: {
      casa: [{ w: 'casa', p: 'noun', gen: 'f', s: [{ g: 'house' }, { g: 'place (home)', r: 1 }] }],
      casar: [{ w: 'casar', p: 'verb', s: [{ g: 'to marry', t: ['transitive'] }] }],
      cara: [{ w: 'cara', p: 'noun', gen: 'f', s: [{ g: 'face' }] }, { w: 'cara', p: 'noun', gen: 'f', s: [{ g: 'side' }] }],
      casas: [{ w: 'Casas', p: 'name', s: [{ g: 'a surname' }] }],
    },
    f: { casas: [['casa', 0], ['casar', 2]] },
  },
  'wiktionary/es/fu.json': { e: {}, f: { fuimos: [['ir', 1], ['ser', 1]] } },
  'wiktionary/es/ir.json': { e: { ir: [{ w: 'ir', p: 'verb', s: [{ g: 'to go' }] }] }, f: {} },
  'wiktionary/es/se.json': { e: { ser: [{ w: 'ser', p: 'verb', s: [{ g: 'to be' }] }, { w: 'ser', p: 'noun', gen: 'm', s: [{ g: 'being' }] }] }, f: {} },
  'wiktionary/en/co.json': {
    e: {
      computer: [{ w: 'computer', p: 'noun', s: [{ g: 'programmable electronic device', tr: [['ordenador', ['Spain', 'masculine']], ['computadora', ['Latin-America', 'feminine']]] }] }],
    },
    f: {},
  },
  'wiktionary/en/go.json': { e: { go: [{ w: 'go', p: 'verb', s: [{ g: 'to move', tr: [['ir', []]] }] }] }, f: {} },
  'wiktionary/en/we.json': { e: { wend: [{ w: 'Wend', p: 'noun', s: [{ g: 'a Sorb', tr: [['sorabo', []]] }] }] }, f: { went: [['go', 0], ['wend', 0]] } },
  'tatoeba/meta.json': { es: { shards: ['ca'] }, en: { shards: [] } },
  'tatoeba/es/ca.json': { casa: [['Mi casa es tu casa.', 'My house is your house.', 'ana', 'ben', 1, 2]], 'casa>house': [['La casa es grande.', 'The house is big.', 'ana', 'ben', 3, 4]] },
}

const load: Loader = async (path) => {
  if (!(path in files)) throw new Error(`missing ${path}`)
  return structuredClone(files[path])
}

const lookup = createLookup(load)
const words = async (q: string, d: 'es-en' | 'en-es' = 'es-en') => (await lookup(q, d)).map((r) => `${r.word} ${r.pos}`)

describe('lookup', () => {
  it('marks meanings found through the other half of the dictionary', async () => {
    expect((await lookup('casa', 'es-en'))[0].senses.map((s) => s.linked)).toEqual([false, true])
  })

  it('finds a word typed without accents', async () => {
    expect(await words('arbol')).toEqual(['árbol noun'])
  })

  it('finds the base words of a conjugated form', async () => {
    const results = await lookup('fuimos', 'es-en')
    expect(results.map((r) => `${r.word} ${r.pos}`)).toEqual(['ir verb', 'ser verb'])
    expect(results[0].via).toEqual([{ form: 'fuimos', label: 'first-person plural preterite indicative of ir' }])
  })

  it('finds plurals, with accented forms', async () => {
    const [r] = await lookup('árboles', 'es-en')
    expect(r.word).toBe('árbol')
    expect(r.via[0].label).toBe('plural of árbol')
  })

  it('ranks forms of common words above a surname with the same spelling', async () => {
    expect(await words('casas')).toEqual(['casa noun', 'casar verb', 'Casas name'])
  })

  it('adds Tatoeba sentences to the base word', async () => {
    const [r] = await lookup('casas', 'es-en')
    expect(r.examples[0]).toMatchObject({ text: 'Mi casa es tu casa.', author: 'ana', translationAuthor: 'ben' })
  })

  it('keeps every entry of a word, even of the same type', async () => {
    const results = await lookup('cara', 'es-en')
    expect(results.map((r) => r.senses[0].gloss)).toEqual(['face', 'side'])
  })

  it('adds sentences to the meaning they illustrate', async () => {
    const [r] = await lookup('casa', 'es-en')
    expect(r.senses[0].sentences?.map((s) => s.text)).toEqual(['La casa es grande.'])
  })

  it('looks up English words and their past forms', async () => {
    const [computer] = await lookup('Computer', 'en-es')
    expect(computer.senses[0].translations[0]).toEqual({ word: 'ordenador', tags: ['Spain', 'masculine'] })
    expect(await words('went', 'en-es')).toEqual(['go verb'])
  })

  it('returns nothing for unknown words', async () => {
    expect(await words('xyzzy')).toEqual([])
    expect(await words('cazzz')).toEqual([])
    expect(await words('   ')).toEqual([])
  })
})

describe('WordReference link', () => {
  it('uses the right dictionary for each direction', () => {
    expect(wordReferenceUrl('árbol', 'es-en')).toBe('https://www.wordreference.com/esen/%C3%A1rbol')
    expect(wordReferenceUrl(' went ', 'en-es')).toBe('https://www.wordreference.com/enes/went')
  })
})
