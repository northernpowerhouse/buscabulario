# Buscabulario: brief

Working title in the original brief: "Lookup Deck". Renamed **Buscabulario** (*buscar* + *vocabulario*) on 2027-01-01.
Repository: `northernpowerhouse/buscabulario` (public).
Project folder: `/home/joe/projects/dev/buscabulario`.

This document says **what** the app is for and what it must do. **How** it's being built (agreed methods, decisions and current status) is in [PLAN.md](PLAN.md).

## 1. Aim

A Spanish–English dictionary app that saves every word you look up and turns those words into flashcards and quizzes. The dictionary is the way in, and your own vocabulary is the result: each lookup is a sign of a word you need, so the app keeps it and helps you learn it.

It will be free and open source.

## 2. Goals

1. **Quick lookup that tolerates mistakes.** Find a word even when it's typed without accents or as a conjugated or plural form, and show clear translations with word type, gender, regional usage and examples.
2. **Keep everything automatically.** Every submitted search goes into History, with no effort from the user and no duplicates.
3. **Turn lookups into learning.** Starred words become flashcards scheduled by an established spaced-repetition algorithm, plus quizzes that use the same words.
4. **Private and on your own device.** No accounts and no tracking. Words stay in the user's browser, with backup and restore to a file.
5. **Work offline.** History, Study, flashcards and quizzes work without a connection. With the Wiktionary-only approach ([PLAN.md](PLAN.md)), lookups can work offline too.
6. **Honest about sources.** Every result shows where it came from, with the attribution its licence requires.
7. **Open and replaceable.** Each dictionary source is its own module, so one can be added or swapped (for example WordReference, if permission is granted) without a rewrite.
8. **Ready to grow.** Data structures allow syncing, teacher-shared lists, export and other languages to be added later.

## 3. Users

1. **The owner:** a native English speaker living in Spain, learning Spanish. Mostly looks up Spanish→English and wants usage from Spain preferred.
2. **The owner's English students:** Spanish speakers at about B1–C1. They pay for lessons, not for the app. Mostly English→Spanish.
3. **Later:** language learners in general.

Because of users 1 and 2, the app needs both directions as equals, and its interface in both English and Spanish.

## 4. Platform

- One responsive, installable web app (PWA) for Android Chrome, iPhone Safari and desktop browsers.
- Designed for phones first: clean, quick, usable one-handed, with accessible text sizes and contrast.
- Not in version 1: app stores, native apps, browser extensions.

## 5. Dictionary sources

| Source | Role | Status |
|---|---|---|
| Wiktionary, via kaikki.org | Main dictionary for both directions, plus base-form and accent matching | **Used in the MVP** |
| Tatoeba | Extra English/Spanish example sentence pairs, matched by base word and labelled "Tatoeba" | **Used in the MVP** |
| Merriam-Webster Spanish-English API | Originally the main source | **Deferred**: terms problems, see [PLAN.md §1](PLAN.md#1-source-terms-review-2027-01-01) |
| WordReference | "Open in WordReference" button only | API access requested by the owner. The brief will be updated if granted |

Requirements for every source:
- Show which source each result came from, with the required attribution.
- Label regional usage where the data has it, and prefer usage from Spain.
- Keep each source in a separate module behind one shared interface.

## 6. WordReference rules

- Its terms prohibit automated access without permission. **Never** scrape it, inspect its Android app for endpoints, or use third-party packages or services that scrape it.
- Don't wait for its reply: build with the other sources.
- Keep it possible to add WordReference as a source, on its conditions, if it agrees.
- Until then, every word gets an **"Open in WordReference"** button that opens its page in a new tab.

## 7. Version 1 features

### 7.1 Lookup
- One search box, with a clear Spanish→English / English→Spanish switch.
- Tolerates missing accents ("arbol" → "árbol"), and finds the base form of conjugated verbs and plurals ("fuimos" → "ser" and "ir").
- Shows translations, word type, gender, regional labels and examples where available.
- If nothing is found: still save the word, offer the WordReference button, and let the user type their own translation.

### 7.2 Saving
- Every **submitted** search goes into History automatically, not each keystroke.
- Records the word, direction, date(s) and number of lookups. **Never creates duplicates**: looking up the same word twice gives one entry with a count of 2.
- Star a word to add it to Study. There's an option, off by default, to add every lookup to Study automatically.
- Choose which meanings to learn, edit the translation, add a note, delete entries.
- Each meaning shows a short description of its use, with its own translations and examples.
- A setting chooses whether Spain (default) or Latin American Spanish is shown first.

### 7.3 Flashcards
- Both directions: word → translation and translation → word.
- **One flashcard per meaning**, to reflect how language is used. Each card says which use it means, for example: *go* (to move from one place to another, away from the speaker and listener) = *ir*.
- **Verbs appear in the infinitive.** Looking up a conjugated form ("fuimos") gives cards for its infinitive (*ir*, *ser*). Conjugations are practised separately (§7.5).
- An established spaced-repetition algorithm (FSRS) through a maintained library.
- After each card: **Again / Hard / Good / Easy**.
- Shows how many cards are due today.

### 7.4 Quizzes
- Multiple choice and typed answers, using the user's own Study words.
- An answer that's wrong only because of an accent is pointed out rather than simply failed.
- Missed words go back into review.

### 7.5 Conjugation practice
- An exercise of its own, apart from the flashcards, for conjugating verbs.
- Especially irregular verbs.

## 8. Data and privacy
- No accounts. Each user's words are stored on their own device.
- Backup and restore to a file, with a warning that clearing browser data can delete saved words.
- History, Study, flashcards and quizzes work offline. New lookups may need a connection, unless the dictionary has been downloaded.

## 9. Open source and security
- Public code repository with a clear README and setup instructions.
- A recommended licence with the reason for choosing it (decided in [PLAN.md §6](PLAN.md#6-licence-approved)).
- Never put API keys in browser code or the repository. The MVP needs no keys at all. If a future source needs a key, a small server component holds it.
- Stay within each source's allowance, and show a clear message if a limit is reached. The MVP has no request limits because its data is static.

## 10. Interface
- Three tabs: **Look up**, **Words**, **Study**.
- Interface in English and Spanish.
- Clean and one-handed, with accessible text sizes and contrast.

## 11. Not in version 1
Accounts and syncing between devices, teacher-shared lists, Excel/CSV/Anki export, other languages, payments, native apps, browser extensions. The data structures must allow these later.

## 12. Done when
- [ ] I can look up a word, see it in History, star it and review it as a flashcard.
- [ ] Looking up the same word twice creates one entry with a count of 2.
- [ ] "fuimos" leads to its base verbs "ser" and "ir", and "arbol" finds "árbol".
- [ ] My words are still there after closing and reopening the app.
- [ ] Saved flashcards work with the connection off.
- [ ] A word with several meanings gives a separate flashcard for each.
- [ ] I can practise verb conjugations, including irregular verbs.
- [ ] It works on Android Chrome, iPhone Safari and a desktop browser.
- [ ] No API key appears in the browser code or the repository.
- [ ] Automated tests cover saving, duplicates and review scheduling.

## 13. How we work
1. Ask about anything unclear before coding.
2. Check the source terms and report problems. *(Done: [PLAN.md §1](PLAN.md#1-source-terms-review-2027-01-01).)*
3. Compare sources on sample words. *(Dropped: only one dictionary source remains. The owner can still send words to check in stage 1.)*
4. Propose the stack and plan, then wait for approval. *(Approved 2027-01-01: [PLAN.md](PLAN.md).)*
5. Build in small working stages: lookup, saving, flashcards, quizzes, conjugation practice.
6. After each stage, explain in plain language how to test it.
7. Prefer free or low-cost hosting, and mention any cost first. *(The chosen hosting is free.)*
