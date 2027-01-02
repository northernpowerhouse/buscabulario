import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Result } from '../sources/types'
import { exportBackup, parseBackup, restoreBackup } from './backup'
import { db } from './db'
import { answer, dueToday, endOfDay, loadCards, pickNext, previewWaits, question, reviewCard } from './study'
import { deleteWord, editMeaning, recordLookup, setStarred } from './words'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const NOW = new Date(2027, 0, 4, 10).getTime()

const result = (word: string, ...glosses: string[]): Result => ({
  source: 'wiktionary',
  word,
  pos: 'verb',
  senses: glosses.map((gloss) => ({ gloss, tags: [], examples: [], translations: [] })),
  via: [],
  rank: 0,
  attribution: { name: 'Wiktionary', licence: '', licenceUrl: '' },
  examples: [],
})
const clear = () => Promise.all(db.tables.map((t) => t.clear()))
beforeEach(clear)

const study = (word: string, ...results: Result[]) => recordLookup(word, 'es-en', results, { autoStudy: true })
const find = async (q: string) => (await loadCards()).find((c) => question(c) === q)!

describe('cards', () => {
  it('has one for each meaning and direction, in the infinitive', async () => {
    await study('fuimos', result('ir', 'to go (away)'), result('ser', 'to be'))
    expect((await loadCards()).map((c) => `${question(c)} = ${answer(c)}`)).toEqual([
      'ir = to go', 'ser = to be', 'to go = ir', 'to be = ser',
    ])
    expect((await find('ir')).meaning.description).toBe('away')
  })

  it('has one for a meaning that two words share', async () => {
    await study('fuimos', result('ir', 'to go'))
    await study('ir', result('ir', 'to go'))
    expect(await loadCards()).toHaveLength(2)
  })

  it('covers starred words with a translation only', async () => {
    const { id } = await study('ir', result('ir', 'to go'))
    await setStarred(id, false)
    await study('xqzvw')
    expect(await loadCards()).toEqual([])
  })

  it('says which answer is not meant when two cards ask the same', async () => {
    await study('banco', result('banco', 'bank', 'bench'))
    await study('ir', result('ir', 'to go (away)', 'to suit (of clothes)'))
    const told = (await loadCards()).filter((c) => c.not.length)
    expect(told.map((c) => [question(c), answer(c), c.not])).toEqual([
      ['banco', 'bank', ['bench']],
      ['banco', 'bench', ['bank']],
    ])
  })
})

describe('scheduling', () => {
  beforeEach(() => study('ir', result('ir', 'to go')))

  it('moves the due date further the better the answer', async () => {
    const waits = await previewWaits(await find('ir'), NOW)
    expect(waits[0]).toBe(MINUTE)
    expect(waits[1]).toBeGreaterThan(waits[0])
    expect(waits[2]).toBeGreaterThan(waits[1])
    expect(waits[3]).toBeGreaterThan(DAY)
  })

  it('does what the buttons said', async () => {
    for (const grade of [1, 2, 3, 4] as const) {
      await db.cards.clear()
      const card = await find('ir')
      const waits = await previewWaits(card, NOW)
      expect((await reviewCard(card, grade, { now: NOW })).dueAt - NOW).toBe(waits[grade - 1])
    }
  })

  it('spaces a card out as it is answered well, and brings it back soon after Again', async () => {
    const card = await find('ir')
    let now = NOW
    const waits: number[] = []
    for (let i = 0; i < 5; i++) {
      const { dueAt } = await reviewCard(card, 3, { now })
      waits.push(dueAt - now)
      now = dueAt
    }
    expect(waits[1]).toBeGreaterThanOrEqual(DAY)
    expect(waits.slice(1)).toEqual(waits.slice(1).sort((a, b) => a - b))
    expect(waits[4]).toBeGreaterThan(30 * DAY)

    const missed = await reviewCard(card, 1, { now })
    expect(missed.dueAt - now).toBe(10 * MINUTE)
    expect(missed.lapses).toBe(1)
  })

  it('keeps the two directions independent', async () => {
    await reviewCard(await find('ir'), 4, { now: NOW })
    expect((await find('ir')).saved?.reps).toBe(1)
    expect((await find('to go')).saved).toBeUndefined()
  })

  it('logs every review', async () => {
    const card = await find('ir')
    await reviewCard(card, 4, { now: NOW })
    await reviewCard(card, 1, { now: NOW + 2 * DAY, source: 'quiz' })
    expect(await db.reviews.orderBy('cardId').toArray()).toHaveLength(2)
    expect((await db.reviews.toArray()).sort((a, b) => a.reviewedAt - b.reviewedAt)).toMatchObject([
      { rating: 4, elapsedDays: 0, source: 'flashcard' },
      { rating: 1, elapsedDays: 2, source: 'quiz' },
    ])
  })

  it('keeps progress when a word is unstarred, and drops it when it is deleted', async () => {
    const word = await study('ir', result('ir', 'to go'))
    await reviewCard(await find('ir'), 3, { now: NOW })
    await setStarred(word.id, false)
    await setStarred(word.id, true)
    await editMeaning(word.id, (await find('ir')).meaning, { translation: 'to go away' })
    expect((await find('ir')).saved?.reps).toBe(1)
    await deleteWord(word.id)
    await study('ir', result('ir', 'to go'))
    const card = await find('ir')
    expect(card.saved).toBeUndefined()
    expect((await reviewCard(card, 3, { now: NOW })).reps).toBe(1)
  })

  it('is part of the backup', async () => {
    await reviewCard(await find('ir'), 4, { now: NOW })
    const saved = JSON.stringify(await exportBackup())
    await clear()
    await restoreBackup(parseBackup(saved))
    expect((await find('ir')).saved).toMatchObject({ reps: 1, state: 2 })
    expect(await db.reviews.count()).toBe(1)
    await restoreBackup(parseBackup(saved))
    expect(await db.reviews.count()).toBe(1)
  })
})

describe('today', () => {
  it('counts new cards and ones due before midnight', async () => {
    await study('ir', result('ir', 'to go'))
    await reviewCard(await find('ir'), 4, { now: NOW })
    const cards = await loadCards()
    expect(dueToday(cards, NOW)).toHaveLength(1)
    const { dueAt } = (await find('ir')).saved!
    expect(dueToday(cards, dueAt - DAY)).toHaveLength(1)
    // Hours early, but on the day itself.
    expect(dueToday(cards, endOfDay(dueAt) - DAY + 1)).toHaveLength(2)
  })

  it('shows finished waits, then reviews, then new cards, then ones still waiting', async () => {
    await study('a', result('a', 'one'))
    await study('b', result('b', 'two'))
    await reviewCard(await find('a'), 1, { now: NOW })
    await reviewCard(await find('b'), 4, { now: NOW - 400 * DAY })
    const cards = (await loadCards()).filter((c) => c.saved || question(c) === 'one')
    const order = (now: number) => {
      const left = [...cards]
      const shown: string[] = []
      for (let c; (c = pickNext(left, now)); left.splice(left.indexOf(c), 1)) shown.push(question(c))
      return shown
    }
    expect(order(NOW)).toEqual(['b', 'one', 'a'])
    expect(order(NOW + 2 * MINUTE)).toEqual(['a', 'b', 'one'])
  })

  it('does not show the other side of a card right after it', async () => {
    await study('a', result('a', 'one'))
    await study('b', result('b', 'two'))
    const cards = await loadCards()
    const a = await find('a')
    expect(pickNext(cards.filter((c) => c.id !== a.id && question(c) !== 'b'), NOW, a)?.meaning.word).toBe('b')
    expect(pickNext(cards.filter((c) => c.meaning.word === 'a' && c.id !== a.id), NOW, a)?.meaning.word).toBe('a')
  })
})
