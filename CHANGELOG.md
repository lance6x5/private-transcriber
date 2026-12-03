# Changelog

All notable changes to Hushscribe (repo: `private-transcriber`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2026-12-02

### Security
- Fixed [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) in minimatch (vulnerable >=7.0.0 <11.0.1), which reached the build through vite-plugin-pwa > workbox-build > glob. An npm `overrides` entry moves workbox-build's glob to ^14.0.7 (glob 14.0.7, which uses minimatch 11.0.10). This also fixes [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) (glob 9.0.0 to 13.0.6). `npm audit` reports 0 vulnerabilities. Build tooling only; nothing in the shipped app changed.
- Raised the dev tooling floor to vite ^7.3.8 and vite-plugin-pwa ^1.3.0, and refreshed `package-lock.json`.

## [1.0.0] - 2026-11-27

### Added
- Hushscribe, "Your words, transcribed on your device.": private audio transcription with OpenAI Whisper running in the browser via Transformers.js 4 and ONNX Runtime Web. No uploads, no account.
- Model sizes Tiny, Base (default) and Small with approximate download sizes per backend; weights downloaded once from the Hugging Face Hub and cached in the Cache API, with a download progress bar.
- WebGPU when a GPU adapter is available, WASM fallback (also when WebGPU fails to load a model), the active backend shown on screen, and a "WASM only" setting. Inference runs in a Web Worker.
- Microphone recording (MediaRecorder) with live timer and level meter; upload of MP3, M4A, WAV, WebM, MP4 and other browser-decodable files; decoding with the Web Audio API and resampling to 16 kHz mono.
- Long recordings: 30-second windows with 5-second overlap, midpoint-based stitching with duplicate removal, silent windows skipped, per-chunk progress with the transcript so far, and Stop that keeps the finished part.
- Language auto-detection (decoder language-token pass) or a choice of 99 languages, plus optional translation to English.
- Transcript editor: clickable timestamps that seek the audio player, current-line highlight, editable text, find and replace, auto-save; export to TXT, Markdown, SRT and WebVTT.
- Library of transcripts in IndexedDB with search; audio storage optional and off by default.
- Optional bring-your-own-key Summarize (summary, key decisions, action items) for Anthropic, OpenAI, Gemini, OpenRouter and Ollama, reusing Promptvault's provider code: transcript text only, exact-request preview before sending, Stop button, keys memory-only by default with opt-in remember, masking and Forget key / Forget all.
- Settings: downloaded models with sizes, Remove per model and Clear downloaded models; storage usage; JSON export/import (no audio) and Reset all data.
- About & models page with model names, sizes, licenses and model-card links, and a list of every network request the app can make.
- Privacy: strict CSP listing only the app, Hugging Face model hosts and the BYOK providers; the worker inherits it via a blob: start; self-hosted ONNX Runtime WASM; no analytics and no visit counter.
- Installable offline PWA with an "Install app" button; SEO title, FAQ with FAQPage JSON-LD, Open Graph image, sitemap.xml and robots.txt.
- Branding: Hushscribe logo (speech bubble with a sound wave turning into lines of text), teal and coral palette for light and dark mode, favicon and PWA icons.
- Version in the footer; in-app Feedback menu with GitHub issue forms; CONTRIBUTING.md.
- Studio credit in the footer (Silverlight DevTech mark, copyright, license link, "More apps"); LICENSE.md (PolyForm Noncommercial 1.0.0); README License and Trademarks sections; THIRD-PARTY-NOTICES.md.
- Unit tests for chunking/stitching, resampling, language mapping, progress, cache grouping, exports, find and replace, summary prompt and request preview, backups, settings, routing, CSP, FAQ JSON-LD, feedback URLs and the provider suite.

[Unreleased]: https://github.com/lance6x5/private-transcriber/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/lance6x5/private-transcriber/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/lance6x5/private-transcriber/releases/tag/v1.0.0
