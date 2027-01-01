import type { Direction } from './types'

// Link only: WordReference's terms forbid automated access, so nothing is ever fetched from it.
export function wordReferenceUrl(word: string, direction: Direction): string {
  const pair = direction === 'es-en' ? 'esen' : 'enes'
  return `https://www.wordreference.com/${pair}/${encodeURIComponent(word.trim())}`
}
