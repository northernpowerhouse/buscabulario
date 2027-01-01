<script lang="ts">
  import { createLookup } from '../lookup'
  import { fetchLoader } from '../sources/loader'
  import type { Direction, Result } from '../sources/types'
  import { wordReferenceUrl } from '../sources/wordreference'
  import { t, ui } from '../i18n.svelte'
  import ResultCard from './ResultCard.svelte'

  const lookup = createLookup(fetchLoader())

  function initialDirection(): Direction {
    const saved = localStorage.getItem('direction')
    if (saved === 'es-en' || saved === 'en-es') return saved
    return ui.lang === 'es' ? 'en-es' : 'es-en'
  }

  let direction = $state<Direction>(initialDirection())
  let query = $state('')
  let searched = $state<{ query: string; direction: Direction } | null>(null)
  let results = $state<Result[]>([])
  let status = $state<'idle' | 'loading' | 'error'>('idle')
  let latest = 0

  function switchDirection() {
    direction = direction === 'es-en' ? 'en-es' : 'es-en'
    localStorage.setItem('direction', direction)
    if (searched) search()
  }

  async function search(event?: SubmitEvent) {
    event?.preventDefault()
    const q = query.trim()
    if (!q) return
    const id = ++latest
    status = 'loading'
    try {
      const found = await lookup(q, direction)
      if (id !== latest) return
      results = found
      searched = { query: q, direction }
      status = 'idle'
    } catch {
      if (id === latest) status = 'error'
    }
  }
</script>

<form class="search" onsubmit={search} role="search">
  <div class="direction">
    <span>{direction === 'es-en' ? t('dirEsEn') : t('dirEnEs')}</span>
    <button type="button" class="swap" onclick={switchDirection} aria-label={t('switchDirection')}>⇄</button>
  </div>
  <div class="row">
    <input
      type="search"
      bind:value={query}
      aria-label={t('searchLabel')}
      placeholder={direction === 'es-en' ? t('searchPlaceholderEs') : t('searchPlaceholderEn')}
      lang={direction === 'es-en' ? 'es' : 'en'}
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

{#if searched && status !== 'error'}
  {#if results.length === 0}
    <div class="not-found">
      <p><strong>{t('notFound', { q: searched.query })}</strong></p>
      <p>{t('notFoundHint')}</p>
    </div>
  {:else}
    {#each results as result (result.word + result.pos)}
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
