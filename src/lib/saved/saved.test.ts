import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Result } from '../sources/types'
import { exportBackup, parseBackup, restoreBackup } from './backup'
import { db } from './db'
import { chooseMeaning, deleteWord, listWords, meaningOf, recordLookup, setNote, setStarred, setTranslation } from './words'

const result = (word: string, gloss: string, translations: string[] = []): Result => ({
  source: 'wiktionary',
  word,
  pos: 'noun',
  senses: [{ gloss, tags: [], examples: [], translations: translations.map((w) => ({ word: w, tags: [] })) }],
  via: [],
  rank: 0,
  attribution: { name: 'Wiktionary', licence: '', licenceUrl: '' },
  examples: [],
})
const tree = [result('árbol', 'tree')]

beforeEach(async () => {
  await db.words.clear()
  await db.settings.clear()
})

describe('saving', () => {
  it('saves a lookup with its first meaning', async () => {
    await recordLookup('arbol', 'es-en', tree, { now: 10 })
    expect(await listWords()).toMatchObject([
      { word: 'árbol', translation: 'tree', lookupCount: 1, firstLookedUpAt: 10, starred: false, found: true },
    ])
  })

  it('uses the Spanish word as the translation from English', async () => {
    const saved = await recordLookup('computer', 'en-es', [result('computer', 'electronic device', ['ordenador'])])
    expect(saved.translation).toBe('ordenador')
  })

  it('keeps an inflected form as it was typed', async () => {
    expect((await recordLookup('árboles', 'es-en', tree)).word).toBe('árboles')
  })

  it('counts the same word twice in one record, even when called at once', async () => {
    await Promise.all([recordLookup('árbol', 'es-en', tree), recordLookup('árbol', 'es-en', tree)])
    expect(await listWords()).toMatchObject([{ lookupCount: 2 }])
  })

  it('treats accents and capitals as the same word', async () => {
    await recordLookup('arbol', 'es-en', tree, { now: 1 })
    await recordLookup(' Árbol ', 'es-en', tree, { now: 2 })
    expect(await listWords()).toMatchObject([{ lookupCount: 2, firstLookedUpAt: 1, lastLookedUpAt: 2 }])
  })

  it('keeps ñ and the two directions apart', async () => {
    await recordLookup('año', 'es-en', [])
    await recordLookup('año', 'es-en', [])
    await recordLookup('ano', 'es-en', [])
    await recordLookup('ano', 'en-es', [])
    expect((await listWords()).map((w) => w.lookupCount).sort()).toEqual([1, 1, 2])
  })

  it('stars new and repeated lookups only when asked to', async () => {
    await recordLookup('árbol', 'es-en', tree)
    expect((await recordLookup('árbol', 'es-en', tree, { autoStudy: true })).starred).toBe(true)
  })

  it('keeps edits when the word is looked up again', async () => {
    const { id } = await recordLookup('árbol', 'es-en', tree)
    await setStarred(id, true)
    await setNote(id, 'in the park')
    await chooseMeaning(id, meaningOf(tree[0], { ...tree[0].senses[0], gloss: 'shaft' }, 'es-en', 'peninsular', false))
    await setTranslation(id, 'a tree')
    await recordLookup('árbol', 'es-en', tree)
    expect(await listWords()).toMatchObject([
      { starred: true, note: 'in the park', translation: 'a tree', chosenSense: { gloss: 'shaft' } },
    ])
  })

  it('fills in a word that was not found before, without replacing a typed translation', async () => {
    const { id } = await recordLookup('arbol', 'es-en', [])
    await setTranslation(id, 'mine')
    await recordLookup('arbol', 'es-en', tree)
    expect(await listWords()).toMatchObject([{ word: 'árbol', found: true, translation: 'mine' }])
  })

  it('starts a deleted word afresh', async () => {
    const { id } = await recordLookup('árbol', 'es-en', tree)
    await setNote(id, 'old')
    await deleteWord(id)
    expect(await listWords()).toEqual([])
    await recordLookup('árbol', 'es-en', tree)
    expect(await listWords()).toMatchObject([{ id, lookupCount: 1, note: '' }])
  })
})

describe('backup', () => {
  const file = async () => JSON.stringify(await exportBackup())

  it('restores into an empty app', async () => {
    await recordLookup('árbol', 'es-en', tree)
    const saved = await file()
    await db.words.clear()
    expect(await restoreBackup(parseBackup(saved))).toEqual({ added: 1, updated: 0 })
    expect(await listWords()).toMatchObject([{ word: 'árbol' }])
  })

  it('keeps the newest change for each word', async () => {
    const { id } = await recordLookup('árbol', 'es-en', tree)
    const old = parseBackup(await file())
    await db.words.update(id, { note: 'newer', updatedAt: old.words[0].updatedAt + 1 })
    await restoreBackup(old)
    expect(await listWords()).toMatchObject([{ note: 'newer' }])

    old.words[0] = { ...old.words[0], note: 'newest', updatedAt: old.words[0].updatedAt + 2 }
    expect(await restoreBackup(old)).toEqual({ added: 0, updated: 1 })
    expect(await listWords()).toMatchObject([{ note: 'newest' }])
  })

  it('merges the same word saved under another id', async () => {
    await recordLookup('árbol', 'es-en', tree, { now: 1 })
    const other = parseBackup(await file())
    await db.words.clear()
    const { id } = await recordLookup('arbol', 'es-en', tree, { now: 2 })
    other.words[0].updatedAt = 3
    await restoreBackup(other)
    expect(await listWords()).toMatchObject([{ id, firstLookedUpAt: 1 }])
  })

  it('brings a deletion across', async () => {
    const { id } = await recordLookup('árbol', 'es-en', tree)
    const backup = parseBackup(await file())
    backup.words[0] = { ...backup.words[0], deletedAt: 1, updatedAt: backup.words[0].updatedAt + 1 }
    await restoreBackup(backup)
    expect((await db.words.get(id))?.deletedAt).toBe(1)
  })

  it('rejects other or damaged files without changing anything', async () => {
    await recordLookup('árbol', 'es-en', tree)
    const good = parseBackup(await file())
    expect(() => parseBackup('{}')).toThrow()
    expect(() => parseBackup('not json')).toThrow()
    expect(() => parseBackup(JSON.stringify({ ...good, words: [{ ...good.words[0], lookupCount: 'x' }] }))).toThrow()
    expect(() => parseBackup(JSON.stringify({ ...good, settings: [{ id: 'toString', value: 1, updatedAt: 1 }] }))).toThrow()
  })
})
