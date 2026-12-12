#!/usr/bin/env python3
"""Downloads and validates JPEG vocabulary images for Theni 1–4 words."""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import random
import re
import sys
import time
import urllib.parse
from pathlib import Path

import requests
from PIL import Image, ImageOps

ROOT_DIR = Path(__file__).resolve().parents[2]
ASSETS_DIR = ROOT_DIR / "public" / "assets" / "images" / "theni12"
WIKIPEDIA_API_URL = "https://en.wikipedia.org/w/api.php"
COMMONS_API_URL = "https://commons.wikimedia.org/w/api.php"
WIKIMEDIA_USER_AGENT = "TamilTheniApp/1.0 (https://github.com/amirdhagopal/tamiltheni)"
OPENVERSE_API_URL = "https://api.openverse.org/v1/images/"
BAD_HASH = "2090a5dc21c32952cbf8496339752bd1"

sys.path.insert(0, str(ROOT_DIR / "scripts" / "data"))
import theni14_source  # noqa: E402


def get_safe_filename(word: str) -> str:
    """Mirrors Utils.getSafeFilename() in src/js/utils.ts."""
    clean = re.sub(r"[^a-zA-Z0-9 \-_]", "", word).strip()
    clean = re.sub(r"\s+", "_", clean).lower()
    return f"{clean}.jpg"


def get_words_from_source() -> list[str]:
    words = theni14_source.load_words()
    return sorted({theni14_source.resolve(wid, entry)["image_word"] for wid, entry in words.items()})


def validate_and_convert_jpeg(content: bytes) -> bytes | None:
    """Validates image bytes with PIL and normalizes to a <=800px RGB JPEG."""
    if not content or hashlib.md5(content).hexdigest() == BAD_HASH:
        return None
    head = content[:256].lstrip().lower()
    if head.startswith((b"<!doctype", b"<html", b"<svg", b"<?xml")):
        return None
    try:
        with Image.open(io.BytesIO(content)) as img:
            img = ImageOps.exif_transpose(img)
            if img.width < 100 or img.height < 100:
                return None
            if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                rgba = img.convert("RGBA")
                bg = Image.new("RGB", rgba.size, (255, 255, 255))
                bg.paste(rgba, mask=rgba.split()[-1])
                rgb = bg
            else:
                rgb = img.convert("RGB")
            rgb.thumbnail((800, 800), Image.Resampling.LANCZOS)
            out = io.BytesIO()
            rgb.save(out, format="JPEG", quality=85, optimize=True)
            jpeg_bytes = out.getvalue()
            if hashlib.md5(jpeg_bytes).hexdigest() == BAD_HASH:
                return None
            return jpeg_bytes
    except Exception:
        return None


def _try_wikipedia(query: str) -> list[str]:
    try:
        params = {
            "action": "query",
            "generator": "search",
            "gsrsearch": query,
            "gsrlimit": 3,
            "prop": "pageimages",
            "pithumbsize": 500,
            "format": "json",
            "origin": "*",
        }
        resp = requests.get(
            WIKIPEDIA_API_URL,
            params=params,
            headers={"User-Agent": WIKIMEDIA_USER_AGENT},
            timeout=10,
        )
        if resp.status_code == 200 and "application/json" in resp.headers.get("Content-Type", ""):
            pages = resp.json().get("query", {}).get("pages", {})
            urls = []
            for page_data in sorted(pages.values(), key=lambda p: p.get("index", 999)):
                thumb = page_data.get("thumbnail", {}).get("source")
                if thumb:
                    urls.append(thumb)
            return urls
    except Exception as exc:
        print(f"  Wikipedia error for {query!r}: {exc}")
    return []


def _try_commons(query: str) -> list[str]:
    try:
        params = {
            "action": "query",
            "generator": "search",
            "gsrsearch": f"{query} filetype:bitmap",
            "gsrnamespace": 6,
            "gsrlimit": 4,
            "prop": "imageinfo",
            "iiprop": "url|mime",
            "iiurlwidth": 600,
            "format": "json",
        }
        resp = requests.get(
            COMMONS_API_URL,
            params=params,
            headers={"User-Agent": WIKIMEDIA_USER_AGENT},
            timeout=10,
        )
        if resp.status_code == 200 and "application/json" in resp.headers.get("Content-Type", ""):
            pages = resp.json().get("query", {}).get("pages", {})
            urls = []
            for page_data in sorted(pages.values(), key=lambda p: p.get("index", 999)):
                for info in page_data.get("imageinfo", []):
                    mime = info.get("mime", "")
                    url = info.get("thumburl") or info.get("url")
                    if url and mime.startswith("image/") and "svg" not in mime:
                        urls.append(url)
            return urls
    except Exception as exc:
        print(f"  Wikimedia Commons error for {query!r}: {exc}")
    return []


def _try_openverse(query: str) -> list[str]:
    try:
        resp = requests.get(
            OPENVERSE_API_URL,
            params={"q": query, "page_size": 5},
            headers={"User-Agent": WIKIMEDIA_USER_AGENT},
            timeout=15,
        )
        if resp.status_code == 200:
            results = resp.json().get("results", [])
            return [r.get("thumbnail") or r.get("url") for r in results if (r.get("thumbnail") or r.get("url"))]
    except Exception as exc:
        print(f"  Openverse error for {query!r}: {exc}")
    return []


def _try_loremflickr(query: str) -> list[str]:
    keywords = ",".join(re.findall(r"[a-zA-Z0-9]+", query)[:3]) or "object"
    return [f"https://loremflickr.com/400/300/{urllib.parse.quote(keywords)}?lock=1"]


def _try_pollinations(query: str) -> list[str]:
    prompt = urllib.parse.quote(f"clear educational illustration of {query}, simple background")
    seed = random.randint(1, 1000)
    return [f"https://image.pollinations.ai/prompt/{prompt}?width=400&height=300&nologo=true&seed={seed}"]


def download_image(
    word: str,
    output_dir: str | Path,
    force: bool = False,
    source_preference: str = "all",
    strict: bool = False,
    exclude_sources: list[str] | None = None,
    query: str | None = None,
) -> bool:
    output_path = Path(output_dir)
    filename = get_safe_filename(word)
    file_path = output_path / filename

    if not force:
        existing = {p.name for p in output_path.iterdir() if p.is_file()}
        if filename in existing:
            return False

    search_query = query or word
    print(f"Processing: {word} (query: {search_query!r}) -> {filename}", flush=True)

    source_map = {
        "wiki": _try_wikipedia,
        "commons": _try_commons,
        "openverse": _try_openverse,
        "flickr": _try_loremflickr,
        "pollinations": _try_pollinations,
    }
    order_map = {
        "pollinations": ["pollinations", "wiki", "commons", "openverse", "flickr"],
        "wiki": ["wiki", "commons", "openverse", "flickr", "pollinations"],
        "commons": ["commons", "wiki", "openverse", "flickr", "pollinations"],
        "flickr": ["flickr", "openverse", "wiki", "commons", "pollinations"],
        "openverse": ["openverse", "wiki", "commons", "flickr", "pollinations"],
        "all": ["wiki", "commons", "openverse", "flickr", "pollinations"],
    }
    keys = order_map.get(source_preference, order_map["all"])
    if strict:
        keys = keys[:1]
    if exclude_sources:
        excluded = set(exclude_sources)
        keys = [k for k in keys if k not in excluded]

    for key in keys:
        urls = source_map[key](search_query)
        for url in urls:
            is_wikimedia = "wikimedia.org" in url or "wikipedia.org" in url
            headers = {
                "User-Agent": (
                    WIKIMEDIA_USER_AGENT
                    if is_wikimedia
                    else "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
                )
            }
            for attempt in range(2):
                try:
                    time.sleep(random.uniform(0.4, 0.8))
                    timeout = 25 if "pollinations" in url else 15
                    resp = requests.get(url, headers=headers, timeout=timeout)
                    if resp.status_code == 200:
                        jpeg_bytes = validate_and_convert_jpeg(resp.content)
                        if jpeg_bytes:
                            file_path.write_bytes(jpeg_bytes)
                            print(f"  Saved {filename} ({len(jpeg_bytes)} bytes, {key})", flush=True)
                            return True
                        print(f"  Rejected invalid/tiny image from {key}: {url}", flush=True)
                        break
                    if resp.status_code == 429:
                        wait_s = (attempt + 1) * 3
                        print(f"  Rate limited (429) on {key}, waiting {wait_s}s...", flush=True)
                        time.sleep(wait_s)
                        continue
                    print(f"  {key} HTTP {resp.status_code} for {url}", flush=True)
                    break
                except Exception as exc:
                    print(f"  Download error ({key}) for {word}: {exc}", flush=True)
                    time.sleep(0.5)

    print(f"  FAILED: could not download valid image for {word!r}", flush=True)
    return False


def main() -> None:
    parser = argparse.ArgumentParser(description="Download images for Theni 1–4 words.")
    parser.add_argument("--force", action="store_true", help="Overwrite existing images")
    parser.add_argument(
        "--source",
        choices=["wiki", "commons", "flickr", "pollinations", "openverse", "all"],
        default="all",
        help="Preferred source strategy",
    )
    parser.add_argument("--words", nargs="+", help="Specific image_word values to download")
    parser.add_argument("--strict", action="store_true", help="Disable fallbacks (use only preferred source)")
    parser.add_argument("--exclude", nargs="+", help="Sources to exclude (e.g. pollinations)")
    parser.add_argument("--query-map", help="Optional JSON mapping image_word -> search query")
    args = parser.parse_args()

    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    query_map: dict[str, str] = {}
    if args.query_map:
        query_map = json.loads(Path(args.query_map).read_text(encoding="utf-8"))

    if args.words:
        words = args.words
        print(f"Processing {len(words)} specific words.")
    else:
        words = get_words_from_source()
        print(f"Found {len(words)} unique image_word values in Theni 1–4 word bank.")

    existing = {p.name for p in ASSETS_DIR.iterdir() if p.is_file()}
    to_process = words if args.force else [w for w in words if get_safe_filename(w) not in existing]
    print(f"Already present: {len(words) - len(to_process)} | To download: {len(to_process)}")

    downloaded = 0
    failed: list[str] = []
    for word in to_process:
        ok = download_image(
            word,
            ASSETS_DIR,
            force=args.force,
            source_preference=args.source,
            strict=args.strict,
            exclude_sources=args.exclude,
            query=query_map.get(word),
        )
        if ok:
            downloaded += 1
        else:
            failed.append(word)

    print(f"Finished. Downloaded {downloaded}/{len(to_process)} images.")
    if failed:
        print(f"Failed ({len(failed)}): {failed}")


if __name__ == "__main__":
    main()
