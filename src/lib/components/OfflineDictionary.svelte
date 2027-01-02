<script lang="ts">
  import { offlineStore, reloadDictionary } from '../dictionary'
  import { t } from '../i18n.svelte'

  let status = $state.raw<{ complete: boolean; outdated: boolean }>()
  let percent = $state<number>()
  let failed = $state(false)

  // Fails without a connection on a device that has no dictionary files yet.
  const refresh = async () => (status = await offlineStore!.state().catch(() => ({ complete: false, outdated: false })))

  $effect(() => {
    if (offlineStore) void refresh()
  })

  async function download() {
    failed = false
    percent = 0
    try {
      await offlineStore!.download((done, total) => (percent = Math.floor((done / total) * 100)))
      reloadDictionary()
      void navigator.storage?.persist?.()
    } catch {
      failed = true
    }
    percent = undefined
    await refresh()
  }

  async function remove() {
    await offlineStore!.remove()
    reloadDictionary()
    await refresh()
  }
</script>

{#if offlineStore && status}
  <section>
    <h2>{t('offlineDictionary')}</h2>
    <p>
      {status.complete ? t('offlineReady') : t('offlineHint')}
      {#if status.outdated}{t('offlineOutdated')}{/if}
    </p>
    {#if percent !== undefined}
      <p>{t('offlineProgress', { percent: String(percent) })}</p>
      <progress max="100" value={percent} aria-label={t('offlineDictionary')}></progress>
    {:else}
      <div class="actions">
        {#if !status.complete || status.outdated}
          <button type="button" onclick={download}>{status.complete ? t('offlineUpdate') : t('offlineDownload')}</button>
        {/if}
        {#if status.complete}
          <button type="button" onclick={remove}>{t('offlineRemove')}</button>
        {/if}
      </div>
    {/if}
    <p class="error" aria-live="polite">{failed ? t('offlineFailed') : ''}</p>
  </section>
{/if}

<style>
  section {
    border-top: 1px solid var(--border);
    margin-top: 1.5rem;
  }
  h2 {
    font-size: 1.1rem;
    color: var(--text-h);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  progress {
    width: 100%;
    accent-color: var(--accent);
  }
  .error {
    color: var(--danger);
  }
</style>
