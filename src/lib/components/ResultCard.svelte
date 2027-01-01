<script lang="ts">
  import type { Direction, Result } from '../sources/types'
  import { sourceLang } from '../sources/types'
  import { TATOEBA_ATTRIBUTION, sentenceUrl } from '../sources/tatoeba'
  import { posLabel, t, tagLabel } from '../i18n.svelte'
  import { SPAIN_TAGS, isRegion } from '../tags'

  let { result, direction }: { result: Result; direction: Direction } = $props()

  const genderKey = { m: 'gender_m', f: 'gender_f', mf: 'gender_mf' } as const
  const lang = $derived(sourceLang(direction))
  const other = $derived(lang === 'es' ? 'en' : 'es')
</script>

{#snippet tagList(tags: string[])}
  {#each tags as tag (tag)}
    <span class={["tag", { region: isRegion(tag), spain: SPAIN_TAGS.has(tag) }]}>{tagLabel(tag)}</span>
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
    {#each result.senses as sense, i (i)}
      <li>
        {#if sense.translations.length}
          <div class="meaning">{sense.gloss}</div>
          <ul class="translations" lang={other}>
            {#each sense.translations as tr (tr.word)}
              <li><strong>{tr.word}</strong> {@render tagList(tr.tags)}</li>
            {/each}
          </ul>
        {:else}
          <div><span lang="en">{sense.gloss}</span> {@render tagList(sense.tags)}</div>
        {/if}
        {#each sense.examples as [es, en], j (j)}
          <p class="example"><span lang="es">{es}</span><br /><span class="tr" lang="en">{en}</span></p>
        {/each}
      </li>
    {/each}
  </ol>

  {#if result.examples.length}
    <section class="tatoeba">
      <h3>{t('examples')}</h3>
      {#each result.examples as ex (ex.id)}
        <p class="example">
          <span {lang}>{ex.text}</span><br />
          <span class="tr" lang={other}>{ex.translation}</span><br />
          <a class="credit" href={sentenceUrl(ex.id)} target="_blank" rel="noopener">
            {t('sentenceBy', { a: ex.author, b: ex.translationAuthor })} · Tatoeba
          </a>
        </p>
      {/each}
      <p class="licence">
        Tatoeba, <a href={TATOEBA_ATTRIBUTION.licenceUrl} target="_blank" rel="noopener">{TATOEBA_ATTRIBUTION.licence}</a>
      </p>
    </section>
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
    margin: 0.6rem 0 0;
    padding-left: 1.4rem;
  }
  .senses > li {
    margin-bottom: 0.5rem;
  }
  .meaning {
    color: var(--muted);
  }
  .translations {
    list-style: none;
    padding: 0;
    margin: 0.15rem 0 0;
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
  .tag.spain {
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
