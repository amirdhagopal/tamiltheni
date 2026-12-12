#!/usr/bin/env python3
"""Scans public/assets/images/theni12 for corrupted/placeholder images and re-fetches them."""

from __future__ import annotations

import hashlib
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
ASSETS_DIR = ROOT_DIR / "public" / "assets" / "images" / "theni12"
BAD_HASH = "2090a5dc21c32952cbf8496339752bd1"

sys.path.insert(0, str(ROOT_DIR / "scripts" / "images"))
import check_missing_images  # noqa: E402
import download_theni12_images  # noqa: E402


def get_file_hash(filepath: Path) -> str | None:
    if not filepath.exists():
        return None
    return hashlib.md5(filepath.read_bytes()).hexdigest()


def main() -> None:
    print("Scanning for bad images...")
    words = check_missing_images.get_all_image_words()
    bad_words: list[str] = []

    for word in words:
        filename = check_missing_images.get_safe_filename(word)
        file_path = ASSETS_DIR / filename
        if get_file_hash(file_path) == BAD_HASH:
            print(f"Found bad image for '{word}' ({filename})")
            file_path.unlink()
            bad_words.append(word)

    print(f"Removed {len(bad_words)} bad images.")
    if not bad_words:
        print("No matches found.")
        return

    success_count = 0
    for word in bad_words:
        print(f"Refetching '{word}'...")
        if download_theni12_images.download_image(
            word,
            ASSETS_DIR,
            force=True,
            source_preference="wiki",
            strict=False,
            exclude_sources=["pollinations"],
        ):
            success_count += 1

    print(f"Fixed {success_count} out of {len(bad_words)} images.")


if __name__ == "__main__":
    main()
