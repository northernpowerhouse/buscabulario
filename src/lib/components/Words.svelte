<script lang="ts">
  import { liveQuery } from 'dexie'
  import { lookup } from '../dictionary'
  import { t } from '../i18n.svelte'
  import { exportBackup, parseBackup, restoreBackup } from '../saved/backup'
  import type { Region } from '../meanings'
  import type { SavedWord } from '../saved/db'
  import { saveFile } from '../saved/saveFile'
  import { loadSettings, saveAutoStudy, saveRegion, settings } from '../saved/settings.svelte'
  import { linkMeanings } from '../saved/upgrade'
  import { listWords } from '../saved/words'
  import OfflineDictionary from './OfflineDictionary.svelte'
  import SavedWordCard from './SavedWord.svelte'

  let words = $state<SavedWord[]>()
  let starredOnly = $state(false)
  let message = $state('')
  let failed = $state(false)

  $effect(() => {
    const sub = liveQuery(listWords).subscribe({ next: (w) => (words = w), error: () => (failed = true) })
    return () => sub.unsubscribe()
  })

  const shown = $derived(words?.filter((w) => !starredOnly || w.starred) ?? [])

  // Safari removes a site's stored data after a week of disuse unless it's on the Home Screen.
  const onIos = /iP(hone|ad|od)/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches

  async function download() {
    const name = `buscabulario-${new Date().toISOString().slice(0, 10)}.json`
    await saveFile(name, JSON.stringify(await exportBackup()))
  }

  async function restore(input: HTMLInputElement) {
    const file = input.files?.[0]
    if (!file) return
    try {
      const { added, updated } = await restoreBackup(parseBackup(await file.text()))
      await loadSettings()
      void linkMeanings(lookup)
      message = t('restored', { added: String(added), updated: String(updated) })
    } catch {
      message = t('restoreFailed')
    }
    input.value = ''
  }
</script>

{#if failed}
  <p class="error">{t('storageError')}</p>
{:else if words}
  <div class="filter" role="group" aria-label={t('show')}>
    <button class={{ active: !starredOnly }} aria-pressed={!starredOnly} onclick={() => (starredOnly = false)}>{t('allWords')} ({words.length})</button>
    <button class={{ active: starredOnly }} aria-pressed={starredOnly} onclick={() => (starredOnly = true)}>★ {t('tabStudy')} ({words.filter((w) => w.starred).length})</button>
  </div>

  {#each shown as w (w.id)}
    <SavedWordCard id={w.id} />
  {:else}
    <p class="empty">{starredOnly ? t('noStarred') : t('noWords')}</p>
  {/each}
{/if}

<section>
  <h2>{t('settingsBackup')}</h2>
  <label class="check">
    <input type="checkbox" checked={settings.autoStudy} onchange={(e) => saveAutoStudy(e.currentTarget.checked)} />
    {t('autoStudy')}
  </label>
  <label class="region">
    {t('spanishVariety')}
    <select value={settings.region} onchange={(e) => saveRegion(e.currentTarget.value as Region)}>
      <option value="peninsular">{t('peninsular')}</option>
      <option value="latam">{t('latam')}</option>
    </select>
  </label>
  <p>{t('backupWarning')}</p>
  {#if onIos}<p>{t('iosHint')}</p>{/if}
  <div class="actions">
    <button type="button" onclick={download}>{t('saveBackup')}</button>
    <label class="file">
      {t('restoreBackup')}
      <input type="file" accept=".json,application/json" onchange={(e) => restore(e.currentTarget)} />
    </label>
  </div>
  <p aria-live="polite">{message}</p>
</section>

<OfflineDictionary />

<style>
  .filter {
    display: flex;
    gap: 0.5rem;
    margin: 0.75rem 0;
  }
  .filter button {
    flex: 1;
  }
  .filter .active {
    border-color: var(--accent);
    font-weight: 700;
  }
  .empty {
    text-align: center;
    color: var(--muted);
    margin: 2rem 0;
  }
  section {
    border-top: 1px solid var(--border);
    margin-top: 1.5rem;
  }
  h2 {
    font-size: 1.1rem;
    color: var(--text-h);
  }
  .check {
    display: flex;
    gap: 0.6rem;
    align-items: center;
  }
  .check input {
    width: 1.3rem;
    height: 1.3rem;
    accent-color: var(--accent);
  }
  .region {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin-top: 0.8rem;
  }
  select {
    font: inherit;
    padding: 0.4rem 0.6rem;
    border: 2px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    color: var(--text-h);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .file {
    font: inherit;
    color: var(--text-h);
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: 10px;
    padding: 0.55rem 0.9rem;
    cursor: pointer;
    position: relative;
  }
  .file:focus-within {
    outline: 3px solid var(--accent);
  }
  .file input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
    font-size: 0;
  }
  .error {
    color: var(--danger);
  }
</style>
