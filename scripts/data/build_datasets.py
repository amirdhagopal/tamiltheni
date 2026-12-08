#!/usr/bin/env python3
"""
Splits src/data/theni_words.json and src/data/theni5_words.json into per-(Year, Round)
dataset JSON files under public/assets/data/datasets/ and writes registry.json.

Re-run whenever master source JSON files under src/data/ are updated.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections import defaultdict
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "src" / "data"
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


def split_dataset(source_path: Path, prefix: str) -> dict[str, str]:
    rows = json.loads(source_path.read_text(encoding="utf-8"))
    buckets: dict[str, list[dict]] = defaultdict(list)

    for row in rows:
        year = str(row.get("year", "")).strip()
        round_name = (row.get("round") or "முதன்மை").strip()
        key = f"{year} - {round_name}"
        buckets[key].append(row)

    mapping: dict[str, str] = {}
    for key in sorted(buckets.keys()):
        year, round_name = key.split(" - ", 1)
        filename = f"{prefix}_{year}_{slugify_round(round_name)}.json"
        out_path = DATASETS_OUT_DIR / filename
        out_path.write_text(
            json.dumps(buckets[key], ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        mapping[key] = filename
        print(f"Wrote {filename:38s} ({len(buckets[key]):4d} entries) <- {key}")

    return mapping


def main() -> None:
    DATASETS_OUT_DIR.mkdir(parents=True, exist_ok=True)
    # Remove stale dataset files before regenerating
    for stale in DATASETS_OUT_DIR.glob("*.json"):
        stale.unlink()

    registry = {
        "theni14": split_dataset(DATA_DIR / "theni_words.json", "theni14"),
        "theni5": split_dataset(DATA_DIR / "theni5_words.json", "theni5"),
    }

    registry_path = DATASETS_OUT_DIR / "registry.json"
    registry_path.write_text(
        json.dumps(registry, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote registry to {registry_path}")


if __name__ == "__main__":
    main()
