"""
Theni 5 source data: a shared Tamil word bank plus one list per (year, round).

Layout (under src/data/theni5/):

    words.json
        { "<tamil-word>": { "categories": ["...", ...] }, ... }

        Categories are manual study-filter tags (union of tags across rounds).

    lists/<year>_<round-slug>.json
        { "year": 2026,
          "round": "முதன்மை",
          "expected_count": 250,          # optional
          "words": ["இதயம்", "உதடு", ...] }

        Lists preserve exact official word order; row ids (1..N) are derived
        directly from array position.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
THENI5_DIR = ROOT_DIR / "src" / "data" / "theni5"
WORDS_PATH = THENI5_DIR / "words.json"
LISTS_DIR = THENI5_DIR / "lists"


class SourceError(ValueError):
    pass


@dataclass(frozen=True)
class Theni5WordList:
    path: Path
    year: int
    round: str
    words: list[str]
    expected_count: int | None = None


def load_words(path: Path = WORDS_PATH) -> dict[str, dict]:
    words = json.loads(path.read_text(encoding="utf-8"))
    for word, entry in words.items():
        _validate_entry(word, entry)
    return words


def load_lists(lists_dir: Path = LISTS_DIR) -> list[Theni5WordList]:
    lists = []
    for path in sorted(lists_dir.glob("*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        expected = raw.get("expected_count")
        if expected is not None and (not isinstance(expected, int) or expected <= 0):
            raise SourceError(f"{path.name}: expected_count must be a positive integer, got {expected!r}")
        lists.append(
            Theni5WordList(
                path=path,
                year=int(raw["year"]),
                round=raw["round"],
                words=raw["words"],
                expected_count=expected,
            )
        )
    return lists


def _validate_entry(word: str, entry: dict) -> None:
    if not isinstance(word, str) or not word or word != word.strip():
        raise SourceError(f"Invalid word key {word!r}: must be non-empty stripped string")
    if set(entry) != {"categories"}:
        raise SourceError(f"{word}: expected only 'categories' key, got {sorted(entry)}")
    cats = entry["categories"]
    if (
        not isinstance(cats, list)
        or not cats
        or any(not isinstance(c, str) or not c or c != c.strip() for c in cats)
        or len(cats) != len(set(cats))
    ):
        raise SourceError(f"{word}: 'categories' must be a non-empty list of unique non-empty strings: {cats!r}")


def validate_list(wl: Theni5WordList, words: dict[str, dict]) -> None:
    seen: set[str] = set()
    for word in wl.words:
        if word not in words:
            raise SourceError(f"{wl.path.name}: unknown word '{word}'")
        if word in seen:
            raise SourceError(f"{wl.path.name}: duplicate word '{word}'")
        seen.add(word)
    if wl.expected_count is not None and len(wl.words) != wl.expected_count:
        raise SourceError(f"{wl.path.name}: expected {wl.expected_count} words, found {len(wl.words)}")


def build_rows(wl: Theni5WordList, words: dict[str, dict]) -> list[dict]:
    """Flattens a Theni 5 list into the row format consumed by the app."""
    return [
        {
            "id": idx,
            "word": word,
            "round": wl.round,
            "year": wl.year,
            "category": words[word]["categories"],
        }
        for idx, word in enumerate(wl.words, start=1)
    ]


def load_and_validate() -> tuple[dict[str, dict], list[Theni5WordList]]:
    words = load_words()
    lists = load_lists()
    keys = [(wl.year, wl.round) for wl in lists]
    if len(keys) != len(set(keys)):
        raise SourceError(f"Duplicate (year, round) across list files: {keys}")
    for wl in lists:
        validate_list(wl, words)
    return words, lists


def unused_words(words: dict[str, dict], lists: list[Theni5WordList]) -> list[str]:
    used = {w for wl in lists for w in wl.words}
    return sorted(set(words) - used)


def iter_tamil_strings(words: dict[str, dict]):
    """Yields every Tamil word in the Theni 5 bank."""
    yield from words.keys()
