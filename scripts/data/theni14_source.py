"""
Theni 1–4 source data: a shared word bank plus one official list per (year, round).

Layout (under src/data/theni14/):

    words.json
        { "<word-id>": {
              "word_en": ..., "word_ta": ..., "image_word": ...,
              "sentence_en": ..., "sentence_ta": ..., "complexity": ...,
              "versions": [                          # optional
                  {"from": 2025, "word_ta": "..."},
                  {"from": 2026, "word_ta": "..."}
              ]
          }, ... }

        Top-level fields never change across years. Fields that differ between
        years live only in `versions`; every version carries the same set of fields
        and preserves historical values per year for reference. Dataset builds
        always resolve to the latest version so students study current competition
        vocabulary.

    lists/<year>_<round-slug>.json
        { "year": 2026, "round": "முதன்மை",
          "categories": [
              {"category": "Body Parts", "category_ta": "உடல் பகுதிகள்",
               "D1": [20 word ids], "D2": [20 word ids]},
              ...
          ] }

        Lists are official and verbatim: category order, category names and word
        order within D1/D2 are reproduced exactly as published.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
THENI14_DIR = ROOT_DIR / "src" / "data" / "theni14"
WORDS_PATH = THENI14_DIR / "words.json"
LISTS_DIR = THENI14_DIR / "lists"

WORD_FIELDS = ("word_en", "word_ta", "image_word", "sentence_en", "sentence_ta", "complexity")
DIFFICULTIES = ("D1", "D2")
WORDS_PER_DIFFICULTY = 20

# Ordering of rounds within a year (used for deterministic row numbering).
ROUND_ORDER = ("முதன்மை", "சமன்முறிவு", "சமன்முறிவு1", "சமன்முறிவு2")


class SourceError(ValueError):
    pass


@dataclass(frozen=True)
class WordList:
    path: Path
    year: int
    round: str
    categories: list[dict]


def load_words(path: Path = WORDS_PATH) -> dict[str, dict]:
    words = json.loads(path.read_text(encoding="utf-8"))
    for word_id, entry in words.items():
        _validate_entry(word_id, entry)
    return words


def load_lists(lists_dir: Path = LISTS_DIR) -> list[WordList]:
    lists = []
    for path in sorted(lists_dir.glob("*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        lists.append(WordList(path=path, year=int(raw["year"]), round=raw["round"], categories=raw["categories"]))
    return lists


def _validate_entry(word_id: str, entry: dict) -> None:
    versions = entry.get("versions", [])
    top = set(entry) - {"versions"}
    unknown = top - set(WORD_FIELDS)
    if unknown:
        raise SourceError(f"{word_id}: unknown fields {sorted(unknown)}")
    if not versions:
        missing = set(WORD_FIELDS) - top
        if missing:
            raise SourceError(f"{word_id}: missing fields {sorted(missing)}")
        return

    varying = set(versions[0]) - {"from"}
    years = [v.get("from") for v in versions]
    if any(not isinstance(y, int) for y in years) or years != sorted(set(years)):
        raise SourceError(f"{word_id}: version 'from' years must be unique, ascending integers: {years}")
    for v in versions:
        if set(v) - {"from"} != varying:
            raise SourceError(f"{word_id}: every version must carry the same fields ({sorted(varying)})")
    if varying & top:
        raise SourceError(f"{word_id}: fields {sorted(varying & top)} appear both at top level and in versions")
    if top | varying != set(WORD_FIELDS):
        raise SourceError(f"{word_id}: missing fields {sorted(set(WORD_FIELDS) - top - varying)}")


def resolve(word_id: str, entry: dict, year: int | None = None) -> dict:
    """Returns the word's fields (latest version by default, or as of `year` if specified)."""
    resolved = {k: v for k, v in entry.items() if k != "versions"}
    versions = entry.get("versions")
    if versions:
        if year is None:
            chosen = versions[-1]
        else:
            applicable = [v for v in versions if v["from"] <= year]
            if not applicable:
                raise SourceError(f"{word_id}: no version in effect for {year} (earliest is {versions[0]['from']})")
            chosen = applicable[-1]
        resolved.update({k: v for k, v in chosen.items() if k != "from"})
    return {f: resolved[f] for f in WORD_FIELDS}


def validate_list(wl: WordList, words: dict[str, dict]) -> None:
    seen_categories = set()
    for block in wl.categories:
        name = block.get("category")
        where = f"{wl.path.name} / {name}"
        if name in seen_categories:
            raise SourceError(f"{where}: category listed twice")
        seen_categories.add(name)
        if set(block) != {"category", "category_ta", *DIFFICULTIES}:
            raise SourceError(f"{where}: expected keys category, category_ta, D1, D2; got {sorted(block)}")
        for diff in DIFFICULTIES:
            ids = block[diff]
            if len(ids) != WORDS_PER_DIFFICULTY:
                raise SourceError(f"{where} {diff}: expected {WORDS_PER_DIFFICULTY} words, found {len(ids)}")
            for word_id in ids:
                if word_id not in words:
                    raise SourceError(f"{where} {diff}: unknown word id '{word_id}'")
                resolve(word_id, words[word_id])


def sort_lists_for_numbering(lists: list[WordList]) -> list[WordList]:
    """Newest year first, then official round order — matches historical row ids."""

    def round_rank(name: str) -> int:
        return ROUND_ORDER.index(name) if name in ROUND_ORDER else len(ROUND_ORDER)

    return sorted(lists, key=lambda wl: (-wl.year, round_rank(wl.round), wl.round))


def build_rows(wl: WordList, words: dict[str, dict], start_id: int) -> list[dict]:
    """Flattens a list into the row format consumed by the app."""
    rows = []
    next_id = start_id
    for block in wl.categories:
        for diff in DIFFICULTIES:
            for word_id in block[diff]:
                fields = resolve(word_id, words[word_id])
                rows.append(
                    {
                        "id": next_id,
                        "category": block["category"],
                        "category_ta": block["category_ta"],
                        "difficulty": diff,
                        **fields,
                        "year": wl.year,
                        "round": wl.round,
                    }
                )
                next_id += 1
    return rows


def load_and_validate() -> tuple[dict[str, dict], list[WordList]]:
    words = load_words()
    lists = load_lists()
    keys = [(wl.year, wl.round) for wl in lists]
    if len(keys) != len(set(keys)):
        raise SourceError(f"Duplicate (year, round) across list files: {keys}")
    for wl in lists:
        validate_list(wl, words)
    return words, lists


def unused_word_ids(words: dict[str, dict], lists: list[WordList]) -> list[str]:
    used = {wid for wl in lists for block in wl.categories for d in DIFFICULTIES for wid in block[d]}
    return sorted(set(words) - used)


def iter_tamil_strings(words: dict[str, dict], include_history: bool = False):
    """Yields Tamil words/sentences in the bank (latest resolved version by default)."""
    if include_history:
        for entry in words.values():
            for source in [entry, *entry.get("versions", [])]:
                for field in ("word_ta", "sentence_ta"):
                    if field in source and source[field]:
                        yield source[field]
        return

    for word_id, entry in words.items():
        resolved = resolve(word_id, entry)
        for field in ("word_ta", "sentence_ta"):
            if resolved[field]:
                yield resolved[field]
