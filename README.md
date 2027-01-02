# Buscabulario

A free, open-source Spanish–English dictionary that keeps every word you look up and turns them into flashcards and quizzes. It runs entirely in the browser, with no accounts, no tracking and no server.

**Status:** stage 3 (flashcards) of 6. See [docs/BRIEF.md](docs/BRIEF.md) for what the app is for and [docs/PLAN.md](docs/PLAN.md) for how it's built.

## Features so far

- Spanish→English and English→Spanish lookup
- Finds words typed without accents ("arbol" → árbol) and conjugated or plural forms ("fuimos" → ir, ser)
- Each meaning with a short description of its use; Spain or Latin American Spanish first, as you choose
- Word type, gender, regional labels and examples
- Example sentences from Tatoeba, credited to their authors
- An "Open in WordReference" link for every search
- Every search is saved, once per word, with a count; star words, pick the meanings to learn, edit them and add notes
- Flashcards for starred words, one per meaning and direction, with verbs in the infinitive, scheduled by [FSRS](https://github.com/open-spaced-repetition/ts-fsrs)
- Installable; flashcards work offline, and the whole dictionary can be downloaded to look words up offline too
- Words stay on your device, with backup and restore to a file
- English and Spanish interface

## Running it locally

Requirements: Node 20.19 or later, Python 3.10 or later, and about 6 GB of free disk space for the raw data.

```sh
npm install
bash data/fetch.sh     # downloads Wiktionary and Tatoeba data into data/raw (about 1.3 GB kept)
npm run build:data     # builds public/data (about 1 minute)
npm run dev            # http://localhost:5173/buscabulario/
```

Other commands: `npm test`, `npm run check` (type check) and `npm run build`.

## Deployment

`.github/workflows/deploy.yml` builds the data, runs the tests and publishes to GitHub Pages on every push to `main`, and once a month to pick up new dictionary dumps.

## Licences

- **Code:** [MIT](LICENSE).
- **Dictionary data:** from [Wiktionary](https://en.wiktionary.org/), extracted by [kaikki.org](https://kaikki.org/) (Wiktextract, Ylonen 2022), under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The processed data files are under the same licence.
- **Example sentences:** from [Tatoeba](https://tatoeba.org/), under [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/). Each sentence shows its author.
- WordReference is only linked to. Nothing is fetched from it.
