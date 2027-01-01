import { describe, expect, it } from 'vitest'
import { fold, shardFor, shardKey } from './fold'

describe('fold', () => {
  it('removes accents and case', () => {
    expect(fold('Árbol')).toBe('arbol')
    expect(fold('AÑO')).toBe('ano')
    expect(fold('pingüino')).toBe('pinguino')
    expect(fold('está')).toBe(fold('esta'))
  })
})

describe('shard files', () => {
  it('pads short words and replaces non-letters', () => {
    expect(shardKey('a', 2)).toBe('a_')
    expect(shardKey("o'clock", 3)).toBe('o_c')
    expect(shardKey('casa', 2)).toBe('ca')
  })

  it('picks the longest listed prefix', () => {
    const shards = new Set(['ca', 'cas', 'co', 'a_'])
    expect(shardFor('casa', shards, 4)).toBe('cas')
    expect(shardFor('cama', shards, 4)).toBe('ca')
    expect(shardFor('a', shards, 4)).toBe('a_')
    expect(shardFor('zz', shards, 4)).toBeNull()
  })
})
