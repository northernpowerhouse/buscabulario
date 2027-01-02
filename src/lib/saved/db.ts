import Dexie, { type EntityTable } from 'dexie'
import type { Meaning } from '../meanings'
import type { Direction } from '../sources/types'
import { upgradeWord, type WordV1 } from './upgrade'

export const SCHEMA_VERSION = 2

interface Stamps {
  createdAt: number
  updatedAt: number
  deletedAt: number | null
  schemaVersion: number
}

export interface SavedWord extends Stamps {
  id: string
  /** Direction plus the word without accents; one record per key. */
  key: string
  /** As typed: "fuimos", while its meanings belong to "ir" and "ser". */
  word: string
  direction: Direction
  firstLookedUpAt: number
  lastLookedUpAt: number
  lookupCount: number
  starred: boolean
  /** The meanings to learn. Words can share them: "fuimos" and "ir" give the same card. */
  meaningIds: string[]
  note: string
  source: string
  found: boolean
  /** Carried over from version 1 and not matched to the dictionary yet; see upgrade.ts. */
  unlinked?: boolean
}

export interface SavedMeaning extends Meaning, Stamps {}

/** forward: word → translation; reverse: translation → word. */
export type Side = 'forward' | 'reverse'
export const SIDES: Side[] = ['forward', 'reverse']
export const cardId = (meaningId: string, side: Side) => `${meaningId}:${side}`

/** The schedule of one card. A card that was never reviewed has no record. */
export interface SavedCard extends Stamps {
  id: string
  meaningId: string
  side: Side
  dueAt: number
  lastReviewAt: number | null
  /** ts-fsrs State: 0 new, 1 learning, 2 review, 3 relearning. */
  state: 0 | 1 | 2 | 3
  scheduleStatus: 'new' | 'learning' | 'review'
  stability: number
  stabilityFast: number
  difficulty: number
  reps: number
  lapses: number
  scheduledDays: number
  learningStep: number
}

export interface Review {
  id: string
  cardId: string
  /** 1 Again, 2 Hard, 3 Good, 4 Easy. */
  rating: number
  reviewedAt: number
  /** Days since the previous review, 0 for the first. */
  elapsedDays: number
  /** Days until the next one, as decided by this review. */
  scheduledDays: number
  source: 'flashcard' | 'quiz'
}

export interface Setting {
  id: 'uiLang' | 'direction' | 'autoStudy' | 'region'
  value: string | boolean
  updatedAt: number
}

export const db = new Dexie('buscabulario') as Dexie & {
  words: EntityTable<SavedWord, 'id'>
  meanings: EntityTable<SavedMeaning, 'id'>
  cards: EntityTable<SavedCard, 'id'>
  reviews: EntityTable<Review, 'id'>
  settings: EntityTable<Setting, 'id'>
}

db.version(1).stores({ words: 'id, &key', settings: 'id' })
db.version(2)
  .stores({ meanings: 'id', cards: 'id', reviews: 'id, cardId' })
  .upgrade(async (tx) => {
    const upgraded = ((await tx.table('words').toArray()) as WordV1[]).map(upgradeWord)
    await tx.table('words').bulkPut(upgraded.map((u) => u.word))
    await tx.table('meanings').bulkPut(upgraded.flatMap((u) => u.meanings))
  })
