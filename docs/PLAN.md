# Buscabulario: plan

Working title in the original brief: "Lookup Deck". Renamed **Buscabulario** (*buscar* + *vocabulario*) on 2027-01-01.
Repository: `northernpowerhouse/buscabulario` (public). Live at https://northernpowerhouse.github.io/buscabulario/.
Project folder: `/home/joe/projects/dev/buscabulario`.

This document records **how** the app is being built: the agreed methods, decisions and current status. **What** it's for and what it must do is in [BRIEF.md](BRIEF.md). If the two conflict, the brief sets the goals and this plan records how they're met.

## 1. Source terms review (2027-01-01)

### Merriam-Webster: deferred
- Licence for **non-commercial** use only. "Commercial" isn't defined beyond the FAQ ("supported by advertising, or makes money selling a product"). Use alongside paid lessons isn't addressed.
- **1,000 queries a day per key**, shared by every user, because everyone goes through one key.
- **No rules on caching, storage or offline use.** §5(a) forbids "automated or recorded queries" without written permission, so offline flashcards holding Merriam-Webster content are a grey area.
- **§5(i) forbids "comparison with or benchmarking against"** other products, which rules out the planned 30-word comparison.
- Must show the unmodified Merriam-Webster logo, and must not suggest endorsement. The licence can't be transferred, so anyone who runs their own copy of the app needs their own key.
- Its coverage is described as strong on Latin-American Spanish, which works against preferring Spain.
- **Decision:** the MVP uses Wiktionary only. Merriam-Webster could come back later as a live-only module behind a server that holds the key, if written permission is obtained.

### Wiktionary via kaikki.org: used
- Wiktionary text is CC BY-SA 4.0 (and GFDL). kaikki.org asks for a link back and, for academic work, a citation of Ylonen's Wiktextract paper (LREC 2022).
- Attribution: "From Wiktionary (CC BY-SA 4.0)" with a link to the entry. Processed data files published by the app stay under CC BY-SA 4.0. The app code licence isn't affected.
- No rate limits: the data is downloaded and served as static files.
- To do: confirm the licence wording on Wiktionary's own pages before the first public release.

### Tatoeba: used
- Sentences are CC BY 2.0 FR, and some are also CC0. Commercial use is generally allowed. **Each sentence must show its author's username.**
- Audio licences vary by contributor and some forbid reuse, so **audio isn't used in version 1**.
- Automated use that overloads the site is forbidden, so the build uses the weekly downloads and never calls the API per lookup.
- No base-word tagging: the build script matches sentences to base words using Wiktionary's form data.

### WordReference
- The site refused every automated request (HTTP 418), including its terms page. Nothing is fetched from it, now or ever.
- Link formats used for the button: `https://www.wordreference.com/esen/<word>` (Spanish→English) and `https://www.wordreference.com/enes/<word>` (English→Spanish). Confirmed by the owner on 2027-01-01. On a phone with the WordReference app installed, the links open in the app.

## 2. Data findings (tested on this machine, 2027-01-01)

| Check | Result |
|---|---|
| Source file | `kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl` (1.1 GB, English definitions, dump of 2026-10-30). Not `downloads/es/es-extract`, which is Spanish Wiktionary with Spanish definitions |
| Entries | 124,625 Spanish entries with definitions, plus 689,512 entries that are only forms of another word |
| "fuimos" | "first-person plural preterite indicative of **ir**" and "... of **ser**" |
| "casas" | plural of casa (noun), and a form of casar (verb) |
| "arbol" | no such entry; found as "árbol" by removing accents |
| Regional labels | Spain 1,498 senses, Latin-America 1,281, Mexico 2,118, Rioplatense 744, etc. "ordenador" = Spain, "computadora" = Latin America |
| Gender | masculine/feminine labels on senses, and in headers such as "árbol m (plural árboles)" |
| English→Spanish | streamed from the English dictionary (3.4 GB) keeping only Spanish translations: 68,791 English words, grouped by meaning, with regional labels ("computer" → ordenador [Spain], computadora [Latin America]) |
| English verb forms | form links ("went" → go) are kept by `data/filter_english.py` |
| Size (as built 2027-01-02, whole dictionary) | **about 23 MB compressed**, 94 MB unpacked, in about 4,600 files. It was 16.6 MB before the caps were lifted and the halves cross-linked (§4) |

**Result: no server is needed.** The whole dictionary can be static files that the app downloads and keeps.

## 3. Architecture

```
Build time (GitHub Action, or locally)         Browser (PWA)
────────────────────────────────────────        ──────────────────────────────────────
data/fetch.sh  → data/raw/ (not committed)       Look up ─► sources/wiktionary.ts ─┐
data/build_wiktionary.py → public/data/wiktionary/  │        sources/tatoeba.ts    ├─► static JSON files
data/build_tatoeba.py    → public/data/tatoeba/     │        sources/wordreference.ts (link only)
                                                    ▼
                                             db (Dexie / IndexedDB): words, cards, reviews, settings
                                             Service worker: app shell + cached data files
```

- **No back end.** Static hosting only. No API keys exist anywhere.
- **Source modules** all implement one interface:
  `{ id, name, attribution, lookup(query, direction) → Result[] }`. WordReference is link-only for now (`url(word, direction)`). A future keyed source would call a small proxy, on shift or a Cloudflare Worker, and that proxy would enforce the daily limit.

## 4. Data pipeline

Scripts live in `data/`. Generated output goes to `public/data/`, and both it and `data/raw/` are git-ignored.

1. `data/fetch.sh`: downloads the Wiktionary Spanish JSONL, streams English Wiktionary through `filter_english.py`, and downloads the Tatoeba exports (`spa_sentences_detailed`, `eng_sentences_detailed`, `spa-eng_links`). Files already present are skipped, and any failure stops the script.
2. `data/build_wiktionary.py` (about a minute and a half):
   - **Folding rule** (shared with the app): lowercase, Unicode NFD, remove combining marks. So "árbol" and "arbol" fold to the same key. "año" and "ano" also share a key, so exact accent matches are ranked first.
   - Senses that only point to another word (`form_of` / `alt_of`) go into the **forms index** and are not shown as meanings. A form is kept only if its base word has an entry (so obsolete spellings of forms, such as "fuymos", are dropped). Each row is `[lemma, label, form?]`: `label` indexes `labels-<lang>.json`, a list of templates such as `"plural of ~"` (9k Spanish, 4k English), and `form` is left out when it equals the folded key. The templates can be translated for the Spanish interface later.
   - Senses with definitions become entries: `{w, p (part of speech), gen (m/f/mf), s: [{g: gloss, t: kept tags, x: [[es, en]]}]}` with every sense Wiktionary has, and its examples of up to 140 characters. An abbreviation or variant leads to the full word, or is shown itself when that has no entry. The kept tags are regions, register (colloquial, vulgar, formal...), transitivity, dated/archaic/rare, and gender only where senses differ (otherwise `gen` says it).
   - English: the same folding and files. Senses are `{g: meaning, tr: [[spanish, tags]]}`, with every translation. **Spain-labelled translations sort first**, then unlabelled, then other regions.
   - **Cross-linking** (`cross_link`, 2027-01-02): each half of Wiktionary only knows its own pages. "actually" listed two Spanish words, while *en realidad*, *realmente* and *de hecho* are defined as "actually" on theirs. Meanings found that way are added in both directions, marked `r` and placed after the word's own, commonest first (by use in Tatoeba). They aren't saved by default unless the word has no others, but can be chosen. Words that only existed on the other side become searchable ("get up early" → *madrugar*): 117,736 English entries (was 68,791) and 150,293 Spanish (was 118,338).
   - Still left out: English definitions without a Spanish translation anywhere.
   - **Files are split by folded prefix**: 2 letters, lengthened up to 4 for any file over 350 KB (characters outside a–z, and padding for short words, become `_`). `meta.json` lists the files per language; the app picks the longest listed prefix of the folded query. File: `{e: {fold: [entries]}, f: {fold: [rows]}}`.
3. `data/build_tatoeba.py` (about 20 s, after the Wiktionary build): pairs Spanish and English sentences (274,864 pairs with a known author on both sides), and uses the Wiktionary forms index to find each word's base form. It keeps up to 4 sentences of 12–90 characters per base word and direction, preferring sentences where the match isn't ambiguous ("fue" is both ir and ser) and lengths near 40. Stored as `[text, translation, author, translationAuthor, id, translationId]` in `public/data/tatoeba/<lang>/<shard>.json`, **using the Wiktionary file names** so the app has one resolver.
4. **Rebuilt monthly by a GitHub Action**, with the output cached by month, so large data never goes into git.

**Lookup in the app:** fold the query → load its file → exact entries first, then accent-insensitive matches, then "form of" matches (which load the base word's file) → add Tatoeba examples → show each result with its source and attribution link.

## 5. Tech stack (approved)

| Part | Choice | Version installed |
|---|---|---|
| UI | Svelte 5 + TypeScript, built with Vite | svelte 5.64, vite 8.4, TypeScript 6.0 |
| Saved words | Dexie on IndexedDB | dexie 4.4 |
| Spaced repetition | ts-fsrs (open-spaced-repetition) | ts-fsrs 6.0 |
| Install and offline | vite-plugin-pwa (Workbox) | 2.0 |
| Tests | Vitest + fake-indexeddb (+ @testing-library/svelte, jsdom) | vitest 5.1 |
| Data build | Python 3 (standard library only) | 3.13 |
| Node | 20.19 (the minimum Vite 8 supports) | |
| Interface text | small in-house English/Spanish message files; language picked from the browser, with a switch in settings | |

## 6. Licence (approved)

- **Code: MIT.** It's the simplest for other teachers and developers to reuse. GPL-3.0 was the alternative, if copies other people change had to stay open, and the owner didn't choose it.
- **Data:** Wiktionary-derived files are CC BY-SA 4.0. Tatoeba sentences are CC BY 2.0 FR, with the author shown on each sentence. The README and the app's About screen will both say this.

## 7. Hosting (approved)

- **GitHub Pages** at `https://northernpowerhouse.github.io/buscabulario/`. **Free.** HTTPS is included, which installing a PWA requires.
- Shift (through Caddy on rover) is available but not used, because there's no server to run. It becomes an option only if a future source needs a key kept private.
- Limits: Pages sites must be under 1 GB, with files under 100 MB. About 10–15 MB of data fits easily.

## 8. Data model on the device (stage 2)

Built for sync and export later: records have random UUIDs (meanings and cards have ids made from their contents), `createdAt`/`updatedAt` timestamps and a `schemaVersion`, and deletes are soft (`deletedAt`).

- **words**: `id, key (direction + folded word, keeping ñ so that "año" and "ano" stay apart; unique), word (as typed), direction ('es-en' | 'en-es'), firstLookedUpAt, lastLookedUpAt, lookupCount, starred, meaningIds, note, source, found (bool)`
- **meanings** (stage 3): one record per meaning to learn: `id, word (the base word: ir, not fuimos), pos, direction, source, gloss (the dictionary's wording), translation, description`. The last two can be edited. The `id` is built from direction, source, word, type and gloss, so "fuimos" and "ir" share one meaning and its cards, and two devices agree on it. Typed meanings have ids starting `own:`.
- **cards** (stage 3): the FSRS state of one card, `<meaning id>:forward` (word → translation) or `:reverse`. A record exists only once the card has been reviewed; until then the card is new.
- **reviews** (stage 3): review log `{cardId, rating, reviewedAt, elapsedDays, scheduledDays, source: 'flashcard' | 'quiz'}`.
- **settings**: interface language, default direction, automatically add lookups to Study (default **off**). Study reminders come later. Language and direction are also copied to `localStorage` so the first screen is right before the database opens.
- **Duplicate rule:** a lookup upserts on `key`. An existing entry gets `lookupCount += 1` and an updated `lastLookedUpAt`, never a new row.
- **Everything a card shows is kept with the saved word** and its meanings, so flashcards never need the dictionary files and work offline.
- **Backup:** a versioned JSON export/import of all tables. Restore merges by `id`, with the newest `updatedAt` winning.
- **Protecting saved words:** the app asks for `navigator.storage.persist()`. Safari can delete the stored data of a site that isn't installed after 7 days without use, so the app asks iPhone users to "Add to Home Screen", and reminds everyone to back up.

## 9. Stages

Each stage ends with plain-language test steps for the owner, a deploy to GitHub Pages, and a test APK: built, checked on a headless emulator and uploaded as a GitHub pre-release.

### Stage 1: Lookup *(complete 2027-01-01)*
- Data pipeline: fetch, Wiktionary build, Tatoeba build, monthly Action.
- The three-tab layout (Words and Study are placeholders), search box, direction switch.
- Accent-insensitive search, base-form search, results with word type, gender, regional labels (Spain shown clearly), examples, attribution.
- "Open in WordReference" button, and a not-found screen.
- English/Spanish interface text from the start.
- **Owner tests:** fuimos, arbol, coche, ordenador, casas, an English word ("computer", "went"), a nonsense word, and the WordReference button in both directions.

### Stage 2: Saving *(complete 2027-01-02)*
- Automatic History on submit, with the duplicate rule, lookup count and dates.
- Star to Study, the automatically-add-to-Study setting, choosing a meaning, editing the translation, notes, deleting.
- Typed translation for words that weren't found.
- Backup/restore file, and the warning about clearing browser data.
- **Automated tests:** saving, duplicates (the same word twice → count 2), accent-folded duplicates, restore merge.
- **Owner tests:** look up twice → count 2; star; edit; close and reopen the app → words still there.

### Stage 3: Flashcards *(deployed 2027-01-02, owner's tests not confirmed yet)*
- **One card per meaning and direction** (owner, 2027-01-02). Each card shows the short description of the use, so that cards for the same word can be told apart. The user can edit it, because Wiktionary's wording won't always make the distinction needed ("ir": away from the speaker and listener).
- **Verbs in the infinitive** (owner, 2027-01-02): "fuimos" gives cards for *ir* and *ser*, not for "fuimos". History still records what was typed.
- This replaces stage 2's single chosen meaning and one translation per word: a word needs a list of meanings to learn, each with its translation and description, and choosing allows more than one. Words already saved must be carried over, and so must old backup files.
- ts-fsrs cards in both directions, Again/Hard/Good/Easy, cards due today.
- Offline app shell, with an optional "Download whole dictionary for offline" button.
- **Automated tests:** scheduling (due dates move correctly for each rating, reverse cards are independent, "Again" comes back soon).
- **Owner tests:** star "fuimos" and review its cards (*ir*, *ser*); choose, edit and add meanings; review with flight mode on; words saved in stage 2 are still there.

### Stage 4: Quizzes
- Multiple choice (wrong options taken from the user's own words, then the dictionary) and typed answers.
- Accent check: the folded forms match but the exact ones don't → "Almost: watch the accent (árbol)".
- Missed words are recorded as "Again" on their card, so they come back into review.
- **Automated tests:** accent-only mismatch detection and the effect of a miss on scheduling.

### Stage 5: Conjugation practice
- An exercise of its own, apart from flashcards and quizzes: give the form for a verb, tense and person.
- Especially irregular verbs. The app needs a way to tell which forms are irregular (for example by comparing with the regular pattern).
- Forms come from the Wiktionary data already downloaded. Check that it covers every tense wanted before designing the screen.
- Persons and tenses offered should follow the Spain / Latin America setting (*vosotros*).
- **Automated tests:** irregular detection and answer checking.

### Stage 6: Finishing
- Complete English and Spanish interface text, accessibility checks (contrast, text size, screen-reader labels, one-handed reach), About/licences screen, README with setup instructions.
- Testing on real devices: Android Chrome, iPhone Safari (installed to the Home Screen), a desktop browser.
- Go through the "Done when" list ([BRIEF.md §12](BRIEF.md#12-done-when)).

## 10. Status (2027-01-02, stage 3 deployed)

Done:
- Source terms reviewed; stack, licence and hosting approved; name chosen; `gh` is logged in as `northernpowerhouse`.
- Data pipeline: `data/fetch.sh`, `filter_english.py`, `build_wiktionary.py`, `build_tatoeba.py` (`npm run build:data`, about 70 s). Sizes in §2.
- App: folding and file resolver (`src/lib/fold.ts`), source modules (`src/lib/sources/`: Wiktionary, Tatoeba, WordReference link), `lookup.ts` combining them, Look up screen, placeholder Words/Study tabs, English/Spanish interface text with an EN/ES switch (saved in `localStorage` until stage 2 adds settings), Spanish names for common tags and parts of speech.
- Ranking: exact spelling, then forms of the query ("casas" → casa, casar), then case differences, then accent-only matches; proper nouns rank last. Form links go only to the exact base word and prefer the same part of speech ("fuimos" → verb ser, not noun ser; "went" → go, not "Wend").
- Tests: `npm test` (Vitest, 11 tests: folding, file resolver, lookup on a fixture dictionary, WordReference links). `npm run check` is clean.
- `scripts/smoke.mjs` runs the owner's stage 1 words in a real browser against `vite preview` and saves screenshots to `scripts/out/` (Playwright 1.65.1 as a dev dependency). All pass with no page errors. `scripts/peek.py` prints what the built files hold for a word.
- GitHub Actions workflow `.github/workflows/deploy.yml`: on push to `main`, monthly and on demand, it builds the data (cached per month and per build-script hash), type checks, tests, builds and deploys to Pages. README and MIT `LICENSE` written. Local git repository initialised.
- `npm audit`: 4 moderate warnings, all in build-time tooling (glob/minimatch under vite-plugin-pwa → workbox-build). `npm audit --omit=dev` finds 0. The offered fix downgrades vite-plugin-pwa to 1.1.0, so it's left alone until upstream updates.

- Published 2027-01-01: repository created, Pages enabled (source: GitHub Actions). The first Actions run, including the data download and build, took 5 min 19 s and succeeded.
- Test APK (not part of v1; built outside the repo in `projects/dev/buscabulario-apk/`): Capacitor 9.2.1 wrapping the same build with the dictionary bundled, debug-signed, Android 8+, no native code. Uploaded as the pre-release `stage1-test-1`. On an Android 16 emulator (WebView 133) all stage 1 words, the Spain label, lookup in airplane mode, keeping the interface language after a restart and the WordReference button leaving the app all pass, with no page errors.
- Found during that test: the WebView writes `localStorage` to disk lazily, so a setting changed just before the app is killed can be lost. Stage 2 keeps words in IndexedDB, which commits each transaction, and its tests should kill the app right after a save.

- Owner confirmed the WordReference button in both directions on a phone (2027-01-01). It opens the WordReference app when installed. **Stage 1 complete.**

Stage 2, built:
- Storage in `src/lib/saved/` (`db.ts`, `words.ts`, `backup.ts`, `settings.svelte.ts`); screens `SavedWord.svelte` (used on Look up and Words) and `Words.svelte`.
- The saved word is what was typed, or the dictionary's spelling when that differs only by accents or capitals. "fuimos" is saved as "fuimos", with its chosen meaning pointing at "ir". A search whose dictionary files fail to load is still saved.
- A new word gets the first meaning as its translation (English→Spanish: the first Spanish word). Looking it up again never replaces edits. A deleted word that is looked up again starts afresh.
- Restore matches by `id` and by key (the same word saved on two devices), newest change wins.
- Tests: 26 in `npm test`; `scripts/smoke.mjs` also covers count, star, edit, reopening, delete, backup/restore and settings, all passing.

Test APK for stage 2 (2027-01-01): all 21 emulator checks pass. Backup uses Android's share sheet (`src/lib/saved/saveFile.ts`; the WebView ignores download links). Signed with a fixed key, `debug.keystore` in `projects/dev/buscabulario-apk/`, so later builds install over it. The stage 1 APK used a different key and has to be uninstalled first.

Owner feedback (2027-01-01), done:
- Ambiguous words show a short description of each use beside its translations, like WordReference. The saved translation lists up to three, one per line, with the description (`src/lib/meanings.ts`).
- A setting chooses Spain (default) or Latin American Spanish first.
- English meanings are ordered by how many of their Spanish words are defined back as the English word, so "went" leads with "ir". Wiktionary still has far fewer meanings than WordReference.
- Tatoeba examples sit under the meaning they illustrate (keys like `go>ir`, built by `build_tatoeba.py`). Accents must match, future "going to" / "ir a" is ignored, and very common words only get examples for their main meaning, so many meanings have none. The mixed list is shown only for words with one meaning.
- Fixed (2027-01-02): only the first Wiktionary entry of each word type was shown, so "bank" lost its river meaning. Each entry is now its own card.

- Owner tests passed on test APK `stage2-test-3` (2027-01-02). **Stage 2 complete.**

Stage 3, built:
- **Meanings:** a looked-up word gets up to three, as before, now each with its own translation and description. The word's panel lists them for editing, and the dictionary list lets several be chosen. Meanings can also be typed.
- **Words saved by stage 2** (`src/lib/saved/upgrade.ts`): the old text is split into meanings when the database or an old backup file is opened, which works offline. The first time the dictionary can be read, each is matched to its entry, which gives the infinitive ("went" → go). Lines the user had reworded are kept as typed.
- **Cards** (`src/lib/saved/study.ts`): every meaning of a starred word, in both directions. If two cards would ask the same thing (*banco*: bank, bench) and the description doesn't tell them apart, the card says which answer isn't meant.
- **Scheduling:** ts-fsrs with the FSRS-7 model (pinned), 90% retention, steps of 1 and 10 minutes, 10 minutes after a miss. `allowModelOverride` is off, because with it a missed card came back hours later instead of soon.
- **Order:** cards being learned, then reviews, then new ones. The two sides of a card aren't shown one after the other if there is anything else. "Due today" means before midnight, including all new cards; there is no daily limit on new ones.
- **Offline:** the service worker (vite-plugin-pwa) stores the app itself. Dictionary files are stored by `src/lib/sources/offline.ts`: each one used, or all of them with the button on the Words tab. Each data build has its own cache, because files of two builds don't fit together. A downloaded dictionary is used until the user updates it, and the app says when there is a newer one.
- A new version of the app takes over once it has been closed, never in the middle of a review.
- Live site checked 2027-01-02. The whole-dictionary download takes about a minute and a half. The first attempt stopped on a single failed request, so each file is now tried up to four times.
- Tests: 63 in `npm test`; `scripts/smoke.mjs` also covers reviewing offline, the whole-dictionary download and a word saved by stage 2. On the emulator, all APK checks pass, including updating over the stage 2 APK with saved words.

Next:
1. Owner confirms the stage 3 tests (test APK `stage3-test-1`, or the live site).
2. Stage 4: quizzes.

## 11. Open items
- WordReference API: waiting for their reply. If they grant access, update the brief and add a source module, plus a proxy if a key is needed.
- Merriam-Webster: deferred. It would need written permission for storage, offline use and use alongside paid lessons.
- The test APK's minimum is Android 8, but the app's JavaScript needs a recent WebView. Fine on phones that get Play Store updates; if an APK is ever offered, raise the minimum or set a Vite build target.
- Confirm the exact Wiktionary licence wording before the first public release.
- Custom domain: not requested. Using the default `github.io` address.
- Form labels ("plural of ~") are English only. Translating the most common templates for the Spanish interface belongs in stage 6.
- Tatoeba examples are matched by word, not meaning, so a few may sit under the wrong one and many meanings have none. Sorting them with a language model at build time is a possible later step.
- Done 2027-01-02: long entries show 8 meanings and a button for the rest.
