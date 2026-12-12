# TamilTheni (தமிழ்த்தேனி)

A Tamil language learning Progressive Web Application (PWA) for the [FETNA Tamil Theni competition](https://tamiltheni.org/) developed by the Peoria Tamil School.

## 🌐 Live Site

- **Official / Public (`master` — published words only):** https://amirdhagopal.github.io/tamiltheni/
- **Peoria Tamil School (`peoria` — published + tie-breaker & custom lists):** https://amirdhagopal.github.io/tamiltheni/?list=peoria

## 📚 Features

The app includes study modules for five competition categories, with studio-quality pre-generated Tamil audio playback (`ta-IN-Chirp3-HD-Aoede`), offline PWA support, and manifest-driven word-list segregation (`?list=<id>`):

| Module          | Description                                                                           |
| --------------- | ------------------------------------------------------------------------------------- |
| **Theni 1**     | Tell the Tamil word for the picture shown (with voice validation and audio playback)  |
| **Theni 2**     | Form a sentence using cross-category paired pictures (with optional Gemini AI helper) |
| **Theni 3 & 4** | Translate English sentences to Tamil (with 15s / 40s level timers)                    |
| **Theni 5**     | Practice 5 Tamil words per page with year-round, category, color, and range filters   |

### Word Lists (`?list=<id>`)

Word datasets are split per Year–Round under `public/assets/data/datasets/` and selected via manifest files in `public/assets/data/manifests/`:

- `master.json` (default): Official published competition rounds.
- `peoria.json` (`?list=peoria`): Published rounds plus school-specific tie-breaker and custom word lists.

Any valid `?list=<id>` query parameter is preserved automatically across home-page links, header navigation, and keyboard shortcuts (`H`, `Ctrl+1..5`).

## ⌨️ Keyboard Shortcuts

The application supports global and module-level keyboard shortcuts for accessibility and fast classroom presentation:

| Key            | Action                                      |
| -------------- | ------------------------------------------- |
| **?**          | Show Keyboard Help Modal                    |
| **C**          | Toggle Control Panel                        |
| **Esc**        | Close Modal / Control Panel                 |
| **H**          | Go to Home Page                             |
| **1 - 5**      | Go to Theni 1–5 (Home Page)                 |
| **Ctrl + 1-5** | Go to Theni 1–5 (Module Pages)              |
| **← / →**      | Previous / Next Slide                       |
| **Space / ↵**  | Reveal / Next Slide                         |
| **Home / [**   | First Slide                                 |
| **End / ]**    | Last Slide                                  |
| **G**          | Generate Sentence with AI (Theni 2)         |
| **S**          | Toggle Shuffle Slides                       |
| **R**          | Reset Selection & Sequence                  |
| **T**          | Toggle Timer                                |
| **K**          | Toggle Year Color (Theni 5)                 |
| **1 / 2 / A**  | Filter D1 / D2 / All Difficulty (Theni 1–4) |

## 🚀 Running Locally

1. Install dependencies:

    ```bash
    npm install
    ```

2. Start a local development server:

    ```bash
    npm run dev
    ```

3. Open the provided localhost URL (usually http://localhost:5173/) in your browser, or http://localhost:5173/?list=peoria to preview the Peoria list.

## 📖 Documentation

| Document                                         | Description                                            |
| ------------------------------------------------ | ------------------------------------------------------ |
| [ARCHITECTURE.md](documentation/ARCHITECTURE.md) | System architecture, diagrams, and technical decisions |
| [REQUIREMENTS.md](documentation/REQUIREMENTS.md) | Business and technical requirements                    |

PDF exports (`documentation/ARCHITECTURE.pdf`, `documentation/REQUIREMENTS.pdf`) are kept alongside the Markdown sources.

## 📁 Project Structure

```text
├── config/                     # Vite, Playwright, and Prettier configs
├── public/
│   └── assets/
│       ├── audio/ta/           # Pre-generated Tamil MP3 clips + manifest.json
│       ├── data/
│       │   ├── datasets/       # Per-round JSON datasets + registry.json
│       │   └── manifests/      # List manifests (master.json, peoria.json)
│       └── icons/              # PWA icons
├── scripts/                    # Python utility scripts
│   ├── agents/                 # Conversion utilities
│   ├── audio/                  # Tamil TTS audio generation (generate_tamil_audio.py)
│   ├── data/                   # Dataset builder, augmentation, and validation
│   ├── images/                 # Image downloading, checking, and fixing
│   ├── pdf_parser/             # Source PDF parsing scripts
│   └── slide_builder/          # Slide generation utilities
├── src/                        # Source code (TypeScript / Preact / CSS)
│   ├── css/                    # Design tokens and module stylesheets
│   ├── data/                   # Master source JSON word lists
│   ├── js/
│   │   ├── agents/             # Client-side Gemini sentence agent
│   │   ├── components/         # Preact UI components (AppShell, Controls, Theni1-5)
│   │   ├── hooks/              # Shared hooks (useTheniModule, useSpeechRecognition)
│   │   ├── audio_manager.ts    # Static MP3 + Web Speech audio engine
│   │   ├── data_loader.ts      # Manifest-aware per-round dataset loader
│   │   ├── manifest.ts         # ?list= resolution and manifest validation
│   │   └── pairing.ts          # Theni 2 cross-category word pairing
│   └── types/                  # TypeScript interfaces
├── html/                       # Module entry pages (theni1, theni2, theni34, theni5)
├── test/
│   ├── e2e/                    # Playwright E2E test suites
│   └── unit/                   # Vitest unit tests
├── documentation/              # Architecture & requirements docs (Markdown + PDF)
├── docs/                       # Local production build output (gitignored; deployed via GitHub Actions)
├── index.html                  # Home page
├── tsconfig.json               # TypeScript config
└── package.json                # Dependencies and scripts
```

## 🛠️ Development

### Prerequisites

- Node.js 20+
- Python 3.10+ (only required when running data/image/audio Python scripts)
- Modern web browser

### NPM Scripts & Makefile

You can use standard `npm` commands or the provided `Makefile` for convenience.

| Task           | NPM Command         | Make Command    | Description                                        |
| -------------- | ------------------- | --------------- | -------------------------------------------------- |
| **Install**    | `npm install`       | `make install`  | Install dependencies                               |
| **Dev Server** | `npm run dev`       | `make dev`      | Start local Vite development server                |
| **Build**      | `npm run build`     | `make build`    | Type-check and build production bundle to `docs/`  |
| **Unit Tests** | `npm test`          | `make test`     | Run unit tests with Vitest                         |
| **E2E Tests**  | `npm run test:e2e`  | `make test-e2e` | Run Playwright E2E tests                           |
| **Lint**       | `npm run lint`      | `make lint`     | Run ESLint                                         |
| **Format**     | `npm run format`    | `make format`   | Format source, test, and documentation files       |
| **Check All**  | `npm run check-all` | `make check`    | Run format check, lint, unit tests, build, and E2E |

### Data, Audio & Image Scripts (Python)

| Task                        | Command                                         | Description                                                       |
| --------------------------- | ----------------------------------------------- | ----------------------------------------------------------------- |
| **Build Manifest Datasets** | `python3 scripts/data/build_datasets.py`        | Validate `src/data/` & generate per-round files + `registry.json` |
| **Generate Tamil Audio**    | `python3 scripts/audio/generate_tamil_audio.py` | Generate missing Tamil MP3 clips using `GOOGLE_TTS_API_KEY`       |
| **Download Missing Images** | `make download-images`                          | Download missing images for Theni 1 & 2                           |
| **Check Missing Images**    | `make check-images`                             | Verify all required word images exist                             |
| **Fix Bad Images**          | `make fix-images`                               | Convert/validate downloaded images                                |
| **Optimize Images**         | `make optimize-images`                          | Resize/compress images and prune orphaned files                   |

> **Note:** Audio generation reads `GOOGLE_TTS_API_KEY` from `.env.local` (gitignored). No API keys are bundled into the frontend.

## 📄 License

This project is licensed under the **Creative Commons Attribution 4.0 International (CC BY 4.0)** license.

You are free to:

- **Share** — copy and redistribute the material in any medium or format
- **Adapt** — remix, transform, and build upon the material for any purpose, even commercially.

Under the following terms:

- **Attribution** — You must give appropriate credit, provide a link to the license, and indicate if changes were made.

[![CC BY 4.0][cc-by-image]][cc-by]

[cc-by]: http://creativecommons.org/licenses/by/4.0/
[cc-by-image]: https://i.creativecommons.org/l/by/4.0/88x31.png

© 2026 Peoria Tamil School.
