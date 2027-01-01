<script lang="ts">
  import { liveQuery } from 'dexie'
  import { lookup } from '../dictionary'
  import { posLabel, t, ui } from '../i18n.svelte'
  import { describe, preferRegion } from '../meanings'
  import { db, type SavedWord } from '../saved/db'
  import { settings } from '../saved/settings.svelte'
  import { chooseMeaning, deleteWord, meaningOf, setNote, setStarred, setTranslation, type Meaning } from '../saved/words'

  let { id, open = false }: { id: string; open?: boolean } = $props()

  let word = $state<SavedWord>()
  let expanded = $state(false)
  // Raw: the chosen one is written to the database, which can't store a reactive proxy.
  let meanings = $state.raw<(Meaning & { label: string; text: string; note: string })[]>()
  let meaningsError = $state(false)
  // The box being typed in shows its own text, so a slower database update can't move the cursor.
  let typing = $state<{ field: 'translation' | 'note'; text: string } | null>(null)
  const w = $derived(word?.deletedAt === null ? word : undefined)

  function type(field: 'translation' | 'note', text: string) {
    typing = { field, text }
    void (field === 'note' ? setNote : setTranslation)(id, text)
  }

  $effect(() => {
    expanded = open
    const sub = liveQuery(() => db.words.get(id)).subscribe((w) => (word = w))
    return () => sub.unsubscribe()
  })

  const date = (ms: number) => new Date(ms).toLocaleDateString(ui.lang, { day: 'numeric', month: 'short', year: 'numeric' })

  const isChosen = (m: Meaning) =>
    word?.chosenSense?.gloss === m.chosenSense.gloss &&
    word.chosenSense.entryRef.word === m.chosenSense.entryRef.word &&
    word.chosenSense.entryRef.pos === m.chosenSense.entryRef.pos

  async function loadMeanings(w: SavedWord) {
    meaningsError = false
    try {
      const region = settings.region
      const results = preferRegion(await lookup(w.word, w.direction), region)
      const several = results.reduce((n, r) => n + r.senses.length, 0) > 1
      meanings = results.flatMap((r) =>
        r.senses.map((s) => ({
          ...meaningOf(r, s, w.direction, region, several),
          label: `${r.word} · ${posLabel(r.pos)}`,
          ...(({ translation, note }) => ({ text: translation, note }))(describe(s, w.direction, region)),
        })),
      )
    } catch {
      meaningsError = true
    }
  }

  async function remove(w: SavedWord) {
    if (confirm(t('confirmDelete', { word: w.word }))) await deleteWord(w.id)
  }
</script>

{#if w}
  <article class="saved" data-word={w.word}>
    <div class="head">
      <button
        type="button"
        class={['star', { on: w.starred }]}
        aria-pressed={w.starred}
        aria-label={t('starLabel', { word: w.word })}
        onclick={() => setStarred(w.id, !w.starred)}>{w.starred ? '★' : '☆'}</button
      >
      <button type="button" class="summary" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
        <span class="title"><strong lang={w.direction.slice(0, 2)}>{w.word}</strong> <span class="count">×{w.lookupCount}</span></span>
        <span class="translation">{w.translation || t('noTranslation')}</span>
        <span class="meta">{w.direction === 'es-en' ? t('dirEsEn') : t('dirEnEs')} · {date(w.lastLookedUpAt)}</span>
      </button>
      <span aria-hidden="true">{expanded ? '▴' : '▾'}</span>
    </div>

    {#if expanded}
      <div class="body">
        <!-- Written on every keystroke: the app can be closed at any moment. -->
        <label>
          {w.found ? t('translationLabel') : t('typeTranslation')}
          <textarea
            rows="3"
            value={typing?.field === 'translation' ? typing.text : w.translation}
            oninput={(e) => type('translation', e.currentTarget.value)}
            onblur={() => (typing = null)}
          ></textarea>
        </label>
        <label>
          {t('noteLabel')}
          <textarea
            rows="2"
            value={typing?.field === 'note' ? typing.text : w.note}
            oninput={(e) => type('note', e.currentTarget.value)}
            onblur={() => (typing = null)}
          ></textarea>
        </label>

        {#if w.found}
          <details ontoggle={(e) => e.currentTarget.open && loadMeanings(w)}>
            <summary>{t('chooseMeaning')}</summary>
            {#if meaningsError}
              <p class="error">{t('loadError')}</p>
            {:else if !meanings}
              <p>{t('loading')}</p>
            {:else}
              <ul>
                {#each meanings as m, i (i)}
                  <li>
                    <button type="button" class={['meaning', { on: isChosen(m) }]} aria-pressed={isChosen(m)} onclick={() => chooseMeaning(w.id, { chosenSense: m.chosenSense, translation: m.translation })}>
                      <small>{m.label}</small>
                      {m.text}
                      {#if m.note}<span class="note">{m.note}</span>{/if}
                    </button>
                  </li>
                {/each}
              </ul>
            {/if}
          </details>
        {/if}

        <p class="meta">{t('history', { count: String(w.lookupCount), first: date(w.firstLookedUpAt) })}</p>
        <button type="button" class="delete" onclick={() => remove(w)}>{t('delete')}</button>
      </div>
    {/if}
  </article>
{/if}

<style>
  .saved {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 0.4rem 0.75rem;
    margin-bottom: 0.6rem;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .star {
    border: none;
    background: none;
    font-size: 1.7rem;
    min-width: 2.8rem;
    min-height: 2.8rem;
    padding: 0;
    color: var(--muted);
  }
  .star.on {
    color: var(--accent);
  }
  .summary {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    text-align: left;
    border: none;
    background: none;
    padding: 0.3rem 0;
  }
  .title {
    font-size: 1.15rem;
  }
  .translation {
    overflow: hidden;
    white-space: pre-line;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
  .note {
    display: block;
    color: var(--muted);
    font-size: 0.9rem;
    font-weight: 400;
  }
  .count,
  .meta {
    color: var(--muted);
    font-size: 0.85rem;
  }
  .body {
    border-top: 1px solid var(--border);
    padding-top: 0.5rem;
  }
  label {
    display: block;
    font-weight: 600;
    margin-bottom: 0.6rem;
  }
  textarea {
    display: block;
    width: 100%;
    margin-top: 0.2rem;
    font: inherit;
    font-weight: 400;
    padding: 0.5rem 0.6rem;
    border: 2px solid var(--border);
    border-radius: 10px;
    background: var(--bg);
    color: var(--text-h);
    resize: vertical;
  }
  summary {
    cursor: pointer;
    padding: 0.4rem 0;
    font-weight: 600;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .meaning {
    width: 100%;
    text-align: left;
    margin-bottom: 0.35rem;
  }
  .meaning.on {
    border-color: var(--accent);
    font-weight: 600;
  }
  .meaning small {
    display: block;
    color: var(--muted);
    font-weight: 400;
  }
  .delete {
    color: var(--danger);
    margin-bottom: 0.3rem;
  }
  .error {
    color: var(--danger);
  }
</style>
