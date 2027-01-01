"""Build Tatoeba example sentences, grouped by the base word they contain.

Needs public/data/wiktionary/ (run build_wiktionary.py first) to find each word's base form.
Reads  data/raw/tatoeba-{spa,eng}.tsv.bz2 and data/raw/tatoeba-spa-eng-links.tsv.bz2.
Writes public/data/tatoeba/{es,en}/<shard>.json, using the Wiktionary shard names, and meta.json.

Shard file: {fold: [[text, translation, author, translationAuthor, id, translationId], ...]}
"""
import bz2
import datetime
import json
import os
import re
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_wiktionary import OUT as WIKT, fold, shard_key  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "..", "public", "data", "tatoeba")

PER_WORD = 4
MIN_LEN, MAX_LEN, IDEAL_LEN = 12, 90, 40
WORD = re.compile(r"[^\W\d_]+")


def read_sentences(path):
    """id -> (text, author); sentences without a known author are skipped."""
    out = {}
    with bz2.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            sid, _lang, text, author, *_ = line.rstrip("\n").split("\t")
            if author and author != "\\N":
                out[int(sid)] = (text, author)
    return out


def read_links(path):
    with bz2.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            a, b = line.split("\t")
            yield int(a), int(b)


def wiktionary_index(lang):
    """fold -> set of base-word folds that have an entry."""
    meta = json.load(open(os.path.join(WIKT, "meta.json"), encoding="utf-8"))
    base = defaultdict(set)
    for name in meta[lang]["shards"]:
        with open(os.path.join(WIKT, lang, name + ".json"), encoding="utf-8") as f:
            data = json.load(f)
        for key in data["e"]:
            base[key].add(key)
        for key, rows in data["f"].items():
            for row in rows:
                base[key].add(fold(row[0]))
    return base, meta[lang]["shards"]


def shard_for(key, shards, max_len):
    for n in range(max_len, 0, -1):
        name = shard_key(key, n)
        if name in shards:
            return name
    return None


def build(lang, pairs, max_len):
    base, shard_list = wiktionary_index(lang)
    shards = set(shard_list)
    candidates = defaultdict(list)
    for pair in pairs:
        text = pair[0]
        if not MIN_LEN <= len(text) <= MAX_LEN:
            continue
        # A sentence is a weaker example for a base word when its only match is an
        # ambiguous form ("fue" is both ir and ser).
        ambiguous = {}
        for w in {fold(w) for w in WORD.findall(text)}:
            bases = base.get(w, ())
            for key in bases:
                ambiguous[key] = ambiguous.get(key, True) and len(bases) > 1
        for key, amb in ambiguous.items():
            candidates[key].append((amb, pair))

    files = defaultdict(dict)
    for key, found in candidates.items():
        found.sort(key=lambda c: (c[0], abs(len(c[1][0]) - IDEAL_LEN), c[1][4]))
        chosen, seen = [], set()
        for _, p in found:
            if p[0] not in seen:
                seen.add(p[0])
                chosen.append(list(p))
                if len(chosen) == PER_WORD:
                    break
        name = shard_for(key, shards, max_len)
        if name:
            files[name][key] = chosen

    out_dir = os.path.join(OUT, lang)
    os.makedirs(out_dir, exist_ok=True)
    for old in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, old))
    for name, data in files.items():
        with open(os.path.join(out_dir, name + ".json"), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    return {"shards": sorted(files), "words": len(candidates)}


def main():
    spa = read_sentences(os.path.join(RAW, "tatoeba-spa.tsv.bz2"))
    eng = read_sentences(os.path.join(RAW, "tatoeba-eng.tsv.bz2"))
    es_pairs, en_pairs = [], []
    seen = set()
    for s, e in read_links(os.path.join(RAW, "tatoeba-spa-eng-links.tsv.bz2")):
        if s in spa and e in eng and (s, e) not in seen:
            seen.add((s, e))
            es_pairs.append((spa[s][0], eng[e][0], spa[s][1], eng[e][1], s, e))
            en_pairs.append((eng[e][0], spa[s][0], eng[e][1], spa[s][1], e, s))
    print("pairs:", len(es_pairs), file=sys.stderr)

    max_len = json.load(open(os.path.join(WIKT, "meta.json"), encoding="utf-8"))["shardPrefix"][1]
    meta = {"built": datetime.date.today().isoformat(), "source": "Tatoeba",
            "licence": "CC BY 2.0 FR", "pairs": len(es_pairs)}
    for lang, pairs in (("es", es_pairs), ("en", en_pairs)):
        meta[lang] = build(lang, pairs, max_len)
        print(lang + ":", meta[lang]["words"], "words,", len(meta[lang]["shards"]), "files", file=sys.stderr)
    with open(os.path.join(OUT, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
