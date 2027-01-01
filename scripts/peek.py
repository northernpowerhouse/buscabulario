"""Print what the built files hold for a word: python3 scripts/peek.py es fuimos"""
import json, os, sys, unicodedata
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "data", "wiktionary")
meta = json.load(open(os.path.join(root, "meta.json")))
def fold(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c))
def shard_for(lang, f):
    names = set(meta[lang]["shards"])
    for n in range(meta["shardPrefix"][1], 0, -1):
        key = "".join(c if "a" <= c <= "z" else "_" for c in (f + "_" * n)[:n])
        if key in names:
            return key
lang, word = sys.argv[1], sys.argv[2]
f = fold(word); key = shard_for(lang, f)
d = json.load(open(os.path.join(root, lang, key + ".json"), encoding="utf-8"))
labels = json.load(open(os.path.join(root, f"labels-{lang}.json"), encoding="utf-8"))
print(f"[{lang}/{key}]")
for e in d["e"].get(f, []):
    print(json.dumps(e, ensure_ascii=False)[:600])
for r in d["f"].get(f, []):
    print("form:", r[2] if len(r) > 2 else f, "->", labels[r[1]][0].replace("~", r[0]), f"({labels[r[1]][1]})")
