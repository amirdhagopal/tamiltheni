# TamilTheni Product Requirements Document

**Version:** 2.0  
**Last Updated:** December 2026  
**Status:** Active Development

---

## Table of Contents

1. [Product Overview](#product-overview)
2. [Business Requirements](#business-requirements)
3. [Functional Requirements](#functional-requirements)
4. [Technical Requirements](#technical-requirements)
5. [Non-Functional Requirements](#non-functional-requirements)
6. [Module-Specific Requirements](#module-specific-requirements)
7. [Data Requirements](#data-requirements)
8. [Workflow & Automation Requirements](#workflow--automation-requirements)
9. [Quality Assurance Requirements](#quality-assurance-requirements)
10. [Deployment Requirements](#deployment-requirements)

---

## Product Overview

### Purpose

TamilTheni is a Tamil language learning web application designed to help students prepare for the **FETNA Tamil Theni Competition** (https://tamiltheni.org/). The application provides interactive study modules covering vocabulary, sentence construction, translation, and word discovery skills—complete with studio-quality Tamil pronunciation so students can practice independently.

### Target Audience

- Tamil school students (primarily in the USA)
- Competition participants for FETNA Tamil Theni 2026
- Tamil language learners and teachers

### Stakeholders

- Peoria Tamil School (Development Team)
- FETNA / Tamil Theni Team (Competition organizer)
- Students, Parents, and Tamil Schools

---

## Business Requirements

### BR-001: Competition Alignment

The application must align with the official FETNA Tamil Theni competition format and word lists.

| Attribute | Value           |
| --------- | --------------- |
| Priority  | Critical        |
| Status    | [x] Implemented |

### BR-002: Free and Accessible

The application must be freely accessible to all Tamil school students without requiring registration, login, or payment.

| Attribute      | Value                |
| -------------- | -------------------- |
| Priority       | Critical             |
| Status         | [x] Implemented      |
| Implementation | GitHub Pages hosting |

### BR-003: Five Competition Modules

The application must support all five categories of the Tamil Theni competition.

| Module      | Competition Format          | Description                                             |
| ----------- | --------------------------- | ------------------------------------------------------- |
| Theni 1     | Picture → Tamil Word        | Identify the Tamil word for a displayed picture         |
| Theni 2     | Picture Pair → Sentence     | Form a Tamil sentence using two displayed pictures      |
| Theni 3 & 4 | English → Tamil Translation | Translate English sentences to Tamil                    |
| Theni 5     | 5-Word Rapid Grid           | Read/discover Tamil words across 5-card paginated grids |

| Attribute | Value           |
| --------- | --------------- |
| Priority  | Critical        |
| Status    | [x] Implemented |

### BR-004: Difficulty Levels

The application must support two difficulty levels matching the competition structure.

| Level | Description                                 |
| ----- | ------------------------------------------- |
| D1    | Easier words, suitable for younger students |
| D2    | Advanced words, for older students          |

| Attribute | Value           |
| --------- | --------------- |
| Priority  | High            |
| Status    | [x] Implemented |

### BR-005: Category & Year-Round Filtering

Users must be able to filter content by word categories (Body Parts, Food, Animals, etc.) as well as Year-Round combinations.

| Attribute | Value           |
| --------- | --------------- |
| Priority  | High            |
| Status    | [x] Implemented |

### BR-006: Progressive Web App (PWA)

The application should be installable on mobile/tablet devices and work offline with lightweight initial downloads and lazy audio/data caching.

| Attribute | Value           |
| --------- | --------------- |
| Priority  | Medium          |
| Status    | [x] Implemented |

### BR-007: Public vs. School Word-List Segregation

The public default view must show **only officially published Tamil Theni words** with neutral branding, while schools (such as Peoria Tamil School) and future communities can activate customized word lists (including tie-breakers or school-specific rounds) via configuration without maintaining separate app builds.

| Attribute      | Value                                                                      |
| -------------- | -------------------------------------------------------------------------- |
| Priority       | High                                                                       |
| Status         | [x] Implemented                                                            |
| Implementation | `?list=<id>` URL parameter backed by `public/assets/data/manifests/*.json` |

---

## Functional Requirements

### FR-001: Navigation System

- [x] First/Previous/Next/Last navigation buttons (standardized SVG icons)
- [x] Keyboard navigation (Arrow keys, Space/Enter, Home/`[`, End/`]`, `H`, `Ctrl+1..5`)
- [x] Progress counter showing current position (`.slide-counter`)
- [x] Universal Slide Interaction: Clicking anywhere on the slide triggers the "Next" action (Reveal first, then Advance), excluding interactive controls (`.speak-btn`, `.navigation`, `.control-panel`, `.mic-button-inline`)
- [x] Progress bar visualization
- [x] Differentiable "Reveal" state for action buttons (gradient accent + icon)

### FR-002: Timer Functionality

- [x] Configurable countdown timer per module
- [x] Visual timer display (circular pie-chart style)
- [x] Timer toggle checkbox in settings (`#showTimer`)
- [x] Automatic restart on slide/page change
- [x] Alarm sound on timer completion

| Module  | Default Timer Duration |
| ------- | ---------------------- |
| Theni 1 | 8 seconds              |
| Theni 2 | 20 seconds             |
| Theni 3 | 15 seconds             |
| Theni 4 | 40 seconds             |
| Theni 5 | 60 seconds             |

### FR-003: Tamil & English Audio Playback

- [x] Pre-generated studio-quality Tamil pronunciation across **all four modules** (`ta-IN-Chirp3-HD-Aoede`, `0.9x` speaking rate) requiring zero API keys in the browser
- [x] Auto-pronounce English on display and Tamil on reveal (Theni 1, 2, 3 & 4); sequential dual-word playback in Theni 2; tap-to-pronounce on Theni 5 cards
- [x] Clean, accessible `<SpeakButton />` controls:
    - [x] Completely removed from the DOM when `🔊 Audio` is disabled
    - [x] Hover-to-reveal on desktop (visible only on hover, keyboard `:focus-visible`, or active `.is-playing` playback) with symmetrical optical centering
    - [x] Subtle low-opacity cue and `44px` touch targets on touchscreens
    - [x] Respects `prefers-reduced-motion`
- [x] Audio toggle checkbox (`#audioToggle`) in Settings across all modules (Theni 1, 2, 3 & 4, and 5)
- [x] Browser autoplay policy compliance (`setupAudioUnlock` + silent handling of `not-allowed`)
- [x] Optional live Google Cloud TTS fallback (for dynamic AI-generated sentences) and prioritized Web Speech API fallback
- [x] Speech recognition for Tamil voice validation (Theni 1)

### FR-004: Shuffle and Reset

- [x] Shuffle button to randomize slide order
- [x] Reset button to restore original filters and sequence

### FR-005: Control Panel

- [x] Collapsible settings panel
- [x] Settings Auto-Collapse: Clicking anywhere outside the panel (including slide area or navigation) collapses the panel if open
- [x] Dropdown Auto-Close: Clicking anywhere within the panel outside an open dropdown closes it
- [x] Year-Round combined filter dropdown and Category selection dropdown
- [x] Difficulty filter buttons (All / D1 Only / D2 Only)
- [x] Timer, Color (Theni 5), Audio, and Voice (Theni 1) toggles
- [x] Active Word List banner and **Switch to Official** link shown only when a non-master list (`?list=<id>`) is active

### FR-006: Reveal Mechanism

- [x] Hidden Tamil answer revealed on click/tap/Space/Enter (Theni 1, 2, 3 & 4)
- [x] Synchronized Tamil audio playback on reveal when Audio is enabled

### FR-007: Word-List Manifest Selection (`?list=`)

- [x] Default visit (`/`) loads `master.json` (officially published lists only, neutral branding)
- [x] Custom list visit (`/?list=peoria`) loads `peoria.json`, inherits `master` via `extends`, displays school branding, and includes configured tie-breaker/custom lists
- [x] Automatic `?list=` propagation across Home ↔ Module links and keyboard shortcuts
- [x] Strict ID validation and safe fallback to `master` when an unknown or malformed list ID is supplied

---

## Technical Requirements

### TR-001: Build System

- [x] Vite as the build tool (`config/vite.config.ts`)
- [x] TypeScript + Preact for all application logic and UI components
- [x] Hot Module Replacement (HMR) in development
- [x] Minified production builds outputting to `docs/` with cross-platform Node `postbuild`

### TR-002: Modular TypeScript Architecture

- [x] Strong typing for all data interfaces (`src/types/index.ts`)
- [x] Shared modules (`manifest.ts`, `data_loader.ts`, `audio_manager.ts`, `pairing.ts`, `timer.ts`, `utils.ts`, `layout.ts`, `config.ts`)
- [x] Declarative Preact shell and components (`AppShell.tsx`, `Controls.tsx`, `SpeakButton.tsx`, `Theni1/2/34/5App.tsx`)

### TR-003: CSS Architecture

- [x] Design tokens in `src/css/tokens.css`
- [x] Shared styles and speaker control variants in `src/css/style.css`
- [x] Module-specific CSS files (`theni1.css`, `theni2.css`, `theni34.css`, `theni5.css`)
- [x] Responsive design for desktop, tablet, and mobile

### TR-004: Data & Manifest Format

- [x] Source data in `src/data/`: Theni 1–4 (`theni14/words.json`, `theni14/lists/*.json`) and Theni 5 (`theni5/words.json`, `theni5/lists/*.json`)
- [x] Per-`(Year, Round)` dataset files and `registry.json` in `public/assets/data/datasets/`
- [x] Per-use-case manifests in `public/assets/data/manifests/` (`master.json`, `peoria.json`)

### TR-005: Image & Audio Asset Handling

- [x] Local vocabulary images in `public/assets/images/theni12/{safe_word_en}.jpg` with placeholder fallback
- [x] Pre-generated content-hashed Tamil MP3s in `public/assets/audio/ta/{64bit-fnv1a-hash}.mp3` with `manifest.json`
- [x] Offline runtime caching via Workbox (`CacheFirst` for audio, `StaleWhileRevalidate` for data & images)

### TR-006: Browser Compatibility

- [x] Modern desktop browsers (Chrome, Firefox, Safari, Edge)
- [x] Mobile & tablet browsers (iOS Safari, Chrome Mobile)
- [x] Native HTML5 `<audio>` playback with Web Speech API fallback

### TR-007: Code Quality

- [x] ESLint (`npm run lint`) with zero errors and warnings
- [x] Prettier (`npm run format:check`) across `src/`, `test/`, and `documentation/`
- [x] TypeScript strict checking via `tsc`

### TR-008: Cache Management

- [x] Vite content-hashed asset filenames
- [x] Lightweight PWA precache (~`174 KiB`) plus lazy Workbox runtime caches

---

## Non-Functional Requirements

### NFR-001: Performance

| Metric               | Target                               |
| -------------------- | ------------------------------------ |
| Initial PWA precache | < 250 KiB (`174 KiB` achieved)       |
| Initial page load    | < 3 seconds                          |
| Slide navigation     | < 100ms                              |
| Audio clip size      | ~4–10 KB per MP3 (instant lazy load) |
| Production build     | < 10 seconds (~3.5s achieved)        |

### NFR-002: Accessibility

- [x] Full keyboard navigation support (including non-advancing Space/Enter on focused speaker buttons)
- [x] Disambiguated `aria-label`, `aria-pressed`, `aria-hidden`, and `lang="ta"` markup
- [x] High-contrast icons/text and `:focus-visible` outlines
- [x] `44px × 44px` touch targets on coarse pointers and `prefers-reduced-motion` support

### NFR-003: Reliability

- [x] Graceful degradation on network/audio/manifest failures (manifest fallback to `master`, audio fallback to Web Speech)
- [x] Placeholder fallback for missing images
- [x] Clean console output without autoplay error noise

### NFR-004: Maintainability

- [x] Modular Preact components and shared hooks
- [x] Separated concerns (HTML / CSS / TS / Data / Manifests / Audio)
- [x] Maintained technical docs (`ARCHITECTURE.md`, `REQUIREMENTS.md`)
- [x] Deterministic offline scripts for datasets and audio

### NFR-005: Scalability

- [x] Supports 2,400+ Theni 1–4 entries and 2,900+ Theni 5 entries across multiple years/rounds
- [x] Easy addition of new years, rounds, categories, and school manifests without code changes
- [x] Resumable, incremental MP3 generator (only synthesizes newly added Tamil strings)

---

## Module-Specific Requirements

### Theni 1: Picture to Tamil Word

#### T1-001: Display Requirements

- [x] Single word card per slide with prominent image, English word, and revealed Tamil word
- [x] Category (English + Tamil) and difficulty badges
- [x] Guaranteed vertical visibility above navigation bar on compact viewports (`1024×700`)

#### T1-002: Audio & Voice Requirements

- [x] Auto-pronounce English on slide display and Tamil (`Aoede` MP3) on reveal
- [x] Hover-to-reveal inline speaker buttons beside English and Tamil words (hidden when Audio is off)
- [x] Optional speech recognition validation (`🎤 Voice`)

### Theni 2: Sentence Building with Pictures

#### T2-001: Display & Smarter Pairing Requirements

- [x] Dual-card layout (two words side-by-side) with images, English, and revealed Tamil
- [x] Distinct word enforcement (`word_en` case-insensitive and `word_ta` never collide across rounds)
- [x] Cross-category pairing preference when multiple categories are selected
- [x] Balanced shuffled pool without replacement and no consecutive Card 2 partner repeats

#### T2-002: Audio & AI Sentence Generation

- [x] Sequential dual-word pronunciation (English pair on load, Tamil pair on reveal) + per-card hover speaker buttons
- [x] Gemini AI integration for generating Tamil example sentences + English translation
- [x] Tamil audio speaker button on the AI-generated sentence output

### Theni 3 & 4: Translation Practice

#### T34-001: Display & Audio Requirements

- [x] English sentence prominently displayed; Tamil translation hidden until reveal
- [x] Level toggle between Theni 3 (15s timer) and Theni 4 (40s timer)
- [x] `🔊 Audio` toggle in Settings; auto-pronounces English sentence on display and full Tamil sentence (`Aoede` MP3) on reveal
- [x] Hover-to-reveal speaker buttons beside both sentences with centered layout

### Theni 5: Rapid 5-Word Grid

#### T5-001: Display & Filtering Requirements

- [x] 5-card paginated grid with year color-coding toggle (`Color`)
- [x] Virtual serial range selector (`Range: start to end`) and Year-Round / Category filters
- [x] Single-line fit for long compound Tamil words (e.g., _மூச்சுக்குழாய்_)

#### T5-002: Audio & Timer Requirements

- [x] 60-second default circular timer
- [x] `🔊 Audio` toggle in Settings
- [x] Hover-to-reveal corner speaker button on each card plus click-on-card pronunciation (when Settings drawer is closed)

---

## Data Requirements

### DR-001: Theni 1–4 Word Data

**Source (`src/data/theni14/`)** — each word is stored once and referenced by the official lists:

- `words.json`: word bank keyed by stable word id (slug of `word_en`, suffixed with the category when two words share an English spelling, e.g. `nail-polish`, `back-opposites`). Fields that never change sit at the top level; fields that differ between years live in `versions` (`{"from": <year>, ...}`) to preserve historical values for reference, while generated datasets always use the latest version.
- `lists/<year>_<round>.json`: one file per official list — `year`, `round`, and an ordered `categories` array of `{category, category_ta, D1: [20 ids], D2: [20 ids]}`. Lists are verbatim: category order, category names, and word order are kept exactly as published (typos included).

`build_datasets.py` validates the source (exactly 20 words per D1/D2, known ids, valid `versions` entries) and fails without writing output if anything is wrong.

**Generated row (`public/assets/data/datasets/theni14_*.json`)** — what the app reads:

```json
{
    "id": "number (unique across all Theni 1–4 datasets, numbered newest list first)",
    "year": "number (e.g. 2026)",
    "round": "string (e.g. முதன்மை, சமன்முறிவு)",
    "category": "string (English)",
    "category_ta": "string (Tamil)",
    "difficulty": "D1 | D2",
    "word_en": "string",
    "word_ta": "string",
    "image_word": "string (filename base)",
    "sentence_en": "string (HTML with <b> tags)",
    "sentence_ta": "string (HTML with <b> tags)",
    "complexity": "number (1-3)"
}
```

### DR-001b: Theni 5 Word Data

**Source (`src/data/theni5/`)** — each Tamil word is stored once and referenced by per-round lists:

- `words.json`: Tamil word bank keyed by word (`categories[]`, manual study-filter tags unioned across rounds).
- `lists/<year>_<round>.json`: one file per list — `year`, `round`, optional `expected_count` (`250` on official `முதன்மை` lists), and ordered `words[]`. Row `id` (`1..N`) is generated from list order during `build_datasets.py`.

### DR-002: Data Volume (Current)

| Dataset / Scope                    | Count                                                  |
| ---------------------------------- | ------------------------------------------------------ |
| `master` (Official) — Theni 1–4    | 800 words (`2027 - முதன்மை`)                           |
| `master` (Official) — Theni 5      | 250 words (`2027 - முதன்மை`)                           |
| `peoria` (Full School) — Theni 1–4 | 3,200 words (+ `2026 - முதன்மை`, `2025 - சமன்முறிவு`)  |
| `peoria` (Full School) — Theni 5   | 2,941 words (+ previous official & tie-breaker rounds) |
| Categories                         | 20+                                                    |
| Pre-generated Tamil MP3 clips      | 4,278 (`ta-IN-Chirp3-HD-Aoede`)                        |

### DR-003: Manifest Schema (`public/assets/data/manifests/*.json`)

```json
{
    "id": "string (lowercase alphanumeric, - or _)",
    "label": "string (display name shown in UI badge)",
    "title": "string (app header title)",
    "subtitle": "string (home page subtitle)",
    "extends": "string (optional parent manifest id, e.g. master)",
    "levels": {
        "theni1": ["Year - Round"],
        "theni2": ["Year - Round"],
        "theni34": ["Year - Round"],
        "theni5": ["Year - Round"]
    }
}
```

---

## Workflow & Automation Requirements

### WA-001: Image Verification Pipeline

- [x] Scripts to check missing images and verify/download vocabulary assets (`scripts/images/`)

### WA-002: Data & Audio Processing Pipeline

- [x] Dataset splitter (`scripts/data/build_datasets.py`) producing per-round JSONs + `registry.json`
- [x] Validation scripts (`scripts/data/validate_and_fix.py`)
- [x] Resumable Google Cloud TTS audio generator & voice audition script (`scripts/audio/generate_tamil_audio.py`)

### WA-003: Development Workflow

- [x] `npm run dev` — Development server with HMR
- [x] `npm run build` — Type-check + Vite build + cross-platform `postbuild`
- [x] `npm run preview` — Preview production build
- [x] `npm run lint` — ESLint checks
- [x] `npm run format` / `npm run format:check` — Prettier formatting
- [x] `npm run test -- --run` — Vitest unit test suite
- [x] `npm run test:e2e` — Playwright end-to-end suite
- [x] `npm run check-all` — Complete local verification gate

---

## Quality Assurance Requirements

### QA-001: Unit Testing (Vitest — 33 Tests)

- [x] `test/unit/js/audio_manager.test.ts` — Cleaning, voice priority, pub/sub, toggle-off, sequences, Google TTS, hash parity, static MP3 playback & fallback
- [x] `test/unit/js/manifest.test.ts` — URL parsing, ID validation, `?list=` propagation, `extends` inheritance, cycle guard, fallback, manifest-scoped data loading
- [x] `test/unit/js/pairing.test.ts` — Duplicate prevention across rounds, cross-category preference, balanced coverage
- [x] `test/unit/js/timer.test.ts` — Initialization, duration updates, countdown ticks
- [x] `test/unit/js/utils.test.ts` — Array shuffle and progress updates

### QA-002: End-to-End Testing (Playwright — 23 Tests)

- [x] `test/e2e/global_navigation.spec.ts` — Home links and core flows across Theni 1, 2, 3 & 4, and 5
- [x] `test/e2e/manifest_lists.spec.ts` — `master` default vs `?list=peoria` branding, link propagation, word counts, reset, and unknown list fallback
- [x] `test/e2e/theni1_visibility.spec.ts` — Compact viewport (`1024×700`) layout & image bounds
- [x] `test/e2e/theni2_timer_audio.spec.ts` — Timer toggles, restart, and audio playback triggers
- [x] `test/e2e/theni5_range_behavior.spec.ts` — Range pagination, panel auto-collapse, jump & keyboard bounds
- [x] `test/e2e/ui_refinements.spec.ts` — Settings auto-collapse, dropdown close, dual card integrity, click-to-next

---

## Deployment Requirements

### DP-001: Hosting & CI/CD

- [x] GitHub Pages deployment via GitHub Actions (`.github/workflows/deploy.yml`) from `publish` without committing `docs/`
- [x] Automated CI workflow (`.github/workflows/ci.yml`) running lint, format, unit tests, and build
- [x] HTTPS enabled via GitHub Pages

### DP-002: Build Artifacts

- [x] Output to gitignored `docs/` folder during local/CI builds
- [x] Minified JavaScript & CSS bundles
- [x] Uploaded static assets (optimized images, audio MP3 library, manifests, per-round datasets)

### DP-003: Branching Strategy

| Branch    | Purpose                                                              |
| --------- | -------------------------------------------------------------------- |
| `main`    | Development branch                                                   |
| `publish` | Production release branch triggering GitHub Actions Pages deployment |

---

## Change Log

| Date     | Version | Changes                                                                                                                                                                             |
| -------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Jan 2026 | 1.0     | Initial requirements document created                                                                                                                                               |
| Dec 2026 | 2.0     | Added Preact architecture, static Google Chirp 3 HD Tamil audio, hover-reveal speaker UI, smarter Theni 2 pairing, `?list=` manifests, CI/CD, and expanded Vitest/Playwright suites |

---

_This document is maintained alongside the codebase and should be updated as requirements evolve._
