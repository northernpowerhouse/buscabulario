<script lang="ts">
  import { liveQuery } from 'dexie'
  import { lookup } from '../dictionary'
  import { posLabel, t, ui } from '../i18n.svelte'
  import { line, meaningOf, preferRegion, type Meaning } from '../meanings'
  import { db, type SavedMeaning, type SavedWord } from '../saved/db'
  import { settings } from '../saved/settings.svelte'
  import { addMeaning, deleteWord, editMeaning, meaningsOf, ownMeaning, removeMeaning, setNote, setStarred } from '../saved/words'

  let { id, open = false }: { id: string; open?: boolean } = $props()

  let word = $state.raw<SavedWord>()
  let chosen = $state.raw<SavedMeaning[]>([])
  let expanded = $state(false)
  let meanings = $state.raw<Meaning[]>()
  let meaningsError = $state(false)
  // The box being typed in shows its own text, so a slower database update can't move the cursor.
  let typing = $state<{ box: string; text: string } | null>(null)
  const w = $derived(word?.deletedAt === null ? word : undefined)
  const other = $derived(w?.direction === 'es-en' ? 'en' : 'es')
  // A word without any meaning shows an empty one, saved as soon as something is typed.
  const editable = $derived<Meaning[]>(chosen.length || !w ? chosen : [ownMeaning(w)])

  const shownText = (box: string, saved: string) => (typing?.box === box ? typing.text : saved)

  $effect(() => {
    expanded = open
    const sub = liveQuery(async () => {
      const word = await db.words.get(id)
      return { word, chosen: word ? await meaningsOf(word) : [] }
    }).subscribe((v) => ({ word, chosen } = v))
    return () => sub.unsubscribe()
  })

  const date = (ms: number) => new Date(ms).toLocaleDateString(ui.lang, { day: 'numeric', month: 'short', year: 'numeric' })
  const heading = (m: Meaning) => (m.pos ? `${m.word} · ${posLabel(m.pos)}` : m.word)
  const isChosen = (m: Meaning) => chosen.some((c) => c.id === m.id)

  async function loadMeanings(w: SavedWord) {
    meaningsError = false
    try {
      const region = settings.region
      const results = preferRegion(await lookup(w.word, w.direction), region)
      const all = results.flatMap((r) => r.senses.map((s) => meaningOf(r, s, w.direction, region)))
      meanings = [...new Map(all.map((m) => [m.id, m])).values()]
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
        <span class="translation">{chosen.filter((m) => m.translation).map((m) => line(m, w.word)).join('\n') || t('noTranslation')}</span>
        <span class="meta">{w.direction === 'es-en' ? t('dirEsEn') : t('dirEnEs')} · {date(w.lastLookedUpAt)}</span>
      </button>
      <span aria-hidden="true">{expanded ? '▴' : '▾'}</span>
    </div>

    {#if expanded}
      <div class="body">
        <h3>{t('meaningsToLearn')}</h3>
        <p class="meta">{t('meaningsHint')}</p>
        <!-- Written on every keystroke: the app can be closed at any moment. -->
        {#each editable as m (m.id)}
          <fieldset>
            <legend>{heading(m)}</legend>
            <label>
              {m.source ? t('translationLabel') : t('typeTranslation')}
              <input
                type="text"
                lang={other}
                autocapitalize="off"
                value={shownText(`${m.id} translation`, m.translation)}
                oninput={(e) => {
                  typing = { box: `${m.id} translation`, text: e.currentTarget.value }
                  void editMeaning(w.id, m, { translation: typing.text })
                }}
                onblur={() => (typing = null)}
              />
            </label>
            <label>
              {t('descriptionLabel')}
              <textarea
                rows="2"
                value={shownText(`${m.id} description`, m.description)}
                oninput={(e) => {
                  typing = { box: `${m.id} description`, text: e.currentTarget.value }
                  void editMeaning(w.id, m, { description: typing.text })
                }}
                onblur={() => (typing = null)}
              ></textarea>
            </label>
            {#if chosen.length > 1}
              <button type="button" class="remove" onclick={() => removeMeaning(w.id, m.id)}>{t('removeMeaning')}</button>
            {/if}
          </fieldset>
        {/each}
        {#if chosen.length}
          <button type="button" class="add" onclick={() => addMeaning(w.id, ownMeaning(w, chosen[0]))}>+ {t('addOwnMeaning')}</button>
        {/if}

        {#if w.found}
          <details ontoggle={(e) => e.currentTarget.open && loadMeanings(w)}>
            <summary>{t('chooseMeaning')}</summary>
            {#if meaningsError}
              <p class="error">{t('loadError')}</p>
            {:else if !meanings}
              <p>{t('loading')}</p>
            {:else}
              <ul>
                {#each meanings as m (m.id)}
                  <li>
                    <button
                      type="button"
                      class={['meaning', { on: isChosen(m) }]}
                      aria-pressed={isChosen(m)}
                      onclick={() => (isChosen(m) ? removeMeaning(w.id, m.id) : addMeaning(w.id, m))}
                    >
                      <span aria-hidden="true">{isChosen(m) ? '☑' : '☐'}</span>
                      <span>
                        <small>{heading(m)}</small>
                        {m.translation}
                        {#if m.description}<span class="note">{m.description}</span>{/if}
                      </span>
                    </button>
                  </li>
                {/each}
              </ul>
            {/if}
          </details>
        {/if}

        <label>
          {t('noteLabel')}
          <textarea
            rows="2"
            value={shownText('note', w.note)}
            oninput={(e) => {
              typing = { box: 'note', text: e.currentTarget.value }
              void setNote(w.id, typing.text)
            }}
            onblur={() => (typing = null)}
          ></textarea>
        </label>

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
  h3 {
    font-size: 1rem;
    margin: 0;
    color: var(--text-h);
  }
  h3 + .meta {
    margin: 0 0 0.5rem;
  }
  fieldset {
    border: 1px solid var(--border);
    border-radius: 10px;
    margin: 0 0 0.6rem;
    padding: 0.3rem 0.7rem 0.6rem;
  }
  legend {
    color: var(--muted);
    padding: 0 0.3rem;
  }
  fieldset label {
    margin-bottom: 0.4rem;
  }
  .remove,
  .add {
    font-size: 0.9rem;
  }
  input,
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
    display: flex;
    gap: 0.6rem;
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
