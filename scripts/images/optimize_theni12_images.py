#!/usr/bin/env python3
"""
Optimizes vocabulary images under public/assets/images/theni12/ and optionally prunes orphans.

Matches Utils.getSafeFilename() in src/js/utils.ts when determining active image filenames
from src/data/theni14/.
"""

from __future__ import annotations

import argparse
import io
import re
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "scripts" / "data"))

import theni14_source  # noqa: E402

IMAGES_ROOT = ROOT_DIR / "public" / "assets" / "images"
THENI12_DIR = IMAGES_ROOT / "theni12"


def get_safe_filename(word: str) -> str:
    """Matches Utils.getSafeFilename() in src/js/utils.ts."""
    if not word:
        return ""
    cleaned = re.sub(r"[^a-zA-Z0-9 \-_]", "", word).strip()
    return re.sub(r"\s+", "_", cleaned).lower()


def collect_active_image_names() -> set[str]:
    """Returns the active `.jpg` filenames required by all Theni 1–4 lists."""
    words14, lists14 = theni14_source.load_and_validate()
    used_ids = {wid for wl in lists14 for block in wl.categories for d in theni14_source.DIFFICULTIES for wid in block[d]}
    active: set[str] = set()
    for wid in used_ids:
        resolved = theni14_source.resolve(wid, words14[wid])
        kw = (resolved.get("image_word") or resolved["word_en"]).lower()
        safe = get_safe_filename(kw)
        if safe:
            active.add(f"{safe}.jpg")
    # Also ensure every word-bank entry stays covered if active later
    for wid, entry in words14.items():
        resolved = theni14_source.resolve(wid, entry)
        kw = (resolved.get("image_word") or resolved["word_en"]).lower()
        safe = get_safe_filename(kw)
        if safe:
            active.add(f"{safe}.jpg")
    return active


def to_rgb(im: Image.Image) -> Image.Image:
    """Normalizes EXIF orientation and flattens transparency onto white RGB."""
    im = ImageOps.exif_transpose(im)
    if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
        rgba = im.convert("RGBA")
        bg = Image.new("RGB", rgba.size, (255, 255, 255))
        bg.paste(rgba, mask=rgba.split()[-1])
        return bg
    return im if im.mode == "RGB" else im.convert("RGB")


def optimize_images(
    *,
    dry_run: bool = False,
    prune_orphans: bool = False,
    max_dim: int = 640,
    quality: int = 80,
    min_kb: int = 40,
) -> None:
    if not THENI12_DIR.exists():
        raise SystemExit(f"Images directory not found: {THENI12_DIR}")

    active = collect_active_image_names()
    disk_files = sorted(p for p in THENI12_DIR.iterdir() if p.is_file())

    pruned_count = 0
    pruned_bytes = 0
    if prune_orphans:
        for ds in IMAGES_ROOT.rglob(".DS_Store"):
            if not dry_run:
                ds.unlink()
        for p in disk_files:
            if p.name not in active:
                pruned_count += 1
                pruned_bytes += p.stat().st_size
                if not dry_run:
                    p.unlink()

    before_bytes = 0
    after_bytes = 0
    optimized_count = 0
    max_after_bytes = 0

    for name in sorted(active):
        p = THENI12_DIR / name
        if not p.exists():
            continue
        orig_size = p.stat().st_size
        before_bytes += orig_size

        with Image.open(p) as im:
            fmt = im.format
            w, h = im.size
            if fmt == "JPEG" and max(w, h) <= max_dim and orig_size <= min_kb * 1024:
                after_bytes += orig_size
                max_after_bytes = max(max_after_bytes, orig_size)
                continue

            rgb = to_rgb(im)
            if max(rgb.size) > max_dim:
                rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

            buf = io.BytesIO()
            rgb.save(buf, format="JPEG", quality=quality, optimize=True, progressive=True)
            new_bytes = buf.getvalue()

        if fmt == "JPEG" and max(w, h) <= max_dim and len(new_bytes) >= orig_size:
            after_bytes += orig_size
            max_after_bytes = max(max_after_bytes, orig_size)
            continue

        optimized_count += 1
        after_bytes += len(new_bytes)
        max_after_bytes = max(max_after_bytes, len(new_bytes))

        if not dry_run:
            with tempfile.NamedTemporaryFile(dir=THENI12_DIR, delete=False, suffix=".tmp") as tf:
                tf.write(new_bytes)
                tmp_path = Path(tf.name)
            tmp_path.replace(p)

    # Integrity verification across all active images
    missing: list[str] = []
    corrupt: list[tuple[str, str]] = []
    for name in sorted(active):
        p = THENI12_DIR / name
        if not p.exists():
            missing.append(name)
            continue
        if not dry_run:
            try:
                with Image.open(p) as im:
                    im.verify()
            except Exception as exc:  # noqa: BLE001
                corrupt.append((name, str(exc)))

    mode_label = "[DRY RUN] " if dry_run else ""
    pct_saved = ((before_bytes - after_bytes) / before_bytes * 100) if before_bytes else 0.0
    print(f"{mode_label}Active images: {len(active)} | Missing: {len(missing)} | Corrupt: {len(corrupt)}")
    if prune_orphans:
        print(f"{mode_label}Pruned orphans: {pruned_count} files ({pruned_bytes / 1048576:.2f} MB)")
    print(
        f"{mode_label}Optimized: {optimized_count} files | "
        f"{before_bytes / 1048576:.2f} MB -> {after_bytes / 1048576:.2f} MB "
        f"(-{pct_saved:.1f}%) | Largest: {max_after_bytes / 1024:.1f} KB"
    )

    if missing or corrupt:
        if missing:
            print(f"ERROR: Missing active images: {', '.join(missing[:10])}", file=sys.stderr)
        if corrupt:
            print(f"ERROR: Corrupt images: {corrupt[:5]}", file=sys.stderr)
        sys.exit(1)


def main() -> None:
    parser = argparse.ArgumentParser(description="Optimize and optionally prune Theni 1–2 vocabulary images")
    parser.add_argument("--dry-run", action="store_true", help="Report actions without modifying files")
    parser.add_argument("--prune-orphans", action="store_true", help="Remove orphaned images and .DS_Store files")
    parser.add_argument("--max-dim", type=int, default=640, help="Maximum width/height in pixels (default: 640)")
    parser.add_argument("--quality", type=int, default=80, help="JPEG quality 1-95 (default: 80)")
    parser.add_argument("--min-kb", type=int, default=40, help="Skip JPEGs <= this size in KB (default: 40)")
    args = parser.parse_args()

    optimize_images(
        dry_run=args.dry_run,
        prune_orphans=args.prune_orphans,
        max_dim=args.max_dim,
        quality=args.quality,
        min_kb=args.min_kb,
    )


if __name__ == "__main__":
    main()
