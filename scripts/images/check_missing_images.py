#!/usr/bin/env python3
"""Checks which image_word assets in src/data/theni14/words.json are missing on disk."""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
ASSETS_DIR = ROOT_DIR / "public" / "assets" / "images" / "theni12"

sys.path.insert(0, str(ROOT_DIR / "scripts" / "data"))
import theni14_source  # noqa: E402


def get_safe_filename(word: str) -> str:
    """Mirrors Utils.getSafeFilename() in src/js/utils.ts."""
    clean = re.sub(r"[^a-zA-Z0-9 \-_]", "", word).strip()
    clean = re.sub(r"\s+", "_", clean).lower()
    return f"{clean}.jpg"


def get_all_image_words() -> list[str]:
    words = theni14_source.load_words()
    return sorted({theni14_source.resolve(wid, entry)["image_word"] for wid, entry in words.items()})


def main() -> None:
    if not ASSETS_DIR.exists():
        print(f"Error: {ASSETS_DIR} not found.")
        return

    image_words = get_all_image_words()
    print(f"Found {len(image_words)} unique image_word values in Theni 1–4 word bank.")

    existing = set(p.name for p in ASSETS_DIR.iterdir() if p.is_file())
    missing: list[tuple[str, str]] = []
    for word in image_words:
        filename = get_safe_filename(word)
        if filename not in existing:
            missing.append((word, filename))
            print(f"Missing: {word} -> {filename}")

    print(f"\nTotal Missing: {len(missing)}")
    if missing:
        print("Missing words list:")
        print([w for w, _ in missing])


if __name__ == "__main__":
    main()
