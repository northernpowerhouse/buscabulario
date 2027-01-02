import type { Loader } from './types'

/** Keeps files in memory once loaded; failed loads are retried on the next call. */
export function remember(load: Loader): Loader {
  const cache = new Map<string, Promise<unknown>>()
  return (path) => {
    let p = cache.get(path)
    if (!p) {
      p = load(path)
      p.catch(() => cache.delete(path))
      cache.set(path, p)
    }
    return p
  }
}

export const fetchFrom =
  (base: string): Loader =>
  async (path) => {
    const r = await fetch(base + path)
    if (!r.ok) throw new Error(`${r.status} ${path}`)
    return r.json()
  }
