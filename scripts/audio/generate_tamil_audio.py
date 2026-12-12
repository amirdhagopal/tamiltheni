#!/usr/bin/env python3
"""
Google Cloud Text-to-Speech generator and voice audition tool for TamilTheni.

Reads GOOGLE_TTS_API_KEY from environment or project root .env.local (never printed).
Supports:
  --list-voices     List all available ta-IN voices from Google Cloud TTS
  --audition        Generate side-by-side comparison clips & HTML player for top ta-IN voices
  --generate        Generate static MP3 files for all Tamil words & sentences in src/data/
  --prune           Remove orphaned MP3s not referenced by src/data/ and sync manifest.json
"""

from __future__ import annotations

import argparse
import base64
import concurrent.futures
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "scripts" / "data"))

import theni14_source  # noqa: E402
import theni5_source  # noqa: E402

ENV_LOCAL = ROOT_DIR / ".env.local"
AUDIO_OUT_DIR = ROOT_DIR / "public" / "assets" / "audio" / "ta"
AUDITION_DIR = ROOT_DIR / "public" / "_audition"
AUDITION_HTML = ROOT_DIR / "public" / "audio_audition.html"

TTS_BASE = "https://texttospeech.googleapis.com/v1"

AUDITION_SAMPLES = [
    ("Theni 1 — Short word", "ear", "காது"),
    ("Theni 5 — Retroflex word", "ankle", "கணுக்கால்"),
    ("Theni 5 — Long word", "trachea / windpipe", "மூச்சுக்குழாய்"),
    ("Theni 2 — Phrase", "weather report", "வானிலை அறிக்கை"),
    ("Theni 3 & 4 — Sentence", "I have an ear infection.", "எனக்கு காதில் தொற்று உள்ளது."),
]


def load_api_key() -> str:
    key = os.environ.get("GOOGLE_TTS_API_KEY", "").strip()
    if key:
        return key
    if ENV_LOCAL.exists():
        for raw_line in ENV_LOCAL.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "GOOGLE_TTS_API_KEY":
                val = v.strip().strip('"').strip("'")
                if val:
                    return val
    raise SystemExit("GOOGLE_TTS_API_KEY not found in environment or .env.local")


def clean_text_for_speech(text: str) -> str:
    """Matches AudioManager.cleanTextForSpeech() in src/js/audio_manager.ts."""
    if not text:
        return ""
    s = re.sub(r"<[^>]+>", " ", text)
    s = re.sub(r"&nbsp;", " ", s, flags=re.IGNORECASE)
    s = re.sub(r"&amp;", "&", s, flags=re.IGNORECASE)
    s = re.sub(r"&#x27;|&apos;", "'", s, flags=re.IGNORECASE)
    s = re.sub(r"&quot;", '"', s, flags=re.IGNORECASE)
    s = re.sub(r"\s*\(([^)]+)\)\s*", r", \1 ", s)
    s = re.sub(r"\s*/\s*", ", ", s)
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r",\s*,+", ",", s)
    return s.strip()


def hash_tamil_text(clean_text: str) -> str:
    """
    Deterministic 64-bit dual FNV-1a hex hash over UTF-8 bytes.
    Identical to AudioManager.hashText() in src/js/audio_manager.ts (works synchronously on any origin).
    """
    data = clean_text.encode("utf-8")
    h1 = 0x811C9DC5
    h2 = 0x9E3779B9
    for b in data:
        h1 = ((h1 ^ b) * 0x01000193) & 0xFFFFFFFF
        h2 = ((h2 ^ (b ^ 0x5A)) * 0x01000193) & 0xFFFFFFFF
    return f"{h1:08x}{h2:08x}"


def list_tamil_voices(api_key: str) -> list[dict]:
    url = f"{TTS_BASE}/voices?languageCode=ta-IN&key={urllib.parse.quote(api_key)}"
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise SystemExit(f"Google TTS API error ({exc.code}): {body}") from exc
    return sorted(data.get("voices", []), key=lambda v: v.get("name", ""))


def synthesize_mp3(
    api_key: str,
    text: str,
    voice_name: str,
    speaking_rate: float = 0.9,
    max_retries: int = 6,
) -> bytes:
    url = f"{TTS_BASE}/text:synthesize?key={urllib.parse.quote(api_key)}"
    audio_config: dict[str, object] = {"audioEncoding": "MP3"}
    if speaking_rate != 1.0:
        audio_config["speakingRate"] = speaking_rate

    payload = {
        "input": {"text": text},
        "voice": {"languageCode": "ta-IN", "name": voice_name},
        "audioConfig": audio_config,
    }

    for attempt in range(max_retries + 1):
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            return base64.b64decode(data["audioContent"])
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            if exc.code == 400 and "speakingRate" in audio_config:
                audio_config.pop("speakingRate", None)
                continue
            if exc.code in (429, 500, 502, 503, 504) and attempt < max_retries:
                sleep_s = min(30.0, (2.0**attempt) * 1.2)
                time.sleep(sleep_s)
                continue
            raise RuntimeError(f"TTS error ({exc.code}) for {voice_name}: {body}") from exc
        except (urllib.error.URLError, TimeoutError) as exc:
            if attempt < max_retries:
                time.sleep(min(30.0, (2.0**attempt) * 1.2))
                continue
            raise RuntimeError(f"Network error for {voice_name}: {exc}") from exc

    raise RuntimeError(f"Exhausted retries for {voice_name}")


def run_audition(api_key: str, voices: list[str], rate: float) -> None:
    AUDITION_DIR.mkdir(parents=True, exist_ok=True)
    results: list[dict] = []

    for voice_name in voices:
        voice_dir = AUDITION_DIR / voice_name
        voice_dir.mkdir(parents=True, exist_ok=True)
        clips = []
        for idx, (label, en, ta) in enumerate(AUDITION_SAMPLES):
            out_file = voice_dir / f"sample_{idx}.mp3"
            mp3_bytes = synthesize_mp3(api_key, ta, voice_name, speaking_rate=rate)
            out_file.write_bytes(mp3_bytes)
            clips.append(
                {
                    "label": label,
                    "en": en,
                    "ta": ta,
                    "src": f"/_audition/{voice_name}/sample_{idx}.mp3",
                    "kb": round(len(mp3_bytes) / 1024, 1),
                }
            )
        results.append({"voice": voice_name, "clips": clips})
        print(f"Generated {len(clips)} audition clips for {voice_name}")

    rows_html = []
    for idx, (label, en, ta) in enumerate(AUDITION_SAMPLES):
        voice_cells = []
        for entry in results:
            clip = entry["clips"][idx]
            voice_cells.append(
                f"""
                <div class="clip-card">
                    <div class="voice-name">{html.escape(entry["voice"])}</div>
                    <audio controls preload="metadata" src="{html.escape(clip["src"])}"></audio>
                    <div class="meta">{clip["kb"]} KB</div>
                </div>
                """
            )
        rows_html.append(
            f"""
            <section class="sample-section">
                <div class="sample-header">
                    <span class="badge">{html.escape(label)}</span>
                    <span class="en-gloss">{html.escape(en)}</span>
                </div>
                <div class="ta-text" lang="ta">{html.escape(ta)}</div>
                <div class="clips-grid">{"".join(voice_cells)}</div>
            </section>
            """
        )

    page_html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>TamilTheni — Google Cloud TTS Voice Audition</title>
<style>
  body {{ font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 32px 20px; background: #f5f7fa; color: #2d3436; }}
  main {{ max-width: 1080px; margin: 0 auto; }}
  h1 {{ margin: 0 0 8px; color: #4a5ecc; }}
  p.sub {{ margin: 0 0 28px; color: #636e72; }}
  .sample-section {{ background: #fff; border-radius: 16px; padding: 20px 24px; margin-bottom: 20px; box-shadow: 0 4px 16px rgba(0,0,0,0.06); }}
  .sample-header {{ display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }}
  .badge {{ background: #eef1ff; color: #4a5ecc; font-size: 0.8rem; font-weight: 600; padding: 4px 10px; border-radius: 999px; }}
  .en-gloss {{ color: #636e72; font-size: 0.95rem; }}
  .ta-text {{ font-size: 1.6rem; font-weight: 700; color: #c62828; margin: 6px 0 16px; }}
  .clips-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; }}
  .clip-card {{ background: #f9fafc; border: 1px solid #e6e9f2; border-radius: 12px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }}
  .voice-name {{ font-size: 0.85rem; font-weight: 700; color: #2d3436; word-break: break-word; }}
  audio {{ width: 100%; height: 36px; }}
  .meta {{ font-size: 0.75rem; color: #7f8c8d; }}
</style>
</head>
<body>
  <main>
    <h1>TamilTheni — Tamil Voice Audition</h1>
    <p class="sub">Speaking rate: {rate}x. Listen across short words, retroflex consonants, phrases, and full sentences, then tell me which voice feels clearest and warmest for your students.</p>
    {"".join(rows_html)}
  </main>
</body>
</html>
"""
    AUDITION_HTML.write_text(page_html, encoding="utf-8")
    print(f"Audition page written to {AUDITION_HTML}")


def collect_all_tamil_strings() -> dict[str, str]:
    """Returns mapping of hash -> cleaned Tamil text for all words and sentences."""
    items: dict[str, str] = {}

    def add(raw: str) -> None:
        clean = clean_text_for_speech(raw)
        if not clean:
            return
        h = hash_tamil_text(clean)
        if h in items and items[h] != clean:
            raise RuntimeError(f"Hash collision between {items[h]!r} and {clean!r}")
        items[h] = clean

    # Theni 1–4: latest resolved Tamil words & sentences from the word bank.
    for text in theni14_source.iter_tamil_strings(theni14_source.load_words()):
        add(text)

    # Theni 5: all Tamil words in the Theni 5 word bank.
    for text in theni5_source.iter_tamil_strings(theni5_source.load_words()):
        add(text)

    return items


def run_generate(api_key: str, voice_name: str, rate: float, workers: int) -> None:
    AUDIO_OUT_DIR.mkdir(parents=True, exist_ok=True)
    items = collect_all_tamil_strings()
    total = len(items)
    pending = [(h, txt) for h, txt in items.items() if not (AUDIO_OUT_DIR / f"{h}.mp3").exists()]
    print(
        f"Total unique Tamil strings: {total} | Already cached: {total - len(pending)} | To generate: {len(pending)}",
        flush=True,
    )

    completed = 0
    failed: list[tuple[str, str, str]] = []

    def worker(pair: tuple[str, str]) -> tuple[str, str | None]:
        h, txt = pair
        try:
            mp3 = synthesize_mp3(api_key, txt, voice_name, speaking_rate=rate)
            (AUDIO_OUT_DIR / f"{h}.mp3").write_bytes(mp3)
            return h, None
        except Exception as exc:  # noqa: BLE001
            return h, str(exc)

    if pending:
        with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
            for h, err in pool.map(worker, pending):
                completed += 1
                if err:
                    failed.append((h, items[h], err))
                if completed % 100 == 0 or completed == len(pending):
                    print(f"Progress: {completed}/{len(pending)} (errors: {len(failed)})", flush=True)

    # Write manifest of available hashes so browser never hits 404s
    available = sorted(p.stem for p in AUDIO_OUT_DIR.glob("*.mp3"))
    manifest_path = AUDIO_OUT_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps({"voice": voice_name, "rate": rate, "hashes": available}, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"Wrote manifest with {len(available)} clips to {manifest_path}", flush=True)
    if failed:
        print(f"WARNING: {len(failed)} clips failed. Re-run --generate to retry missing clips.", flush=True)
        for h, txt, err in failed[:5]:
            print(f"  {h} ({txt}): {err}", flush=True)


def run_prune() -> None:
    if not AUDIO_OUT_DIR.exists():
        print(f"Audio directory not found: {AUDIO_OUT_DIR}")
        return
    active = set(collect_all_tamil_strings().keys())
    orphans = [p for p in sorted(AUDIO_OUT_DIR.glob("*.mp3")) if p.stem not in active]
    removed_bytes = sum(p.stat().st_size for p in orphans)
    for p in orphans:
        p.unlink()

    manifest_path = AUDIO_OUT_DIR / "manifest.json"
    voice_name = "ta-IN-Chirp3-HD-Aoede"
    rate = 0.9
    if manifest_path.exists():
        existing = json.loads(manifest_path.read_text(encoding="utf-8"))
        voice_name = existing.get("voice", voice_name)
        rate = existing.get("rate", rate)

    available = sorted(p.stem for p in AUDIO_OUT_DIR.glob("*.mp3"))
    manifest_path.write_text(
        json.dumps({"voice": voice_name, "rate": rate, "hashes": available}, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"Pruned {len(orphans)} orphaned MP3s ({removed_bytes / 1024:.1f} KB); manifest synced with {len(available)} clips")


def main() -> None:
    parser = argparse.ArgumentParser(description="TamilTheni Google Cloud TTS helper")
    parser.add_argument("--list-voices", action="store_true", help="List available ta-IN voices")
    parser.add_argument("--audition", action="store_true", help="Generate side-by-side audition clips & HTML page")
    parser.add_argument("--generate", action="store_true", help="Generate static MP3s for all Tamil curriculum strings")
    parser.add_argument("--prune", action="store_true", help="Remove orphaned MP3s and sync manifest.json")
    parser.add_argument(
        "--voices",
        nargs="+",
        default=[
            "ta-IN-Chirp3-HD-Aoede",
            "ta-IN-Chirp3-HD-Achernar",
            "ta-IN-Chirp3-HD-Achird",
            "ta-IN-Wavenet-C",
        ],
        help="Voice names to audition",
    )
    parser.add_argument("--voice", default="ta-IN-Chirp3-HD-Aoede", help="Voice name for --generate")
    parser.add_argument("--rate", type=float, default=0.9, help="Speaking rate (default: 0.9)")
    parser.add_argument("--workers", type=int, default=8, help="Concurrent requests for --generate")
    args = parser.parse_args()

    if args.prune:
        run_prune()
        return

    api_key = load_api_key()

    if args.list_voices:
        voices = list_tamil_voices(api_key)
        for v in voices:
            print(f"{v['name']:36s} | {v.get('ssmlGender', ''):8s} | {v.get('naturalSampleRateHertz', '')} Hz")
        return

    if args.audition:
        run_audition(api_key, args.voices, args.rate)
        return

    if args.generate:
        run_generate(api_key, args.voice, args.rate, args.workers)
        return

    parser.print_help()


if __name__ == "__main__":
    main()
