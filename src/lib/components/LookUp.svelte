<script lang="ts">
  import { lookup } from '../dictionary'
  import { preferRegion } from '../meanings'
  import { saveDirection, settings } from '../saved/settings.svelte'
  import { recordLookup } from '../saved/words'
  import type { Direction, Result } from '../sources/types'
  import { wordReferenceUrl } from '../sources/wordreference'
  import { t } from '../i18n.svelte'
  import ResultCard from './ResultCard.svelte'
  import SavedWord from './SavedWord.svelte'

  let query = $state('')
  let searched = $state<{ query: string; direction: Direction } | null>(null)
  let results = $state.raw<Result[]>([])
  const shown = $derived(preferRegion(results, settings.region))
  let status = $state<'idle' | 'loading' | 'error'>('idle')
  let latest = 0
  let saved = $state<{ id: string; found: boolean } | null>(null)
  let saveError = $state(false)

  function switchDirection() {
    saveDirection(settings.direction === 'es-en' ? 'en-es' : 'es-en')
    if (searched) search()
  }

  function submit(event: SubmitEvent) {
    event.preventDefault()
    search(true)
  }

  /** Only a submitted search is recorded, not a repeat caused by switching direction. */
  async function search(submitted = false) {
    const q = query.trim()
    if (!q) return
    const direction: Direction = settings.direction
    const id = ++latest
    status = 'loading'
    saved = null
    saveError = false
    let found: Result[] | null = null
    try {
      found = await lookup(q, direction)
    } catch {
      // Still recorded below, so a search made offline isn't lost.
    }
    let record: { id: string; found: boolean } | null = null
    if (submitted) {
      try {
        record = await recordLookup(q, direction, preferRegion(found ?? [], settings.region), {
          autoStudy: settings.autoStudy,
          region: settings.region,
        })
        void navigator.storage?.persist?.()
      } catch {
        saveError = true
      }
    }
    if (id !== latest) return
    saved = record
    if (found) {
      results = found
      searched = { query: q, direction }
      status = 'idle'
    } else {
      status = 'error'
    }
  }
</script>

<form class="search" onsubmit={submit} role="search">
  <div class="direction">
    <span>{settings.direction === 'es-en' ? t('dirEsEn') : t('dirEnEs')}</span>
    <button type="button" class="swap" onclick={switchDirection} aria-label={t('switchDirection')}>⇄</button>
  </div>
  <div class="row">
    <input
      type="search"
      bind:value={query}
      aria-label={t('searchLabel')}
      placeholder={settings.direction === 'es-en' ? t('searchPlaceholderEs') : t('searchPlaceholderEn')}
      lang={settings.direction === 'es-en' ? 'es' : 'en'}
      autocapitalize="off"
      autocomplete="off"
      spellcheck="false"
      enterkeyhint="search"
    />
    <button type="submit">{t('search')}</button>
  </div>
</form>

<div aria-live="polite">
  {#if status === 'loading'}
    <p class="status">{t('loading')}</p>
  {:else if status === 'error'}
    <p class="status error">{t('loadError')}</p>
  {/if}
</div>

{#if saveError}
  <p class="status error">{t('storageError')}</p>
{/if}
{#if saved}
  {#key saved.id}
    <SavedWord id={saved.id} open={!saved.found && status === 'idle'} />
  {/key}
{/if}

{#if searched && status !== 'error'}
  {#if results.length === 0}
    <div class="not-found">
      <p><strong>{t('notFound', { q: searched.query })}</strong></p>
      <p>{t('notFoundHint')}</p>
    </div>
  {:else}
    {#each shown as result (result.word + result.pos)}
      <ResultCard {result} direction={searched.direction} />
    {/each}
  {/if}
  <a class="wr" href={wordReferenceUrl(searched.query, searched.direction)} target="_blank" rel="noopener">
    {t('openWordReference')} ↗
  </a>
{/if}

<style>
  .search {
    position: sticky;
    top: 0;
    background: var(--bg);
    padding: 0.5rem 0 0.75rem;
    z-index: 1;
  }
  .direction {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.4rem;
    font-weight: 600;
    color: var(--text-h);
  }
  .swap {
    font-size: 1.3rem;
    min-width: 3rem;
  }
  .row {
    display: flex;
    gap: 0.5rem;
  }
  input {
    flex: 1;
    min-width: 0;
    font-size: 1.15rem;
    padding: 0.65rem 0.8rem;
    border: 2px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    color: var(--text-h);
  }
  input:focus {
    outline: none;
    border-color: var(--accent);
  }
  .status {
    color: var(--muted);
  }
  .error {
    color: var(--danger);
  }
  .not-found {
    padding: 0.5rem 0;
  }
  .wr {
    display: block;
    text-align: center;
    padding: 0.8rem;
    margin: 0.5rem 0 1rem;
    border: 2px solid var(--accent);
    border-radius: 10px;
    color: var(--accent);
    font-weight: 600;
    text-decoration: none;
  }
</style>
