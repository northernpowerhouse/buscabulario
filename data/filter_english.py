"""Keep only what the app needs from English Wiktionary: Spanish translations and inflected-form links.

Reads JSONL on stdin, writes JSONL on stdout.
"""
import json
import sys

for line in sys.stdin:
    e = json.loads(line)
    tr = [t for t in e.get("translations", []) if t.get("code") == "es" and t.get("word")]
    forms = []
    for s in e.get("senses", []):
        tr += [t for t in s.get("translations", []) if t.get("code") == "es" and t.get("word")]
        for f in s.get("form_of", []) + s.get("alt_of", []):
            if f.get("word"):
                forms.append({"lemma": f["word"], "label": (s.get("glosses") or [""])[-1]})
    if not tr and not forms:
        continue
    out = {"word": e["word"], "pos": e.get("pos")}
    if tr:
        out["tr"] = [{"w": t["word"], "sense": t.get("sense"), "tags": t.get("tags", [])} for t in tr]
    if forms:
        out["forms"] = forms
    print(json.dumps(out, ensure_ascii=False))
