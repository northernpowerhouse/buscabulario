#!/usr/bin/env bash
# Downloads the source data into data/raw. English Wiktionary is streamed
# and filtered on the fly because the full file is 3.4 GB.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
raw="$here/raw"
mkdir -p "$raw"
kaikki=https://kaikki.org/dictionary
tatoeba=https://downloads.tatoeba.org/exports/per_language

fetch() {
  [ -s "$raw/$2" ] && return
  curl -sSfL --retry 4 -o "$raw/$2.part" "$1"
  mv "$raw/$2.part" "$raw/$2"
}

fetch "$kaikki/Spanish/kaikki.org-dictionary-Spanish.jsonl" wiktionary-spanish.jsonl
if [ ! -s "$raw/wiktionary-english-filtered.jsonl" ]; then
  curl -sSfL --retry 4 "$kaikki/English/kaikki.org-dictionary-English.jsonl" \
    | python3 -I "$here/filter_english.py" > "$raw/wiktionary-english-filtered.jsonl.part"
  mv "$raw/wiktionary-english-filtered.jsonl.part" "$raw/wiktionary-english-filtered.jsonl"
fi
fetch "$tatoeba/spa/spa_sentences_detailed.tsv.bz2" tatoeba-spa.tsv.bz2
fetch "$tatoeba/eng/eng_sentences_detailed.tsv.bz2" tatoeba-eng.tsv.bz2
fetch "$tatoeba/spa/spa-eng_links.tsv.bz2" tatoeba-spa-eng-links.tsv.bz2
ls -la "$raw"
