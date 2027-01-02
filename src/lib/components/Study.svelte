<script lang="ts">
  import { posLabel, t, ui } from '../i18n.svelte'
  import { answer, dueToday, endOfDay, GRADES, loadCards, pickNext, previewWaits, question, reviewCard, type StudyCard } from '../saved/study'
  import { pageUrl } from '../sources/wiktionary'
  import { sourceLang, type Lang } from '../sources/types'

  let cards = $state.raw<StudyCard[]>()
  let now = $state(Date.now())
  let current = $state.raw<StudyCard>()
  let waits = $state.raw<number[]>([])
  let reviewing = $state(false)
  let revealed = $state(false)
  let busy = false
  let failed = $state(false)
  let showButton = $state<HTMLButtonElement>()

  const due = $derived(cards ? dueToday(cards, now) : [])
  const nextDue = $derived(Math.min(...(cards ?? []).map((c) => c.saved?.dueAt ?? Infinity)))

  async function refresh() {
    try {
      cards = await loadCards()
      now = Date.now()
    } catch {
      failed = true
    }
  }

  async function show(previous?: StudyCard) {
    await refresh()
    current = cards && pickNext(cards, now, previous)
    revealed = false
    if (current) waits = await previewWaits(current, now)
    else reviewing = false
  }

  async function start() {
    reviewing = true
    await show()
  }

  async function grade(g: (typeof GRADES)[number]) {
    // A double tap must not grade the next card too.
    if (!current || !revealed || busy) return
    busy = true
    try {
      await reviewCard(current, g)
      await show(current)
    } catch {
      failed = true
    } finally {
      busy = false
    }
  }

  function onKey(e: KeyboardEvent) {
    if (!reviewing || !revealed || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    const g = GRADES.find((g) => String(g) === e.key)
    if (g) void grade(g)
  }

  // A new day can start while the app stays open in the background.
  const onVisible = () => document.visibilityState === 'visible' && !reviewing && refresh()

  $effect(() => {
    void refresh()
  })
  $effect(() => {
    if (current && !revealed) showButton?.focus({ preventScroll: true })
  })

  const langs = (c: StudyCard): { from: Lang; to: Lang } => {
    const from = sourceLang(c.meaning.direction)
    const to = from === 'es' ? 'en' : 'es'
    return c.side === 'forward' ? { from, to } : { from: to, to: from }
  }

  function wait(ms: number): string {
    const minutes = ms / 60_000
    const [value, unit] =
      minutes < 60 ? [minutes, 'minute'] : minutes < 24 * 60 ? [minutes / 60, 'hour']
      : minutes < 60 * 24 * 60 ? [minutes / 1440, 'day'] : minutes < 730 * 24 * 60 ? [minutes / 43_800, 'month']
      : [minutes / 525_960, 'year']
    return new Intl.NumberFormat(ui.lang, { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: 0 }).format(
      Math.max(1, Math.round(value)),
    )
  }
  const day = (ms: number) => new Date(ms).toLocaleDateString(ui.lang, { weekday: 'long', day: 'numeric', month: 'long' })
</script>

<svelte:window onkeydown={onKey} />
<svelte:document onvisibilitychange={onVisible} />

{#if failed}
  <p class="error">{t('storageError')}</p>
{/if}

{#if reviewing && current}
  {const lang = $derived(langs(current))}
  {const m = $derived(current.meaning)}
  <div class="top">
    <span>{t('cardsLeft', { n: String(due.length) })}</span>
    <button type="button" onclick={() => (reviewing = false)}>{t('stopReview')}</button>
  </div>
  <article class="flashcard">
    <p class="meta">{lang.from === 'es' ? t('dirEsEn') : t('dirEnEs')}{m.pos ? ` · ${posLabel(m.pos)}` : ''}</p>
    <p class="question" lang={lang.from}>{question(current)}</p>
    {#if m.description}<p class="use">({m.description})</p>{/if}
    {#if current.not.length}<p class="use">{t('notThis', { words: current.not.join(', ') })}</p>{/if}
    <div aria-live="polite">
      {#if revealed}
        <hr />
        <p class="answer" lang={lang.to}>{answer(current)}</p>
        {#each current.notes as note (note)}<p class="user-note">{note}</p>{/each}
        {#if m.source === 'wiktionary'}
          <p class="licence">
            {t('from')}
            <a href={pageUrl(m.word, sourceLang(m.direction))} target="_blank" rel="noopener">Wiktionary</a>
            (<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>)
          </p>
        {/if}
      {/if}
    </div>
  </article>
  <div class="controls">
    {#if revealed}
      {#each GRADES as g, i (g)}
        <button type="button" class="grade g{g}" onclick={() => grade(g)}>
          {t(`grade${g}`)}
          <small>{waits[i] === undefined ? '' : wait(waits[i])}</small>
        </button>
      {/each}
    {:else}
      <button type="button" class="show" bind:this={showButton} onclick={() => (revealed = true)}>{t('showAnswer')}</button>
    {/if}
  </div>
{:else if cards}
  <div class="overview">
    {#if !cards.length}
      <p>{t('noCards')}</p>
    {:else}
      {#if due.length}
        {const fresh = $derived(due.filter((c) => !c.saved).length)}
        <p class="due">{t('dueToday', { n: String(due.length) })}</p>
        {#if fresh}<p class="meta">{t('dueNew', { n: String(fresh) })}</p>{/if}
        <button type="button" class="show" onclick={start}>{t('startReview')}</button>
      {:else}
        <p class="due">{t('nothingDue')}</p>
        {#if nextDue >= endOfDay(now) && nextDue < Infinity}<p class="meta">{t('nextDue', { date: day(nextDue) })}</p>{/if}
      {/if}
      <p class="meta">{t('allCards', { n: String(cards.length) })}</p>
    {/if}
  </div>
{/if}

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin: 0.6rem 0;
    color: var(--muted);
  }
  .flashcard {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 1rem;
    min-height: 45dvh;
    margin-bottom: 6.5rem;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .question,
  .answer {
    font-size: 1.8rem;
    line-height: 1.25;
    font-weight: 700;
    color: var(--text-h);
    margin: 1.2rem 0 0.5rem;
  }
  .use,
  .meta,
  .licence {
    color: var(--muted);
    margin: 0.3rem 0;
  }
  .licence {
    font-size: 0.8rem;
  }
  hr {
    border: none;
    border-top: 1px solid var(--border);
    margin: 1.2rem 0 0;
  }
  .user-note {
    white-space: pre-line;
  }
  /* Just above the tab bar, where a thumb reaches. */
  .controls {
    position: fixed;
    left: 0;
    right: 0;
    bottom: calc(4.6rem + env(safe-area-inset-bottom));
    max-width: 40rem;
    margin: 0 auto;
    padding: 0.5rem 1rem;
    background: var(--bg);
    display: flex;
    gap: 0.4rem;
  }
  .show {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
    min-height: 3.4rem;
    width: 100%;
  }
  .grade {
    flex: 1;
    min-width: 0;
    min-height: 3.4rem;
    padding: 0.3rem 0.1rem;
    font-weight: 600;
  }
  .grade small {
    display: block;
    color: var(--muted);
    font-weight: 400;
  }
  .g3 {
    border-color: var(--accent);
  }
  .overview {
    text-align: center;
    margin-top: 2.5rem;
  }
  .overview .show {
    max-width: 20rem;
    margin: 1rem auto;
    display: block;
  }
  .due {
    font-size: 1.3rem;
    font-weight: 700;
    color: var(--text-h);
    margin: 0;
  }
  .error {
    color: var(--danger);
  }
</style>
