# TamilTheni Architecture Document

**Version:** 3.0  
**Last Updated:** December 2026  
**Author:** Peoria Tamil School Development Team

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [System Overview](#system-overview)
3. [Architecture Diagram](#architecture-diagram)
4. [Frontend Architecture](#frontend-architecture)
5. [Data & Manifest Architecture](#data--manifest-architecture)
6. [Tamil Audio Architecture](#tamil-audio-architecture)
7. [Python Tooling Pipeline](#python-tooling-pipeline)
8. [Deployment & CI/CD Architecture](#deployment--cicd-architecture)
9. [Module Deep Dives](#module-deep-dives)
10. [Agentic Architecture](#agentic-architecture)
11. [Design System](#design-system)
12. [Development Workflow](#development-workflow)
13. [Security Considerations](#security-considerations)
14. [Future Considerations](#future-considerations)

---

## Executive Summary

TamilTheni is a Tamil language learning web application designed for the FETNA Tamil Theni Competition. It is a static multi-entry Progressive Web Application (PWA) hosted on GitHub Pages, featuring five learning modules (Theni 1, Theni 2, Theni 3 & 4, and Theni 5) built with **Preact + TypeScript + Vite**.

Key capabilities include:

- **Manifest-driven word list segregation** (`?list=<id>` URLs backed by internal `manifests/` JSON configs and per-round datasets) separating official published words (`master`) from school-specific or tie-breaker lists (`peoria`).
- **Studio-quality Tamil audio playback** powered by 4,019 pre-generated Google Cloud TTS (`ta-IN-Chirp3-HD-Aoede`) static MP3 clips addressed by deterministic content hashes, with zero API keys required in the browser.
- **Smarter Theni 2 cross-category word pairing** and client-side Gemini AI sentence construction.

### Key Architectural Decisions

| Decision                              | Rationale                                                                                           |
| ------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Vite + Preact + TypeScript**        | Lightweight declarative UI (~3 KB runtime), instant HMR, strict typing, fast builds                 |
| **Per-Round Datasets + Manifests**    | Public users fetch only published rounds (`174 KiB` PWA precache); custom lists load via `?list=`   |
| **Pre-Generated Content-Hashed MP3s** | Consistent natural Tamil pronunciation across Chrome, Safari, iOS, and Android with no exposed keys |
| **Workbox Runtime Caching**           | Lazy `CacheFirst` audio caching and `StaleWhileRevalidate` data/image caching for offline use       |
| **Python Tooling**                    | Offline scripts for dataset splitting, audio synthesis, image verification, and validation          |

---

## System Overview

```
┌───────────────────────────────────────────────────────────────────────────────────┐
│                                 TamilTheni System                                 │
├───────────────────────────────────────────────────────────────────────────────────┤
│                                                                                   │
│  ┌──────────────────────┐    ┌─────────────────────┐    ┌───────────────────────┐ │
│  │  Offline Pipelines   │───▶│  public/assets/     │───▶│  Vite + Workbox PWA   │ │
│  │  - build_datasets.py │    │  - data/manifests/  │    │  (tsc + vite build)   │ │
│  │  - generate_tamil_   │    │  - data/datasets/   │    │  -> docs/             │ │
│  │    audio.py          │    │  - audio/ta/*.mp3   │    └───────────┬───────────┘ │
│  │  - image scripts     │    │  - images/theni12/  │                │             │
│  └──────────────────────┘    └─────────────────────┘                ▼             │
│                                                         ┌───────────────────────┐ │
│  ┌──────────────────────┐                               │  GitHub Pages         │ │
│  │  Source Data (SSOT)  │──────────────────────────────▶│  (GitHub Actions)     │ │
│  │  src/data/*.json     │                               └───────────────────────┘ │
│  └──────────────────────┘                                                         │
│                                                                                   │
└───────────────────────────────────────────────────────────────────────────────────┘
```

---

## Architecture Diagram

### Application Layer

![Application Layer](diagrams/app_layer.png)

### Shared Infrastructure

![Shared Infrastructure](diagrams/shared_infra.png)

### Data Flow

![Data Flow](diagrams/data_flow.png)

---

## Frontend Architecture

### Directory Structure

```text
tamiltheni/
├── config/                    # Vite/Vitest, Playwright, and Prettier configs
├── public/                    # Static assets copied to docs/ at build time
│   └── assets/
│       ├── audio/ta/          # 4,278 pre-generated Chirp 3 HD Tamil MP3s + manifest.json
│       ├── data/
│       │   ├── manifests/     # Word-list manifests (master.json, peoria.json, ...)
│       │   └── datasets/      # Per-(Year, Round) JSON datasets + registry.json
│       ├── icons/             # PWA icons
│       └── images/theni12/    # Vocabulary images
├── scripts/
│   ├── audio/                 # Google Cloud TTS audition & static MP3 generator
│   ├── data/                  # Dataset splitting & validation utilities
│   └── images/                # Image fetch & verification tools
├── src/
│   ├── css/                   # Design tokens, shared styles, and module CSS
│   ├── data/                  # Master source JSON files (Single Source of Truth)
│   ├── js/
│   │   ├── agents/            # Client-side Gemini AI agents (BaseAgent, SentenceConstructorAgent)
│   │   ├── components/        # Preact UI (AppShell, Controls, SpeakButton, Theni1/2/34/5App)
│   │   ├── hooks/             # Reusable Preact hooks (useTheniModule, useSpeechRecognition)
│   │   ├── audio_manager.ts   # 3-tier Tamil/English audio playback engine
│   │   ├── data_loader.ts     # Manifest-scoped per-round dataset loader
│   │   ├── home.ts            # Home page manifest branding, link propagation, shortcuts
│   │   ├── manifest.ts        # `?list=` URL parsing, inheritance (`extends`), fallback
│   │   ├── pairing.ts         # Cross-category, non-duplicate Theni 2 pairing algorithm
│   │   └── ...                # layout.ts, timer.ts, utils.ts, pwa.ts, config.ts
│   └── types/                 # Shared TypeScript interfaces
├── html/                      # HTML entry points (theni1, theni2, theni34, theni5)
├── test/
│   ├── unit/js/               # Vitest unit tests (audio, manifest, pairing, timer, utils)
│   └── e2e/                   # Playwright E2E tests across all modules
├── index.html                 # Home portal entry point
└── docs/                      # Local production build output (gitignored; built & deployed by GitHub Actions)
```

### Component Architecture (Declarative Preact UI)

All four study modules and the shared shell run on **Preact + TypeScript**:

- **`AppShell.tsx`** (mounted by `layout.ts`): Renders the persistent top header (with manifest-driven title), collapsible Settings drawer (with active-list badge and "Switch to Official" link when a custom list is active), circular countdown timer shell, and global keyboard shortcut modal.
- **`Controls.tsx`**: Portals filter controls (Year-Round, Categories, Difficulty, Range, Level, Shuffle, Reset, Timer, Color, Audio, Voice, Gemini API key) into `#controlSettings`.
- **`useTheniModule.ts`**: Shared hook managing cascading filters, slide progression, reveal state, timer lifecycle, and keyboard shortcuts across modules.
- **`SpeakButton.tsx`**: Accessible pronunciation button with variant styling (`tamil`, `english`, `compact`), sound-wave playback animation, hover-to-reveal behavior on desktop, touch-friendly `44px` targets on coarse pointers, and full unmounting when `🔊 Audio` is disabled.
- **Module Views**: `Theni1App.tsx`, `Theni2App.tsx`, `Theni34App.tsx`, and `Theni5App.tsx`.

### Shared Modules

| Module              | Purpose                                                       | Key Exports                                          |
| ------------------- | ------------------------------------------------------------- | ---------------------------------------------------- |
| `manifest.ts`       | `?list=` resolution, validation, `extends` merging, URL utils | `loadManifest`, `withListParam`, `getDefaultListUrl` |
| `data_loader.ts`    | Manifest-scoped per-round dataset fetcher with caching        | `loadTheniWords`, `loadTheni5Words`                  |
| `audio_manager.ts`  | 3-tier Tamil/English pronunciation engine + state pub/sub     | `AudioManager`                                       |
| `pairing.ts`        | Cross-category, duplicate-free Theni 2 partner builder        | `buildPartnerMap`                                    |
| `layout.ts`         | Renders Preact `AppShell` and panel collapse bridge           | `Layout`                                             |
| `timer.ts`          | Circular countdown timer engine with alarm audio              | `Timer`                                              |
| `gemini_service.ts` | Gemini API client for Theni 2 sentence generation             | `GeminiService`                                      |
| `utils.ts`          | Array shuffle, progress helpers, and relative asset paths     | `Utils`                                              |

---

## Data & Manifest Architecture

### Master Source Data (`src/data/`)

Master source files remain the single source of truth for offline Python scripts:

- `src/data/theni14/`: Theni 1–4 vocabulary, stored once per word and referenced by year (one shared list serves Theni 1, 2, and 3 & 4):
    - `words.json`: word bank keyed by stable word id (`word_en`, `word_ta`, `image_word`, `sentence_en`, `sentence_ta`, `complexity`). Fields that changed between years (e.g. an updated official translation) are kept in `versions: [{"from": <year>, ...}]` for historical reference; `build_datasets.py` always resolves every list to the latest version.
    - `lists/<year>_<round>.json`: one file per official list — `year`, `round`, and ordered `categories` of `{category, category_ta, D1: [20 ids], D2: [20 ids]}`. Kept verbatim: category order, names, and word order exactly as published.
    - Loading, validation, and resolution live in `scripts/data/theni14_source.py` (see DR-001 in `REQUIREMENTS.md`).
- `src/data/theni5/`: Theni 5 vocabulary, stored once per Tamil word and referenced by year/round:
    - `words.json`: Tamil word bank keyed by word (`categories[]` — manual study-filter tags, unioned across rounds).
    - `lists/<year>_<round>.json`: one file per list — `year`, `round`, optional `expected_count`, and ordered `words[]`.
    - Loading and validation live in `scripts/data/theni5_source.py`.

### Per-Round Datasets (`public/assets/data/datasets/`)

`scripts/data/build_datasets.py` validates both `src/data/theni14/` and `src/data/theni5/` and generates individual `(Year, Round)` JSON files plus `registry.json` mapping `"Year - Round"` labels to ASCII-safe filenames. These files are generated output — never edit them by hand:

- **Theni 1–4 (`theni14`):** `2027 - முதன்மை` (800 words), `2026 - முதன்மை` (800 words), `2025 - சமன்முறிவு` (1,600 words)
- **Theni 5 (`theni5`):** `2027 / 2026 / 2025 / 2024 - முதன்மை` (250 words each), `2026 - சமன்முறிவு` (351 words), `2025 - சமன்முறிவு` (1,590 words)

### Word-List Manifests (`public/assets/data/manifests/`)

Each use case or school has a lightweight manifest JSON specifying its display branding and `Year - Round` lists per Theni level:

- **`master.json`** _(default — no query parameter)_: Exposes **only the active official `முதன்மை` round** (`800` words from `2027 - முதன்மை` for Theni 1–4, `250` words / `50` pages from `2027 - முதன்மை` for Theni 5) with neutral Tamil Theni branding.
- **`peoria.json`** _(loaded via `?list=peoria`)_: Uses `"extends": "master"` to inherit official rounds automatically while adding Peoria's previous official, tie-breaker, and custom rounds (`3,200` words for Theni 1–4, `2,941` words / `589` pages for Theni 5) and Peoria Tamil School branding.

#### URL Selection & Navigation Propagation

- Public URL: `https://amirdhagopal.github.io/tamiltheni/` → loads `master.json` (clean links with no query string).
- School/Custom URL: `https://amirdhagopal.github.io/tamiltheni/?list=peoria` → loads `peoria.json`, automatically propagates `?list=peoria` across all Home ↔ Module links and keyboard shortcuts (`1–5`, `H`, `Ctrl+1–5`), and displays a **Switch to Official** control.
- Safety: List IDs are strictly validated (`/^[a-z0-9_-]{1,40}$/`), cyclic `extends` chains are guarded, and missing or invalid lists fall back cleanly to `master.json`.

#### Adding a New School / Custom List

1. Add the source data with a distinct `year` and `round` — for Theni 1–4, a new `src/data/theni14/lists/<year>_<round>.json` (adding any new words to `words.json`); for Theni 5, a new `src/data/theni5/lists/<year>_<round>.json` (adding any new words to `words.json`) — then run `python3 scripts/data/build_datasets.py`.
2. Create `public/assets/data/manifests/<list-id>.json` (optionally with `"extends": "master"`).
3. Access immediately via `?list=<list-id>` (and run `scripts/audio/generate_tamil_audio.py --generate` to generate MP3s for any newly added Tamil words).

### Image Storage Strategy

- **Location:** `public/assets/images/theni12/`
- **Naming:** `{safe_word_en}.jpg` (e.g., `ear.jpg`), resolved relative to page depth via `Utils.getImagePath()`.
- **Fallback:** Placeholder graphic (`placehold.co`) on load error.

---

## Tamil Audio Architecture

### 3-Tier Playback Chain (`audio_manager.ts`)

1. **Pre-generated Static Tamil MP3s (Primary — Zero API Keys):**
    - All **4,019 unique Tamil words and sentences** across Theni 1–5 are pre-synthesized offline using **Google Cloud Text-to-Speech (`ta-IN-Chirp3-HD-Aoede` at `0.9x` speaking rate)** into `public/assets/audio/ta/<hash>.mp3` alongside `manifest.json`.
    - Both Python (`hash_tamil_text`) and TypeScript (`AudioManager.hashText`) compute an identical **64-bit dual FNV-1a hex hash** over cleaned UTF-8 Tamil text (`cleanTextForSpeech`), enabling automatic deduplication across years/modules, cross-platform URL safety, and zero 404 requests for uncached dynamic strings.
2. **Optional Live Google Cloud TTS (Secondary):**
    - If a user sets `GOOGLE_TTS_API_KEY` in browser `localStorage`, dynamic strings not in `manifest.json` (such as AI-generated Theni 2 sentences) synthesize on demand with `ta-IN-Chirp3-HD-Aoede` (Tamil) or `en-US-Neural2-F` (English) and cache Blob URLs in memory.
3. **Web Speech API (Fallback):**
    - Prioritizes Google → Natural/Neural/Online/Enhanced → exact locale voices, used for English words and as an offline fallback when a static clip isn't cached yet.

### Speaker Control UX

- **Audio OFF (`🔊 Audio` unchecked):** `<SpeakButton />` controls are completely unmounted from the DOM.
- **Desktop (`hover: hover` + `pointer: fine`):** Speaker icons stay hidden (`opacity: 0`) at rest so flashcards remain distraction-free, fading in smoothly on hover, keyboard `:focus-visible`, or active `.is-playing` playback. Symmetrical inline padding keeps words optically dead-center with zero horizontal shift.
- **Touchscreens (`hover: none` / `pointer: coarse`):** Displays a subtle `50%` opacity cue with `44px × 44px` touch targets that brighten to `100%` when tapped or playing.

---

## Python Tooling Pipeline

### Pipeline Overview

![Python Tooling Pipeline](diagrams/pipeline.png)

### Key Scripts

| Script                                      | Purpose                                                                                                                                         |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/data/build_datasets.py`            | Validates `src/data/` and generates per-`(Year, Round)` datasets and `registry.json`                                                            |
| `scripts/audio/generate_tamil_audio.py`     | Lists Google Tamil voices, builds local audition samples, and batch-generates static MP3s (reads `GOOGLE_TTS_API_KEY` from `.env.local` or env) |
| `scripts/images/download_theni12_images.py` | Fetches vocabulary images into `public/assets/images/theni12/`                                                                                  |
| `scripts/images/check_missing_images.py`    | Verifies image coverage against word lists                                                                                                      |
| `scripts/images/optimize_theni12_images.py` | Resizes/compresses vocabulary images (max 640px JPEG) and prunes orphaned files                                                                 |

---

## Deployment & CI/CD Architecture

### GitHub Pages & Workflows

- **Hosting:** Static bundle built from `publish` and deployed directly via GitHub Actions (`.github/workflows/deploy.yml` using `configure-pages`, `upload-pages-artifact`, and `deploy-pages`) without committing `docs/` to git.
- **CI (`.github/workflows/ci.yml`):** Runs on pushes/PRs to `main` and `publish` — checks Prettier formatting, ESLint, Vitest unit tests, and production build.
- **Pages Deployment (`.github/workflows/deploy.yml`):** Runs on pushes to `publish` (and manual `workflow_dispatch`) — builds the production bundle into `docs/`, verifies required artifacts (`index.html`, `sw.js`, `manifest.webmanifest`, and all `html/*.html` pages), and publishes via GitHub Pages.

### Build & PWA Caching (`config/vite.config.ts`)

1. **Development:** `npm run dev` (Vite HMR on `http://localhost:5173/`).
2. **Production:** `npm run build` runs `tsc`, `vite build --config config/vite.config.ts` (outputting to `docs/`), and a cross-platform Node `postbuild` script removing duplicate manifest links from `docs/html/*.html`.
3. **Workbox Strategy:**
    - **Precache:** Core shell/JS/CSS/HTML only (~`174 KiB`, excluding `assets/icons/`, `assets/audio/`, and `assets/data/`).
    - **Runtime Cache:** `CacheFirst` for `/assets/audio/` (`tamil-audio-cache-v2`, 2,500 entries, 60 days); `NetworkFirst` (3s timeout) for `assets/audio/ta/manifest.json` (`tamil-audio-manifest-v1`); `StaleWhileRevalidate` for `/assets/data/` (`tamil-data-cache-v1`, 50 entries, 30 days) and `/images/` (`images-cache-v4`, 1,000 entries, 30 days).

---

## Module Deep Dives

### Theni 2 Smarter Word Pairing (`pairing.ts`)

`buildPartnerMap(words)` constructs a balanced partner index mapping for dual-card slides using a 5-tier relaxation strategy:

1. Never pairs a word with itself or with a duplicate `word_en` (case-insensitive) / `word_ta` from another round.
2. Prefers cross-category pairs when multiple categories are active.
3. Draws from a shuffled pool without replacement before recycling and avoids repeating the previous slide's Card 2 partner.
4. Falls back gracefully for single-category or tiny filtered decks.

### Timer Module (`timer.ts`)

Configurable circular pie-chart countdown timer per module (Theni 1: 8s, Theni 2: 20s, Theni 3: 15s, Theni 4: 40s, Theni 5: 60s) with play/pause controls and completion alarm.

### AppShell & Layout (`AppShell.tsx`, `layout.ts`)

Provides unified navigation, auto-collapsing Settings drawer, manifest-aware title & `?list=` link propagation, and global keyboard shortcuts (`H`, `C`, `?`, `Esc`, `Ctrl+1..5`).

---

## Agentic Architecture

To provide intelligent sentence examples in Theni 2 without a backend, we use **Client-Side Micro-Agents** under `src/js/agents/`:

- **`BaseAgent`**: Abstract class handling Gemini API communication, error handling, and structured JSON parsing.
- **`SentenceConstructorAgent`**: Generates a Tamil sentence and English translation combining both displayed words, with caching and Tamil audio playback on the generated result.

---

## Design System

- **Tokens (`src/css/tokens.css`):** Centralized color palette (`--color-primary`, `--color-secondary`, `--color-accent`), typography (`Outfit` + `Hind Madurai` / `Noto Sans Tamil`), spacing, radii, and transitions.
- **Shared Styles (`src/css/style.css`):** Header, collapsible control panel, navigation island, circular timer, progress bar, focus-visible accessibility outlines, and `.speak-btn` variants/animations.
- **Module Styles (`src/css/theni1.css`, `theni2.css`, `theni34.css`, `theni5.css`):** Scoped card layouts and responsive breakpoints.

---

## Development Workflow

```bash
npm run dev            # Start Vite dev server (http://localhost:5173/)
npm run format:check   # Verify Prettier formatting
npm run lint           # Run ESLint across src/ and test/
npm run test -- --run  # Run Vitest unit tests (33 tests)
npm run build          # Type-check + Vite build -> docs/
npm run test:e2e       # Run Playwright E2E suite (23 tests)
npm run check-all      # Run the full local quality gate
```

---

## Security Considerations

- **Offline TTS Secrets:** `GOOGLE_TTS_API_KEY` is stored exclusively in gitignored `.env.local` (never prefixed with `VITE_`) and used only by offline Python scripts to generate static MP3s; no Google Cloud TTS key is ever bundled into `docs/`.
- **Optional Gemini API Key:** Theni 2's optional AI sentence generator accepts a user-supplied Gemini API key stored locally in their browser's `localStorage`.
- **Manifest Path Validation:** `?list=` query values are strictly validated against `/^[a-z0-9_-]{1,40}$/` to prevent path traversal.
- **Public Hosting Note:** Because GitHub Pages serves static files publicly, manifests segregate UX/data loading cleanly while any strictly confidential future competition lists should be hosted externally or on a private deployment.

---

## Future Considerations

1. **External Official Content Feed:** Aligning `master.json` / datasets with Tamil Theni's shared official content source.
2. **In-Browser Custom Pack Import:** Allowing teachers to upload local `.json`/`.csv` word lists into `IndexedDB` or load external manifest URLs.
3. **Optional Backend / Progress Tracking:** Cloud sync or multiplayer/Friends mode integration.

---

_This document is maintained alongside the codebase._
