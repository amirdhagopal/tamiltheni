#!/usr/bin/env python3
"""
Generates per-(Year, Round) dataset JSON files under public/assets/data/datasets/ and
writes registry.json.

  - Theni 1–4: built from the word bank and official lists in src/data/theni14/
    (see theni14_source.py). Each word is resolved to its latest version
    (historical versions remain in words.json for reference).
  - Theni 5:   built from the word bank and per-round lists in src/data/theni5/
    (see theni5_source.py).

Re-run whenever source data under src/data/ is updated. Generated files are
output only; never edit them by hand.
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

import theni14_source
import theni5_source

ROOT_DIR = Path(__file__).resolve().parents[2]
DATASETS_OUT_DIR = ROOT_DIR / "public" / "assets" / "data" / "datasets"

ROUND_SLUGS = {
    "முதன்மை": "mudhanmai",
    "சமன்முறிவு": "samanmurivu",
    "சமன்முறிவு1": "samanmurivu1",
    "சமன்முறிவு2": "samanmurivu2",
}


def slugify_round(round_name: str) -> str:
    clean = (round_name or "முதன்மை").strip()
    if clean in ROUND_SLUGS:
        return ROUND_SLUGS[clean]
    ascii_slug = re.sub(r"[^a-z0-9]+", "_", clean.lower()).strip("_")
    if ascii_slug:
        return ascii_slug
    digest = hashlib.sha256(clean.encode("utf-8")).hexdigest()[:8]
    return f"round_{digest}"


def build_theni14(words: dict[str, dict], lists: list[theni14_source.WordList]) -> dict[str, str]:
    # Row ids are numbered across all lists (newest first) so they stay unique when
    # a manifest combines several rounds.
    outputs: dict[str, tuple[str, list[dict]]] = {}
    next_id = 1
    for wl in theni14_source.sort_lists_for_numbering(lists):
        rows = theni14_source.build_rows(wl, words, next_id)
        next_id += len(rows)
        key = f"{wl.year} - {wl.round}"
        outputs[key] = (f"theni14_{wl.year}_{slugify_round(wl.round)}.json", rows)

    mapping: dict[str, str] = {}
    for key in sorted(outputs):
        filename, rows = outputs[key]
        (DATASETS_OUT_DIR / filename).write_text(
            json.dumps(rows, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        mapping[key] = filename
        print(f"Wrote {filename:38s} ({len(rows):4d} entries) <- {key}")

    unused = theni14_source.unused_word_ids(words, lists)
    if unused:
        print(f"Note: {len(unused)} word bank entries are not used by any list: {', '.join(unused[:10])}")
    return mapping


def build_theni5(words: dict[str, dict], lists: list[theni5_source.Theni5WordList]) -> dict[str, str]:
    outputs: dict[str, tuple[str, list[dict]]] = {}
    for wl in lists:
        rows = theni5_source.build_rows(wl, words)
        key = f"{wl.year} - {wl.round}"
        outputs[key] = (f"theni5_{wl.year}_{slugify_round(wl.round)}.json", rows)

    mapping: dict[str, str] = {}
    for key in sorted(outputs):
        filename, rows = outputs[key]
        (DATASETS_OUT_DIR / filename).write_text(
            json.dumps(rows, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        mapping[key] = filename
        print(f"Wrote {filename:38s} ({len(rows):4d} entries) <- {key}")

    unused = theni5_source.unused_words(words, lists)
    if unused:
        print(f"Note: {len(unused)} Theni 5 word bank entries are not used by any list: {', '.join(unused[:10])}")
    return mapping


def main() -> None:
    # Validate all source data before touching any output
    try:
        words14, lists14 = theni14_source.load_and_validate()
    except theni14_source.SourceError as exc:
        sys.exit(f"Theni 1–4 source data is invalid: {exc}")

    try:
        words5, lists5 = theni5_source.load_and_validate()
    except theni5_source.SourceError as exc:
        sys.exit(f"Theni 5 source data is invalid: {exc}")

    DATASETS_OUT_DIR.mkdir(parents=True, exist_ok=True)
    # Remove stale dataset files before regenerating
    for stale in DATASETS_OUT_DIR.glob("*.json"):
        stale.unlink()

    registry = {
        "theni14": build_theni14(words14, lists14),
        "theni5": build_theni5(words5, lists5),
    }

    registry_path = DATASETS_OUT_DIR / "registry.json"
    registry_path.write_text(
        json.dumps(registry, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote registry to {registry_path}")


if __name__ == "__main__":
    main()
