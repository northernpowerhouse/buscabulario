import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Result } from '../sources/types'
import { parseBackup, restoreBackup } from './backup'
import { db } from './db'
import { loadCards, question, reviewCard } from './study'
import { linkMeanings, type WordV1 } from './upgrade'
import { listWords, meaningsOf } from './words'

const v1 = (word: string, direction: 'es-en' | 'en-es', translation: string, more: Partial<WordV1> = {}): WordV1 => ({
  id: word, key: `${direction}:${word}`, word, direction, firstLookedUpAt: 1, lastLookedUpAt: 1, lookupCount: 1,
  starred: true, chosenSense: null, translation, note: 'kept', source: 'wiktionary', found: true,
  createdAt: 1, updatedAt: 1, deletedAt: null, schemaVersion: 1, ...more,
})
const ids = ['went', 'fuimos', 'banco', 'xqzvw', 'deleted']
const old: WordV1[] = [
  v1('went', 'en-es', 'ir (to move)\nponerse (to become)'),
  v1('fuimos', 'es-en', 'ir: to go (away)\nser: my own words'),
  v1('banco', 'es-en', 'bench (seat)', {
    chosenSense: { source: 'wiktionary', entryRef: { word: 'banco', pos: 'noun' }, gloss: 'bench (long seat)' },
  }),
  v1('xqzvw', 'es-en', 'made up', { found: false }),
  v1('deleted', 'es-en', 'gone\nlost', { deletedAt: 1 }),
]

const result = (word: string, pos: string, ...senses: [gloss: string, ...translations: string[]][]): Result => ({
  source: 'wiktionary',
  word,
  pos,
  senses: senses.map(([gloss, ...tr]) => ({ gloss, tags: [], examples: [], translations: tr.map((w) => ({ word: w, tags: [] })) })),
  via: [],
  rank: 1,
  attribution: { name: 'Wiktionary', licence: '', licenceUrl: '' },
  examples: [],
})
const dictionary: Record<string, Result[]> = {
  went: [result('go', 'verb', ['to move', 'ir'], ['to become', 'ponerse'])],
  fuimos: [result('ir', 'verb', ['to go (away)']), result('ser', 'verb', ['to be'])],
}
const lookup = async (word: string) => dictionary[word] ?? []

const saved = async (id: string) =>
  (await meaningsOf((await db.words.get(id))!)).map((m) => [m.word, m.pos, m.translation, m.description])

beforeEach(() => Promise.all(db.tables.map((t) => t.clear())))

describe('words saved by stage 2', () => {
  const restore = () =>
    restoreBackup(parseBackup(JSON.stringify({ app: 'buscabulario', schemaVersion: 1, exportedAt: 1, words: old, settings: [] })))

  it('are upgraded in the database', async () => {
    db.close()
    await Dexie.delete('buscabulario')
    const before = new Dexie('buscabulario')
    before.version(1).stores({ words: 'id, &key', settings: 'id' })
    await before.table('words').bulkAdd(old)
    before.close()
    await db.open()
    expect((await listWords()).map((w) => w.id).sort()).toEqual(ids.filter((w) => w !== 'deleted').sort())
    expect(await saved('xqzvw')).toEqual([['xqzvw', '', 'made up', '']])
    expect((await db.words.get('went'))?.note).toBe('kept')
  })

  it('are split into meanings without the dictionary', async () => {
    await restore()
    expect(await saved('fuimos')).toEqual([['ir', '', 'to go', 'away'], ['ser', '', 'my own words', '']])
    expect(await saved('banco')).toEqual([['banco', 'noun', 'bench', 'seat']])
    expect(await loadCards()).toHaveLength(12)
  })

  it('wait for a connection, then get their base word and dictionary meaning', async () => {
    await restore()
    await linkMeanings(() => Promise.reject(new Error('offline')))
    expect((await saved('went'))[0][0]).toBe('went')
    await reviewCard((await loadCards()).find((c) => question(c) === 'went' && c.meaning.translation === 'ir')!, 4)

    await linkMeanings(lookup)
    expect(await saved('went')).toEqual([['go', 'verb', 'ir', 'to move'], ['go', 'verb', 'ponerse', 'to become']])
    expect(await saved('fuimos')).toEqual([['ir', 'verb', 'to go', 'away'], ['ser', '', 'my own words', '']])
    const moved = (await loadCards()).find((c) => question(c) === 'go' && c.meaning.translation === 'ir')!
    expect(moved.saved?.reps).toBe(1)
    expect(await db.reviews.where('cardId').equals(moved.id).count()).toBe(1)
    expect((await listWords()).some((w) => w.unlinked)).toBe(false)
  })
})
