// Same rules as fold() and shard_key() in data/build_wiktionary.py.

export function fold(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '')
}

export function shardKey(folded: string, length: number): string {
  const padded = (folded + '_'.repeat(length)).slice(0, length)
  return [...padded].map((c) => (c >= 'a' && c <= 'z' ? c : '_')).join('')
}

/** The longest listed prefix of a folded word, or null if no file can hold it. */
export function shardFor(folded: string, shards: Set<string>, maxLength: number): string | null {
  for (let n = maxLength; n > 0; n--) {
    const key = shardKey(folded, n)
    if (shards.has(key)) return key
  }
  return null
}
