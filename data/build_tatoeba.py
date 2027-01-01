"""Build Tatoeba example sentences, grouped by the base word they contain.

Needs public/data/wiktionary/ (run build_wiktionary.py first) to find each word's base form.
Reads  data/raw/tatoeba-{spa,eng}.tsv.bz2 and data/raw/tatoeba-spa-eng-links.tsv.bz2.
Writes public/data/tatoeba/{es,en}/<shard>.json, using the Wiktionary shard names, and meta.json.

Shard file: {fold: [[text, translation, author, translationAuthor, id, translationId], ...]}
A key "word>translation" holds sentences using the word in that sense: "go>ir".
"""
import bz2
import datetime
import json
import os
import re
import sys
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_wiktionary import OUT as WIKT, fold, shard_key, translated_back  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "..", "public", "data", "tatoeba")

PER_WORD = 4
PER_MEANING = 2
REFLEXIVE = {"me", "te", "se", "nos", "os"}
# What can follow "going to" when it means movement rather than the future.
DETERMINERS = {"the", "a", "an", "my", "your", "his", "her", "our", "their", "this", "that", "bed"}
# A word in more than this share of sentences turns up beside almost anything.
COMMON = 0.01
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


def targets_of(sense):
    """The single words a meaning can be translated by. Same rule as senseTargets() in src/lib/lookup.ts."""
    if "tr" in sense:
        words = [t[0] for t in sense["tr"]]
    else:
        words = re.split(r"[,;]", re.sub(r"\([^()]*\)", "", sense["g"]))
    words = (re.sub(r"^to ", "", w.strip()) for w in words)
    return {fold(w) for w in words if WORD.fullmatch(w)}


def wiktionary_index(lang):
    """fold -> base-word folds that have an entry, and fold -> the translations of its meanings."""
    meta = json.load(open(os.path.join(WIKT, "meta.json"), encoding="utf-8"))
    base, targets = defaultdict(set), defaultdict(set)
    exact, heads, spelled = defaultdict(set), set(), {}
    for name in meta[lang]["shards"]:
        with open(os.path.join(WIKT, lang, name + ".json"), encoding="utf-8") as f:
            data = json.load(f)
        for key, entries in data["e"].items():
            base[key].add(key)
            for entry in entries:
                exact[entry["w"].lower()].add(key)
                heads.add(entry["w"].lower())
                for sense in entry["s"]:
                    targets[key] |= targets_of(sense)
        for key, rows in data["f"].items():
            for row in rows:
                base[key].add(fold(row[0]))
                exact[(row[2] if len(row) > 2 else key).lower()].add(fold(row[0]))
        spelled.update(data["e"])
    return {"base": base, "targets": targets, "shards": meta[lang]["shards"],
            "exact": exact, "heads": heads, "entries": spelled}


def shard_for(key, shards, max_len):
    for n in range(max_len, 0, -1):
        name = shard_key(key, n)
        if name in shards:
            return name
    return None


def words_of(text):
    return [w.lower() for w in WORD.findall(text)]


def future(words, i, lang):
    """Whether words[i] only marks the future: "going to see", "va a ver"."""
    rest = words[i + 1:i + 3]
    if len(rest) < 2 or rest[0] != ("to" if lang == "en" else "a"):
        return False
    if lang == "en":
        return words[i] == "going" and rest[1] not in DETERMINERS
    return rest[1].endswith(("ar", "er", "ir", "arse", "erse", "irse"))


def bases_of(index, word):
    """The words a spelling stands for, accents included: "date" is dar or datar, never "dáte"."""
    found = index["exact"].get(word, set())
    # A headword means itself; "junto" is not an example of juntar.
    return {fold(word)} if word in index["heads"] else found


def meaning_keys(text, translation, lang, indexes, explains, primary, common):
    """The "word>translation" keys a sentence pair is a fair example of."""
    other = "es" if lang == "en" else "en"
    words, others = words_of(text), words_of(translation)
    found = {}  # translation word -> whether a reflexive pronoun comes just before it
    for i, w in enumerate(others):
        bases = bases_of(indexes[other], w)
        # "date" could be dar or datar, so it shows neither.
        if len(bases) != 1 or future(others, i, other):
            continue
        b = next(iter(bases))
        found[b] = found.get(b, False) or (i > 0 and others[i - 1] in REFLEXIVE)
    for i, word in enumerate(words):
        if future(words, i, lang):
            continue
        for key in bases_of(indexes[lang], word):
            for target in indexes[lang]["targets"].get(key, ()):
                reflexive = target not in found and target.endswith("se")
                verb = target[:-2] if reflexive else target
                if verb not in found or (reflexive and not found[verb]):
                    continue
                if not primary(key, target) and (key in common[lang] or verb in common[other]):
                    continue
                # "He gets up" / "Se pone de pie": skip if another word accounts for the translation.
                if any(verb in explains.get(k, ()) or target in explains.get(k, ())
                       for w in words if key not in bases_of(indexes[lang], w)
                       for k in bases_of(indexes[lang], w)):
                    continue
                yield f"{key}>{target}"


def best(found, limit):
    found.sort(key=lambda c: (c[0], abs(len(c[1][0]) - IDEAL_LEN), c[1][4]))
    chosen, seen = [], set()
    for _, p in found:
        if p[0] not in seen:
            seen.add(p[0])
            chosen.append(list(p))
            if len(chosen) == limit:
                break
    return chosen


def build(lang, pairs, max_len, indexes, explains, primary, common):
    base, shard_list = indexes[lang]["base"], indexes[lang]["shards"]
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
        for key in meaning_keys(text, pair[1], lang, indexes, explains, primary, common):
            candidates[key].append((ambiguous[key.split(">")[0]], pair))

    files = defaultdict(dict)
    for key, found in candidates.items():
        word, _, meaning = key.partition(">")
        chosen = best(found, PER_MEANING if meaning else PER_WORD)
        name = shard_for(word, shards, max_len)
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
    indexes = {lang: wiktionary_index(lang) for lang in ("es", "en")}
    # Every translation each word is known by, from both dictionaries.
    explains = {lang: defaultdict(set) for lang in ("es", "en")}
    for lang, other in (("es", "en"), ("en", "es")):
        for word, targets in indexes[lang]["targets"].items():
            explains[lang][word] |= targets
            for target in targets:
                explains[other][target].add(word)
    # The main English meanings of each Spanish word, as folds.
    main_meanings = defaultdict(set)
    for word, meanings in translated_back(indexes["es"]["entries"]).items():
        main_meanings[fold(word)] |= {fold(m) for m in meanings}
    primary = {"es": lambda word, target: target in main_meanings.get(word, ()),
               "en": lambda word, target: word in main_meanings.get(target, ())}
    common = {}
    for lang, pairs in (("es", es_pairs), ("en", en_pairs)):
        counts = Counter(key for pair in pairs
                         for key in {k for w in words_of(pair[0]) for k in bases_of(indexes[lang], w)})
        common[lang] = {key for key, n in counts.items() if n > COMMON * len(pairs)}
    for lang, pairs in (("es", es_pairs), ("en", en_pairs)):
        meta[lang] = build(lang, pairs, max_len, indexes, explains[lang], primary[lang], common)
        print(lang + ":", meta[lang]["words"], "words,", len(meta[lang]["shards"]), "files", file=sys.stderr)
    with open(os.path.join(OUT, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
