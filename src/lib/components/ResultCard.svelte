<script lang="ts">
  import type { Direction, Example, Result } from '../sources/types'
  import { sourceLang } from '../sources/types'
  import { TATOEBA_ATTRIBUTION, sentenceUrl } from '../sources/tatoeba'
  import { posLabel, t, tagLabel } from '../i18n.svelte'
  import { PREFERRED_TAG, describe } from '../meanings'
  import { settings } from '../saved/settings.svelte'
  import { isRegion } from '../tags'

  let { result, direction }: { result: Result; direction: Direction } = $props()

  const FIRST_SHOWN = 8
  let all = $state(false)
  // Hiding just one or two would save nothing.
  const shown = $derived(all || result.senses.length <= FIRST_SHOWN + 2 ? result.senses : result.senses.slice(0, FIRST_SHOWN))

  const genderKey = { m: 'gender_m', f: 'gender_f', mf: 'gender_mf' } as const
  const lang = $derived(sourceLang(direction))
  const other = $derived(lang === 'es' ? 'en' : 'es')
  // A mixed list says nothing about which meaning is which, so it's only for single-meaning words.
  const placed = $derived(new Set(result.senses.flatMap((s) => s.sentences ?? []).map((s) => s.id)))
  const general = $derived(
    result.senses.filter((s) => !s.linked).length <= 1 && !result.senses[0].sentences?.length
      ? result.examples.filter((ex) => !placed.has(ex.id))
      : [],
  )
  const usesTatoeba = $derived(general.length > 0 || result.senses.some((s) => s.sentences?.length))
</script>

{#snippet sentence(ex: Example)}
  <p class="example">
    <span {lang}>{ex.text}</span><br />
    <span class="tr" lang={other}>{ex.translation}</span><br />
    <a class="credit" href={sentenceUrl(ex.id)} target="_blank" rel="noopener">
      {t('sentenceBy', { a: ex.author, b: ex.translationAuthor })} · Tatoeba
    </a>
  </p>
{/snippet}

{#snippet tagList(tags: string[])}
  {#each tags as tag (tag)}
    <span class={["tag", { region: isRegion(tag), preferred: PREFERRED_TAG[settings.region](tag) }]}>{tagLabel(tag)}</span>
  {/each}
{/snippet}

<article class="card">
  <header>
    <h2 {lang}>{result.word}</h2>
    <span class="pos">{posLabel(result.pos)}</span>
    {#if result.gender}<span class="gender">{t(genderKey[result.gender])}</span>{/if}
  </header>

  {#each result.via as v (v.form + v.label)}
    <p class="via">{t('formOf', { form: v.form, label: v.label })}</p>
  {/each}

  <ol class="senses">
    {#each shown as sense, i (i)}
      {const d = $derived(describe(sense, direction, settings.region))}
      <li>
        <div class="use" lang="en">{d.note}</div>
        <div class="words" lang={other}>
          {#if sense.translations.length}
            {#each sense.translations as tr (tr.word)}
              <div><strong>{tr.word}</strong> {@render tagList(tr.tags)}</div>
            {/each}
          {:else}
            <strong>{d.translation}</strong> {@render tagList(sense.tags)}
          {/if}
        </div>
        <div class="examples">
          {#each sense.examples as [es, en], j (j)}
            <p class="example"><span lang="es">{es}</span><br /><span class="tr" lang="en">{en}</span></p>
          {/each}
          {#each sense.sentences ?? [] as ex (ex.id)}
            {@render sentence(ex)}
          {/each}
        </div>
      </li>
    {/each}
  </ol>
  {#if shown.length < result.senses.length}
    <button type="button" class="more" onclick={() => (all = true)}>
      {t('moreMeanings', { n: String(result.senses.length - shown.length) })}
    </button>
  {/if}

  {#if general.length}
    <section class="tatoeba">
      <h3>{t('examples')}</h3>
      {#each general as ex (ex.id)}
        {@render sentence(ex)}
      {/each}
    </section>
  {/if}
  {#if usesTatoeba}
    <p class="licence">
      Tatoeba, <a href={TATOEBA_ATTRIBUTION.licenceUrl} target="_blank" rel="noopener">{TATOEBA_ATTRIBUTION.licence}</a>
    </p>
  {/if}

  <footer class="licence">
    {t('from')}
    <a href={result.attribution.url} target="_blank" rel="noopener">{result.attribution.name}</a>
    (<a href={result.attribution.licenceUrl} target="_blank" rel="noopener">{result.attribution.licence}</a>)
  </footer>
</article>

<style>
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 0.9rem 1rem;
    margin-bottom: 0.9rem;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.5rem;
  }
  h2 {
    margin: 0;
    font-size: 1.5rem;
    color: var(--text-h);
  }
  .pos,
  .gender {
    color: var(--muted);
    font-style: italic;
  }
  .via {
    margin: 0.3rem 0 0;
    color: var(--muted);
  }
  .senses {
    list-style: none;
    margin: 0.6rem 0 0;
    padding: 0;
  }
  .senses > li {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    column-gap: 0.75rem;
    border-top: 1px solid var(--border);
    padding: 0.45rem 0;
  }
  .more {
    width: 100%;
  }
  .use {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .examples {
    grid-column: 1 / -1;
  }
  .tag {
    display: inline-block;
    font-size: 0.8rem;
    padding: 0 0.4rem;
    margin: 0 0.15rem;
    border-radius: 6px;
    background: var(--chip);
    color: var(--text);
  }
  .tag.region {
    background: var(--chip-region);
  }
  .tag.preferred {
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }
  .example {
    margin: 0.3rem 0;
    padding-left: 0.6rem;
    border-left: 3px solid var(--border);
  }
  .tr {
    color: var(--muted);
  }
  .tatoeba h3 {
    font-size: 1rem;
    margin: 0.8rem 0 0.3rem;
  }
  .credit,
  .licence {
    font-size: 0.8rem;
    color: var(--muted);
  }
  footer {
    margin-top: 0.6rem;
  }
</style>
