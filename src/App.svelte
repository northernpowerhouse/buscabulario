<script lang="ts">
  import LookUp from './lib/components/LookUp.svelte'
  import Words from './lib/components/Words.svelte'
  import { t, ui } from './lib/i18n.svelte'
  import { saveUiLang } from './lib/saved/settings.svelte'

  type Tab = 'lookup' | 'words' | 'study'
  let tab = $state<Tab>('lookup')

  const tabs: { id: Tab; label: () => string; icon: string }[] = [
    { id: 'lookup', label: () => t('tabLookup'), icon: '🔍' },
    { id: 'words', label: () => t('tabWords'), icon: '📚' },
    { id: 'study', label: () => t('tabStudy'), icon: '🃏' },
  ]
</script>

<header class="top">
  <h1>{t('appName')}</h1>
  <div class="langs" role="group" aria-label={t('interfaceLanguage')}>
    <button class={{ active: ui.lang === 'en' }} aria-pressed={ui.lang === 'en'} onclick={() => saveUiLang('en')}>EN</button>
    <button class={{ active: ui.lang === 'es' }} aria-pressed={ui.lang === 'es'} onclick={() => saveUiLang('es')}>ES</button>
  </div>
</header>

<main>
  <!-- Kept mounted so the search and its results survive switching tabs. -->
  <div hidden={tab !== 'lookup'}><LookUp /></div>
  {#if tab === 'words'}
    <Words />
  {:else if tab === 'study'}
    <p class="placeholder">{t('studyPlaceholder')}<br />{t('comingSoon')}</p>
  {/if}
</main>

<nav class="tabs">
  {#each tabs as item (item.id)}
    <button class={{ active: tab === item.id }} aria-current={tab === item.id ? 'page' : undefined} onclick={() => (tab = item.id)}>
      <span aria-hidden="true">{item.icon}</span>
      {item.label()}
    </button>
  {/each}
</nav>

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.6rem 1rem 0;
    max-width: 40rem;
    margin: 0 auto;
  }
  h1 {
    font-size: 1.25rem;
    margin: 0;
    color: var(--text-h);
  }
  .langs {
    display: flex;
    gap: 0.25rem;
  }
  .langs button {
    padding: 0.3rem 0.6rem;
    font-size: 0.9rem;
  }
  .langs .active {
    background: var(--accent);
    color: var(--on-accent);
    border-color: var(--accent);
  }
  main {
    max-width: 40rem;
    margin: 0 auto;
    padding: 0 1rem calc(5rem + env(safe-area-inset-bottom));
  }
  .placeholder {
    text-align: center;
    color: var(--muted);
    margin-top: 3rem;
  }
  .tabs {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .tabs button {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.1rem;
    border: none;
    border-radius: 0;
    background: none;
    padding: 0.55rem 0 0.6rem;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .tabs button span {
    font-size: 1.3rem;
  }
  .tabs .active {
    color: var(--accent);
    font-weight: 700;
  }
</style>
