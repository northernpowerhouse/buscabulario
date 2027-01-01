export type Direction = 'es-en' | 'en-es'
export type Lang = 'es' | 'en'

export const sourceLang = (d: Direction): Lang => (d === 'es-en' ? 'es' : 'en')

/** Fetches a JSON file under public/data, e.g. "wiktionary/meta.json". */
export type Loader = (path: string) => Promise<unknown>

export interface Attribution {
  name: string
  licence: string
  licenceUrl: string
  url?: string
}

export interface Translation {
  word: string
  tags: string[]
}

export interface Sense {
  gloss: string
  tags: string[]
  examples: [string, string][]
  /** English→Spanish only: the Spanish words for this meaning. */
  translations: Translation[]
  /** Tatoeba sentences using the word in this meaning. */
  sentences?: Example[]
}

export interface FormLink {
  /** The word as typed in the dictionary, e.g. "fuimos". */
  form: string
  /** e.g. "first-person plural preterite indicative of ser". */
  label: string
}

export interface Example {
  text: string
  translation: string
  author: string
  translationAuthor: string
  id: number
  translationId: number
}

export interface Result {
  source: string
  word: string
  pos: string
  gender?: 'm' | 'f' | 'mf'
  senses: Sense[]
  /** Set when the query was an inflected or alternative form of this word. */
  via: FormLink[]
  /** Lower ranks first. */
  rank: number
  attribution: Attribution
  examples: Example[]
}

export interface DictionarySource {
  id: string
  name: string
  lookup(query: string, direction: Direction): Promise<Result[]>
}
