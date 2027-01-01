import Dexie, { type EntityTable } from 'dexie'
import type { Direction } from '../sources/types'

export const SCHEMA_VERSION = 1

export interface ChosenSense {
  source: string
  entryRef: { word: string; pos: string }
  gloss: string
}

export interface SavedWord {
  id: string
  /** Direction plus the word without accents; one record per key. */
  key: string
  word: string
  direction: Direction
  firstLookedUpAt: number
  lastLookedUpAt: number
  lookupCount: number
  starred: boolean
  chosenSense: ChosenSense | null
  translation: string
  note: string
  source: string
  found: boolean
  createdAt: number
  updatedAt: number
  deletedAt: number | null
  schemaVersion: number
}

export interface Setting {
  id: 'uiLang' | 'direction' | 'autoStudy' | 'region'
  value: string | boolean
  updatedAt: number
}

export const db = new Dexie('buscabulario') as Dexie & {
  words: EntityTable<SavedWord, 'id'>
  settings: EntityTable<Setting, 'id'>
}

db.version(SCHEMA_VERSION).stores({ words: 'id, &key', settings: 'id' })
