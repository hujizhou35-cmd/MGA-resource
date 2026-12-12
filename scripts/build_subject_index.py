"""Build a small read-only subject overlay. Never fetch originals or rewrite the D1 catalog."""
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import sys
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from mga_resources.subject_catalog import ALIASES, CATEGORIES, OBJECT_ALIASES, classify

DATA = ROOT / "site/lib/subject-index.json"
BINDING = ROOT / "data/diagnostics/workbench-upgrade-20261114.json"
REPORT = ROOT / "data/diagnostics/subject-index.json"
BASE = ROOT / "build/component-resume-20261114/update-43479028418/science-update-43479028418.publish_manifest.json"
INDEX = ROOT / "build/search-filter-3.4.3/catalog.sqlite"
INFO = ROOT / "build/workbench-43545339000/public/catalog-info.json"


def require(check, why):
    if not check:
        raise ValueError(why)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    return json.loads(path.read_bytes())


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def norm(value):
    return re.sub(r"[\W_]+", " ", unicodedata.normalize("NFKC", value).lower()).strip()


def build(args):
    binding = read(BINDING)["materials"]
    require(digest(args.manifest) == binding["publish_manifest_sha256"], "Unexpected release manifest")
    files = read(args.manifest)["files"]
    info = read(args.info)
    require(info["catalog_sha256"] == binding["catalog_sha256"] and info["originals"] == len(files), "Wrong release")
    db = sqlite3.connect(args.index.resolve().as_uri() + "?immutable=1&mode=ro", uri=True)
    ids = {x["id"]: x["parent"] for x in CATEGORIES}
    require(len(ids) == len(CATEGORIES), "Duplicate category")
    paths = {}
    for key in ids:
        path, node = [], key
        while node:
            require(node in ids and node not in path, f"Broken path {key}")
            path.append(node)
            node = ids[node]
        paths[key] = path
    require(all(x in paths for keys in ALIASES.values() for x in keys), "Invalid alias")
    require(all(c["id"] in ALIASES for c in info["categories"]), "Missing old alias")
    prefixes = {}
    variants_by_id = {r[0]: r[1:] for r in db.execute(
        "SELECT variant_id,asset_id,family_id,file_sha256,values_json FROM file_variants WHERE eligible=1")}
    rows, attributes = {}, {}
    family_sets = defaultdict(set)
    previous = defaultdict(set)
    styles, evidence = Counter(), Counter()
    transitions = defaultdict(Counter)
    detail = []
    for file in files:
        sha = file["sha256"]
        require(file["public_scope"]["public_allowed"], "Excluded original in release")
        require(prefixes.setdefault(sha[:14], sha) == sha, "SHA collision")
        for i, src in enumerate(file["provenance"]):
            asset, family = file["asset_ids"][0], file["family_ids"][0]
            vid = f"{asset}:{sha}:{src['asset_id']}:{i}"
            record = variants_by_id.get(vid)
            require(record and record[:3] == (asset, family, sha), f"Variant mismatch {vid}")
            values = json.loads(record[3])
            require(values["source"] == [src["source"]] and values["format"] == [file["format"]], vid)
            subject = classify({**src, "appearance": values, "format": file["format"],
                                "structure": file["structure"], "sha256": sha, "preview_sha256": file["preview"]["sha256"]})
            cat, obj, zh, basis = (subject[k] for k in ("category", "object", "zh", "basis"))
            require(cat in paths and cat not in ids.values(), f"Invalid leaf {cat}")
            for ancestor in paths[cat]:
                family_sets[ancestor].add(family)
            for old in values["category"] or ["unclassified"]:
                previous[old].add(family)
                transitions[old][paths[cat][-1]] += 1
            evidence[basis] += 1
            styles[subject["style"]] += 1
            attrs = {k: v for k,v in values.items() if v and k not in
                     ("family_id","asset_id","file_sha256","category","object")}
            idx = attributes.setdefault(compact(attrs), len(attributes))
            title = norm(src["title"].rsplit(" — ", 1)[0] if src["source"]=="arcadia" else src["title"])
            key = (asset, family if family != asset else "", title, norm(obj), zh, cat, tuple(subject["related"]), basis)
            rows.setdefault(key, []).append([sha[:14], i, idx, subject["style"]])
            detail.append([vid, *paths[cat][::-1], obj, subject["style"], basis])
    db.close()
    # The original Unclassified view included a family only when no variant was assigned.
    assigned = set().union(*(families for key, families in previous.items() if key != "unclassified"))
    previous["unclassified"].difference_update(assigned)
    require(len(rows) and len({k[1] or k[0] for k in rows}) == info["families"], "Family count differs")
    require(len(prefixes) == len(files) and len(detail) == 20129, "Incomplete release")
    groups = [[*key, sorted(variants)] for key,variants in sorted(rows.items())]
    require(sum(len(family_sets[k]) for k in ids if not ids[k]) == info["families"],
            "A work has more than one primary root")
    require(sum(len(family_sets[k]) for k in ids if k not in ids.values()) == info["families"],
            "A work has more than one primary leaf")
    postings = defaultdict(list)
    for n, (_, _, title, obj, zh, category, related, _, _) in enumerate(groups):
        for phrase in sorted({title, obj, zh, *title.split(), *obj.split()} - {""}):
            postings["t"+phrase].append(n)
        for phrase in related:
            postings["r"+phrase].append(n)
        for ancestor in paths[category]:
            postings["c"+ancestor].append(n)
    info["categories"] = [{**c, "families": len(family_sets[c["id"]])} for c in CATEGORIES]
    info["facets"]["category"] = [dict(value=key, families=len(family_sets[key])) for key in ids]
    info["aliases"] = ALIASES
    info["counts_overlap"] = False
    info["unclassified_families"] = len(family_sets["unclassified"])
    content = dict(catalog=info, synonyms=OBJECT_ALIASES, facets=[json.loads(s) for s in attributes],
                   postings=postings, groups=groups)
    version = hashlib.sha256(compact(content).encode()).hexdigest()
    content["catalog"]["version"] = "subjects-2." + version[:16]
    raw = compact(content).encode()
    report = dict(version=info["version"], catalog_sha256=info["catalog_sha256"],
                  manifest_sha256=digest(args.manifest), facet_snapshot_sha256=digest(args.index),
                  index_sha256=hashlib.sha256(raw).hexdigest(), originals=len(files), families=info["families"],
                  variants=len(detail), groups=len(groups), gzip_bytes=len(gzip.compress(raw, mtime=0)),
                  by_evidence=evidence, style_variants=styles, categories=info["categories"],
                  family_changes={k:dict(before=len(previous[k]), after=len(family_sets[k]),
                                         removed=len(previous[k]-family_sets[k]), added=len(family_sets[k]-previous[k]))
                                  for k in sorted(set(previous) | {k for k in ids if not ids[k]})},
                  variant_transitions=transitions)
    print(info["version"], report["groups"], report["gzip_bytes"], styles, report["family_changes"]["organs"])
    if args.check:
        require(digest(DATA) == report["index_sha256"] and read(REPORT) == report, "Stale subject index")
        return
    DATA.write_bytes(raw)
    REPORT.write_bytes((json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True)+"\n").encode())
    (ROOT/"build/subject-audit.jsonl").write_bytes("".join(compact(r)+"\n" for r in detail).encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for key, default in (("manifest", BASE), ("index", INDEX), ("info", INFO)):
        parser.add_argument("--"+key, type=Path, default=default)
    parser.add_argument("--check", action="store_true")
    build(parser.parse_args())
