import { shardPaths, type Loader, type Versions } from './types'

// Dictionary files keep their names when the data is rebuilt, and files of different builds don't
// fit together, so each build gets a cache of its own, named after the contents of its meta files.
const PREFIX = 'dictionary-'
const COMPLETE = 'complete'
const METAS = ['wiktionary/meta.json', 'tatoeba/meta.json']
const PARALLEL = 8
const RETRY_AFTER = [1000, 3000, 9000]

interface Build {
  cache: Cache
  name: string
  complete: boolean
}

/** Loads dictionary files, keeping each one for offline use, and can download them all. */
export function createOfflineStore(base: string, caches: CacheStorage, fetchFile: typeof fetch = fetch, retryAfter = RETRY_AFTER) {
  let build: Promise<Build> | undefined

  async function get(path: string, init?: RequestInit): Promise<Response> {
    const r = await fetchFile(base + path, init)
    if (!r.ok) throw new Error(`${r.status} ${path}`)
    return r
  }

  /** For the full download: among thousands of files, one is likely to fail now and then. */
  async function getWithRetries(path: string): Promise<Response> {
    for (const wait of retryAfter) {
      try {
        return await get(path, { cache: 'no-cache' })
      } catch {
        await new Promise((resolve) => setTimeout(resolve, wait))
      }
    }
    return get(path, { cache: 'no-cache' })
  }

  async function published(): Promise<{ name: string; metas: string[] }> {
    const metas = await Promise.all(METAS.map(async (p) => (await get(p, { cache: 'no-cache' })).text()))
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(metas.join('\n'))))
    return { name: PREFIX + [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join(''), metas }
  }

  async function open(name: string): Promise<Build> {
    const cache = await caches.open(name)
    return { cache, name, complete: !!(await cache.match(base + COMPLETE)) }
  }

  /** Opens the cache for a published build, with its meta files in it. */
  async function adopt({ name, metas }: { name: string; metas: string[] }): Promise<Build> {
    const b = await open(name)
    await Promise.all(METAS.map((p, i) => b.cache.put(base + p, new Response(metas[i]))))
    return b
  }

  async function removeOthers(keep: string) {
    for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== keep) await caches.delete(name)
  }

  async function choose(): Promise<Build> {
    const stored = await Promise.all((await caches.keys()).filter((n) => n.startsWith(PREFIX)).map(open))
    const complete = stored.find((b) => b.complete)
    // A whole dictionary is used until the user updates it, even when a newer one is published.
    if (complete) return complete
    try {
      const b = await adopt(await published())
      await removeOthers(b.name)
      return b
    } catch (e) {
      for (const b of stored) if (await b.cache.match(base + METAS[0])) return b
      throw e
    }
  }

  const current = () => {
    build ??= choose()
    build.catch(() => (build = undefined))
    return build
  }

  async function file({ cache }: Build, path: string): Promise<Response> {
    const stored = await cache.match(base + path)
    if (stored) return stored
    // The browser's own cache may still hold this file from an earlier build.
    const fresh = await get(path, { cache: 'no-cache' })
    // A full disk must not stop a lookup.
    await cache.put(base + path, fresh.clone()).catch(() => {})
    return fresh
  }

  const load: Loader = async (path) => (await file(await current(), path)).json()

  /** Whether the whole dictionary is stored, and whether a newer one is published (false when offline). */
  async function state(): Promise<{ complete: boolean; outdated: boolean }> {
    const b = await current()
    const outdated = b.complete && (await published().then((p) => p.name !== b.name, () => false))
    return { complete: b.complete, outdated }
  }

  /** Stores every file of the published build. An interrupted download continues where it stopped. */
  async function download(onProgress: (done: number, total: number) => void): Promise<void> {
    const b = await adopt(await published())
    const versions = (await Promise.all(
      METAS.map(async (p) => (await b.cache.match(base + p))!.json()),
    )) as Versions
    const paths = shardPaths(versions)
    const queue = [...paths]
    let done = 0
    const worker = async () => {
      for (let path = queue.pop(); path; path = queue.pop()) {
        if (!(await b.cache.match(base + path))) {
          await b.cache.put(base + path, await getWithRetries(path))
        }
        onProgress(++done, paths.length)
      }
    }
    try {
      await Promise.all(Array.from({ length: PARALLEL }, worker))
    } finally {
      // One failure stops the other downloads too.
      queue.length = 0
    }
    // Published again meanwhile: the files may be of two builds.
    if ((await published()).name !== b.name) {
      await caches.delete(b.name)
      build = undefined
      throw new Error('dictionary changed during the download')
    }
    await b.cache.put(base + COMPLETE, new Response('1'))
    await removeOthers(b.name)
    build = undefined
  }

  /** Frees the space. Words looked up from now on are kept again. */
  async function remove(): Promise<void> {
    await removeOthers('')
    build = undefined
  }

  return { load, state, download, remove }
}
