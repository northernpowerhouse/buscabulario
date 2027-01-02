"""Build the app's Wiktionary files from the raw kaikki.org dumps.

Reads  data/raw/wiktionary-spanish.jsonl and data/raw/wiktionary-english-filtered.jsonl, and the
       sentences in data/raw/tatoeba-{spa,eng}.tsv.bz2 to tell common words from unusual ones.
Writes public/data/wiktionary/{es,en}/<shard>.json, labels-{es,en}.json and meta.json.

Shard file: {"e": {fold: [entry, ...]}, "f": {fold: [[lemma, label, form?], ...]}}
            form is left out when it equals the fold; label indexes labels-<lang>.json,
            a list of [template, pos] where "~" in template stands for the lemma and pos is
            the form's part of speech.
Entry:      {"w": word, "p": pos, "gen"?: "m"|"f"|"mf", "s": [sense, ...]}
Sense:      {"g": gloss, "t"?: [tag, ...], "x"?: [[spanish, english], ...], "tr"?: [[word, [tag, ...]], ...],
             "r"?: 1 when it was found through the entry of the translation, see cross_link()}
"""
import bz2
import datetime
import json
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "..", "public", "data", "wiktionary")

MAX_EXAMPLE_LEN = 140
SHARD_LIMIT = 350_000  # bytes of JSON before a shard is split by one more letter
BASE_SHARD_LEN = 2
MAX_SHARD_LEN = 4

KEPT_TAGS = {
    "masculine", "feminine", "neuter", "by-personal-gender", "common-gender",
    "colloquial", "informal", "formal", "familiar", "slang", "vulgar", "derogatory",
    "offensive", "pejorative", "euphemistic", "humorous", "literary", "poetic",
    "childish", "endearing", "ironic", "sarcastic", "slur",
    "dated", "archaic", "obsolete", "rare", "uncommon", "historical", "neologism",
    "nonstandard", "proscribed", "dialectal", "regional", "figuratively", "idiomatic",
    "transitive", "intransitive", "reflexive", "pronominal", "ambitransitive",
    "uncountable", "countable", "plural-only", "in-plural", "plural-normally", "invariable",
    "abbreviation", "acronym", "initialism", "Internet",
}
# Capitalised tags that are not places.
NON_REGION_CAPS = {"Internet", "Greek", "Roman", "Norse", "Egyptian", "Japanese", "Chinese",
                   "Judaism", "Hinduism", "Marxism", "Mormonism", "Spanish", "Early", "Modern",
                   "German", "Dutch", "Irish", "Brazilian", "European", "Ancient-Rome", "Lunfardo"}
GENDER_TAGS = {"masculine", "feminine", "by-personal-gender"}
SPAIN_TAGS = {"Spain", "Canary-Islands", "Andalusia", "Aragon", "Asturias", "Galicia", "Valencia",
              "Navarre", "Tenerife", "Seville", "Catalonia", "Southern-Spain", "Iberian"}


def fold(s):
    s = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in s if not unicodedata.combining(c))


def shard_key(folded, length):
    padded = (folded + "_" * length)[:length]
    return "".join(c if "a" <= c <= "z" else "_" for c in padded)


def is_region(tag):
    return tag[:1].isupper() and tag not in NON_REGION_CAPS


def keep_tags(tags):
    return sorted({t for t in tags if t in KEPT_TAGS or is_region(t)})


def gender(tags):
    m, f = "masculine" in tags, "feminine" in tags
    return "mf" if m and f else "m" if m else "f" if f else None


def strip_shared_gender(senses):
    """Drop gender tags from senses when every sense has the same ones (the entry's "gen" says it)."""
    per_sense = [frozenset(t for t in s.get("t", []) if t in GENDER_TAGS) for s in senses]
    if len(set(per_sense)) != 1:
        return
    for s in senses:
        kept = [t for t in s.get("t", []) if t not in GENDER_TAGS]
        if kept:
            s["t"] = kept
        else:
            s.pop("t", None)


def examples(sense):
    out = []
    for x in sense.get("examples", []):
        text, tr = x.get("text"), x.get("translation") or x.get("english")
        if text and tr and len(text) <= MAX_EXAMPLE_LEN and len(tr) <= MAX_EXAMPLE_LEN:
            out.append([text, tr])
    return out


def add_form(forms, word, lemma, label, pos):
    row = (word, lemma, label, pos)
    bucket = forms[fold(word)]
    if row not in bucket:
        bucket.append(row)


def template(label, lemma):
    label = re.sub(r" \(“[^”]*”\)|:.*", "", label).rstrip(". ")
    if re.search(r"(?<!\w)" + re.escape(lemma) + r"(?!\w)", label):
        return re.sub(r"(?<!\w)" + re.escape(lemma) + r"(?!\w)", "~", label, count=1)
    return label + " of ~"


def compact_forms(forms, entries, labels):
    """Keep forms whose lemma has an entry, as [lemma, label index, form?]."""
    out = {}
    for key, rows in forms.items():
        kept = []
        for word, lemma, label, pos in rows:
            if fold(lemma) not in entries:
                continue
            row = [lemma, labels.setdefault((template(label, lemma), pos), len(labels))]
            if word != key:
                row.append(word)
            kept.append(row)
        if kept:
            out[key] = kept
    return out


def build_spanish(path):
    entries, forms = defaultdict(list), defaultdict(list)
    variants = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            e = json.loads(line)
            word, senses = e["word"], []
            all_tags = set()
            for s in e.get("senses", []):
                gloss = (s.get("glosses") or [""])[-1]
                tags = s.get("tags", [])
                links = s.get("form_of", []) + s.get("alt_of", [])
                if links:
                    for t in links:
                        if t.get("word") and t["word"] != word:
                            add_form(forms, word, t["word"], gloss, e.get("pos"))
                    if s.get("alt_of") and gloss:
                        variants.append((word, e.get("pos"), links[0].get("word", ""), gloss, keep_tags(tags)))
                    continue
                if not gloss or "no-gloss" in tags or "empty-gloss" in tags:
                    continue
                sense = {"g": gloss}
                kept = keep_tags(tags)
                if kept:
                    sense["t"] = kept
                x = examples(s)
                if x:
                    sense["x"] = x
                senses.append(sense)
                all_tags.update(tags)
            if senses:
                entry = {"w": word, "p": e.get("pos")}
                g = gender(all_tags)
                if g:
                    entry["gen"] = g
                    strip_shared_gender(senses)
                entry["s"] = senses
                entries[fold(word)].append(entry)
    # An abbreviation or variant normally leads to the full word. When that has no entry, its own line is all there is.
    for word, pos, lemma, gloss, tags in variants:
        if fold(lemma) not in entries and fold(word) not in entries:
            entries[fold(word)].append({"w": word, "p": pos, "s": [{"g": gloss, **({"t": tags} if tags else {})}]})
    return entries, forms


def translation_rank(tags):
    regions = [t for t in tags if is_region(t)]
    if not regions:
        return 1
    return 0 if any(t in SPAIN_TAGS for t in regions) else 2


def translated_back(spanish):
    """English words each Spanish word is defined as in its first two meanings: "ir" → "go"."""
    back = defaultdict(set)
    for bucket in spanish.values():
        for entry in bucket:
            for s in [s for s in entry["s"] if "r" not in s][:2]:
                for part in re.split(r"[,;]", re.sub(r"\([^)]*\)", "", s["g"])):
                    part = part.strip().lower()
                    back[entry["w"]].add(part[3:] if part.startswith("to ") else part)
    return back


def build_english(path, back):
    entries, forms = defaultdict(list), defaultdict(list)
    with open(path, encoding="utf-8") as f:
        for line in f:
            e = json.loads(line)
            word = e["word"]
            for fm in e.get("forms", []):
                if fm["lemma"] != word:
                    add_form(forms, word, fm["lemma"], fm["label"], e.get("pos"))
            if not e.get("tr"):
                continue
            by_sense = {}
            for t in e["tr"]:
                sense = by_sense.setdefault(t.get("sense") or "", [])
                row = [t["w"], keep_tags(t.get("tags", []))]
                if row[0] not in (r[0] for r in sense):
                    sense.append(row)
            senses = []
            # Wiktionary's order is arbitrary ("go": "make a sound" first), so lead with the
            # meanings whose Spanish words are defined as this word.
            usual = sorted(by_sense.items(), key=lambda kv: -sum(word.lower() in back.get(r[0], ()) for r in kv[1]))
            for gloss, rows in usual:
                rows.sort(key=lambda r: translation_rank(r[1]))
                senses.append({"g": gloss, "tr": rows})
            entries[fold(word)].append({"w": word, "p": e.get("pos"), "s": senses})
    return entries, forms


LATE_TAGS = {"dated", "archaic", "obsolete", "rare", "historical", "dialectal"}
NOT_A_WORD = re.compile(r"(of|for|in|that|which|used|etc|e\.g|i\.e|especially|someone|something|one's)\b")


MAX_WORDS = 4
MIN_USES = 3


def common_words(path):
    """Words and phrases, lower case, found in at least a few Tatoeba sentences."""
    uses = Counter()
    with bz2.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            words = re.findall(r"[^\W\d_]+(?:['-][^\W\d_]+)*", line.split("\t")[2].lower())
            uses.update({" ".join(words[i:i + n]) for n in range(1, MAX_WORDS + 1) for i in range(len(words) - n + 1)})
    return {w for w, n in uses.items() if n >= MIN_USES}


def gloss_words(gloss):
    """The English words a Spanish meaning gives: "to pick up, grab (by hand)" → pick up, grab."""
    for i, part in enumerate(re.split(r"[,;]", re.sub(r"\([^()]*\)|\[[^\]]*\]", "", gloss))):
        part = re.sub(r"^(or|and) ", "", " ".join(part.split()).rstrip(".:"))
        word = re.sub(r"^(to|an?|the) ", "", part)
        if 0 < len(word.split()) <= MAX_WORDS and re.fullmatch(r"[^\W\d_][\w' -]*", word) and not NOT_A_WORD.match(word):
            # "a type of tree" describes a word; it isn't one.
            yield i, word, not re.match(r"(an?|the) ", part)


def all_entries(entries):
    return [e for bucket in entries.values() for e in bucket]


def add_linked(entries, forms, found):
    """Adds linked senses after the word's own, or as a new entry for a word without one."""
    for (word, pos), rows in found.items():
        bucket = entries.get(fold(word), [])
        home = next((e for e in bucket if e["w"] == word and e["p"] == pos), None)
        if not home:
            # "years" must keep leading to "year".
            if fold(word) in forms and not any(e["w"] == word for e in bucket):
                continue
            home = {"w": word, "p": pos, "s": []}
            entries[fold(word)].append(home)
        rows.sort(key=lambda r: r[0])
        for _, sense in rows:
            if all(s["g"] != sense["g"] for s in home["s"]):
                home["s"].append(sense)


def cross_link(es, es_forms, en, en_forms, common):
    """Carry meanings over between the two halves.

    Each half only knows its own pages: "actually" lists two Spanish words, but many more Spanish
    entries are defined as "actually". The other way, "get" lists "quedar" although the entry of
    "quedar" doesn't mention "get". Such meanings are marked "r".
    Translations in everyday use come first.
    """
    en_words = {e["w"] for e in all_entries(en)}
    listed = defaultdict(set)  # English word -> Spanish words it lists
    for e in all_entries(en):
        for s in e["s"]:
            listed[e["w"].lower()].update(w for w, _ in s["tr"])
    defined = defaultdict(set)  # Spanish word -> English words it is defined as
    to_en, to_es = defaultdict(list), defaultdict(list)
    for e in all_entries(es):
        for place, s in enumerate(e["s"]):
            for i, word, is_word in gloss_words(s["g"]):
                defined[e["w"]].add(word.lower())
                if word not in en_words and word.lower() in en_words:
                    word = word.lower()
                if e["p"] == "name" or e["w"] in listed.get(word.lower(), ()):
                    continue
                if word not in en_words and not is_word:
                    continue
                tags = s.get("t", []) + ([e["gen"] == "f" and "feminine" or "masculine"] if e.get("gen") in ("m", "f") else [])
                rank = (bool(LATE_TAGS & set(tags)) or e["w"].lower() not in common["es"], i, place)
                rows = to_en[word, e["p"]]
                same = next((r for r in rows if r[1]["g"] == s["g"]), None)
                if same:
                    same[0] = min(same[0], rank)
                    if all(t[0] != e["w"] for t in same[1]["tr"]):
                        same[1]["tr"].append([e["w"], sorted(set(tags))])
                else:
                    rows.append([rank, {"g": s["g"], "tr": [[e["w"], sorted(set(tags))]], "r": 1}])
    for e in all_entries(en):
        if e["p"] == "name":
            continue
        for place, s in enumerate(e["s"]):
            for i, (word, tags) in enumerate(s["tr"]):
                if e["w"].lower() in defined.get(word, ()):
                    continue
                gloss = f'{"to " if e["p"] == "verb" else ""}{e["w"]}' + (f' ({s["g"]})' if s["g"] else "")
                sense = {"g": gloss, "r": 1}
                # Gender belongs to the entry, which has it already.
                kept = [t for t in tags if t not in GENDER_TAGS]
                if kept:
                    sense["t"] = kept
                late = bool(LATE_TAGS & set(tags)) or e["w"].lower() not in common["en"]
                to_es[word, e["p"]].append(((late, i, place), sense))
    add_linked(en, en_forms, to_en)
    add_linked(es, es_forms, to_es)


def shard(entries, forms):
    """Group folds into shard files, lengthening any prefix whose file is too big."""
    folds = sorted(set(entries) | set(forms))

    def size(keys):
        return sum(len(json.dumps(entries.get(k, []), ensure_ascii=False))
                   + len(json.dumps(forms.get(k, []), ensure_ascii=False)) + 2 * len(k) + 10
                   for k in keys)

    def split(keys, length):
        groups = defaultdict(list)
        for k in keys:
            groups[shard_key(k, length)].append(k)
        result = {}
        for name, group in groups.items():
            # A fold shorter than the prefix pads with "_", so it can't go in a longer shard.
            if length < MAX_SHARD_LEN and size(group) > SHARD_LIMIT and all(len(k) >= length for k in group):
                result.update(split(group, length + 1))
            else:
                result[name] = group
        return result

    return split(folds, BASE_SHARD_LEN)


def write(lang, entries, forms):
    labels = {}
    forms = compact_forms(forms, entries, labels)
    out_dir = os.path.join(OUT, lang)
    os.makedirs(out_dir, exist_ok=True)
    for old in os.listdir(out_dir):
        os.remove(os.path.join(out_dir, old))
    shards = shard(entries, forms)
    for name, keys in shards.items():
        data = {"e": {k: entries[k] for k in keys if k in entries},
                "f": {k: forms[k] for k in keys if k in forms}}
        with open(os.path.join(out_dir, name + ".json"), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, f"labels-{lang}.json"), "w", encoding="utf-8") as f:
        json.dump(list(labels), f, ensure_ascii=False, separators=(",", ":"))
    return {"shards": sorted(shards), "entries": sum(map(len, entries.values())),
            "forms": sum(map(len, forms.values())), "labels": len(labels)}


def dump_date(path):
    return datetime.date.fromtimestamp(os.path.getmtime(path)).isoformat()


def main():
    es_path = os.path.join(RAW, "wiktionary-spanish.jsonl")
    en_path = os.path.join(RAW, "wiktionary-english-filtered.jsonl")
    meta = {"built": datetime.date.today().isoformat(), "source": "Wiktionary via kaikki.org",
            "licence": "CC BY-SA 4.0", "shardPrefix": [BASE_SHARD_LEN, MAX_SHARD_LEN]}
    es_entries, es_forms = build_spanish(es_path)
    en_entries, en_forms = build_english(en_path, translated_back(es_entries))
    common = {"es": common_words(os.path.join(RAW, "tatoeba-spa.tsv.bz2")),
              "en": common_words(os.path.join(RAW, "tatoeba-eng.tsv.bz2"))}
    cross_link(es_entries, es_forms, en_entries, en_forms, common)
    meta["es"] = write("es", es_entries, es_forms) | {"dump": dump_date(es_path)}
    print("es:", meta["es"]["entries"], "entries,", len(meta["es"]["shards"]), "files", file=sys.stderr)
    meta["en"] = write("en", en_entries, en_forms) | {"dump": dump_date(en_path)}
    print("en:", meta["en"]["entries"], "entries,", len(meta["en"]["shards"]), "files", file=sys.stderr)
    with open(os.path.join(OUT, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
