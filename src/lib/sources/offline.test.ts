import { beforeEach, describe, expect, it } from 'vitest'
import { createOfflineStore } from './offline'

/** The parts of the browser's Cache API the store uses. */
function fakeCaches(): CacheStorage {
  const all = new Map<string, Map<string, string>>()
  return {
    keys: async () => [...all.keys()],
    delete: async (name: string) => all.delete(name),
    open: async (name: string) => {
      const files = all.get(name) ?? all.set(name, new Map()).get(name)!
      return {
        match: async (url: string) => (files.has(url) ? new Response(files.get(url)) : undefined),
        put: async (url: string, r: Response) => void files.set(url, await r.text()),
      }
    },
  } as unknown as CacheStorage
}

const BASE = 'https://example.org/data/'
let online: boolean
let flaky: { path?: string; failures: number }
let files: Record<string, unknown>
let requests: string[]
let caches: CacheStorage

const publish = (build: string) => {
  const shards = { es: { shards: ['ca'] }, en: { shards: ['go'] } }
  files = { 'wiktionary/meta.json': { build, ...shards }, 'tatoeba/meta.json': shards }
  for (const lang of ['es', 'en']) {
    files[`wiktionary/labels-${lang}.json`] = build
    for (const set of ['wiktionary', 'tatoeba']) files[`${set}/${lang}/${shards[lang as 'es' | 'en'].shards[0]}.json`] = build
  }
}
const fetchFile = (async (url: string) => {
  const path = url.slice(BASE.length)
  if (!online) throw new TypeError('offline')
  if (path === flaky.path && flaky.failures-- > 0) throw new TypeError('connection reset')
  requests.push(path)
  return path in files ? new Response(JSON.stringify(files[path])) : new Response('', { status: 404 })
}) as typeof fetch

/** A store as it is after opening the app. */
const open = () => createOfflineStore(BASE, caches, fetchFile, [0, 0])
const word = 'wiktionary/es/ca.json'

beforeEach(() => {
  online = true
  flaky = { failures: 0 }
  requests = []
  caches = fakeCaches()
  publish('one')
})

describe('offline dictionary', () => {
  it('keeps the files that were used', async () => {
    await open().load(word)
    online = false
    expect(await open().load(word)).toBe('one')
    await expect(open().load('wiktionary/en/go.json')).rejects.toThrow()
  })

  it('never mixes files of two builds', async () => {
    await open().load(word)
    publish('two')
    expect(await open().load(word)).toBe('two')
    expect(await caches.keys()).toHaveLength(1)
  })

  it('works again once there is a connection', async () => {
    const store = open()
    online = false
    await expect(store.load(word)).rejects.toThrow()
    online = true
    expect(await store.load(word)).toBe('one')
  })

  it('downloads everything, continuing after an interruption', async () => {
    const missing = files['tatoeba/en/go.json']
    delete files['tatoeba/en/go.json']
    await expect(open().download(() => {})).rejects.toThrow()
    expect((await open().state()).complete).toBe(false)
    files['tatoeba/en/go.json'] = missing
    requests = []
    let progress = [0, 0]
    await open().download((...p) => (progress = p))
    expect(progress).toEqual([6, 6])
    expect(requests.filter((r) => !r.endsWith('meta.json')).length).toBeLessThan(6)
    online = false
    const store = open()
    expect(await store.state()).toEqual({ complete: true, outdated: false })
    for (const path of Object.keys(files)) await store.load(path)
  })

  it('tries a failed file again', async () => {
    flaky = { path: word, failures: 2 }
    await open().download(() => {})
    expect((await open().state()).complete).toBe(true)
  })

  it('uses a downloaded build until it is updated', async () => {
    await open().download(() => {})
    publish('two')
    const store = open()
    expect(await store.load(word)).toBe('one')
    expect(await store.state()).toEqual({ complete: true, outdated: true })
    await store.download(() => {})
    expect(await store.load(word)).toBe('two')
    expect(await store.state()).toEqual({ complete: true, outdated: false })
    expect(await caches.keys()).toHaveLength(1)
  })

  it('can be removed', async () => {
    const store = open()
    await store.download(() => {})
    await store.remove()
    expect(await store.state()).toEqual({ complete: false, outdated: false })
  })
})
