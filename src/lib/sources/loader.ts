import type { Loader } from './types'

/** Fetches files from public/data once each; failed fetches are retried on the next call. */
export function fetchLoader(base = `${import.meta.env.BASE_URL}data/`): Loader {
  const cache = new Map<string, Promise<unknown>>()
  return (path) => {
    let p = cache.get(path)
    if (!p) {
      p = fetch(base + path).then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${path}`)
        return r.json()
      })
      p.catch(() => cache.delete(path))
      cache.set(path, p)
    }
    return p
  }
}
