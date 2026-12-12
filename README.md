# StoryVault

Chromium extension (Manifest V3) for viewing and saving Instagram stories anonymously using your existing browser session.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-111827?style=flat-square)
![Chromium 111+](https://img.shields.io/badge/Chromium-111%2B-111827?style=flat-square)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-111827?style=flat-square)](./LICENSE)

## Overview

- Blocks Instagram REST and GraphQL `seen` requests from both the page context and `declarativeNetRequest`, with a per-session counter of blocked views.
- Downloads active stories and highlights at the highest available resolution from public accounts and followed private accounts. Single-item saves open the browser's Save As dialog using flat filenames (`{user}_{date}_{id}.{ext}`); full-tray downloads run with a concurrency limit of 3.
- Includes an optional toggle to pause a story before it advances to the next slide.
- Runs entirely in the browser with no external backend, telemetry, or runtime dependencies.

## Quick Start

Requires Node.js 20+ and a Chromium browser (Chrome, Brave, or Edge 111+).

```bash
npm install
npm run build
```

1. Open `chrome://extensions` or `brave://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` folder.

### Scripts

```bash
npm run typecheck   # Run strict TypeScript checks
npm test            # Run Vitest unit tests
npm run build       # Typecheck and build into dist/
```

## Architecture

Built with TypeScript, Vite, and CRXJS:

```text
StoryVault/
├── public/icons/     # Extension icons
├── src/
│   ├── manifest.ts   # Manifest V3 config
│   ├── background/   # Service worker (DNR rules, download queue, session block counter)
│   ├── injected/     # MAIN-world script (seen blocker, Relay reader, story GraphQL query)
│   ├── content/      # Content script (story resolver, downloader, Shadow DOM hover bar)
│   ├── popup/        # Popup UI
│   └── shared/       # Shared config, message types, settings storage, Relay helpers
└── tests/            # Vitest unit tests
```

## Permissions & Privacy

| Scope | Usage |
| :--- | :--- |
| `downloads` | Save story media through the browser download manager |
| `storage` | Store settings (`sync`) and session download/counter state (`session`) |
| `declarativeNetRequest` | Block REST story `seen` endpoints and set `Referer` headers for CDN downloads |
| `*.instagram.com`, `*.cdninstagram.com`, `*.fbcdn.net` | Read story metadata and download Instagram CDN media |

All requests use your logged-in Instagram session directly from the browser. The extension does not read passwords, does not make requests outside Instagram/Meta domains, and rejects download URLs from any non-Instagram host.

## Attribution

StoryVault is derived from [jewdev/glassgram](https://github.com/jewdev/glassgram). It retains the story viewing and download mechanics while removing unrelated features, GitHub update checks, dark-mode theming, and runtime dependencies.

## License

Released under the [GNU General Public License v3.0](./LICENSE).

Not affiliated with, endorsed by, or sponsored by Instagram or Meta Platforms, Inc. Using unofficial extensions may violate Instagram's Terms of Use.
