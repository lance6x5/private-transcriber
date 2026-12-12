# Changelog

All notable changes to Hushscribe (repo: `private-transcriber`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-11

### Changed
- A new look: Hushscribe is now a 1950s broadcast studio. Bakelite-brown and cream console panels, a ribbon-microphone emblem, Fjalla One for headings and labels and Cabin for everything you read and type (both served by the app itself, so nothing loads from the internet). The light theme is the cream studio console; the dark theme is the studio after hours, deep brown with the lamps glowing. New app icon and sharing image to match.
- A red ON AIR lamp in the header lights while you record or transcribe.
- Your audio is drawn as a waveform on a strip of magnetic tape running between two reels. The reels turn and the played part of the tape lights up as Whisper works through it; while recording, the live sound is written onto the tape (this replaces the level meter).
- The start page now asks for the model and language first, beside the tape deck, because transcription starts as soon as you add audio. Opening a file and recording are both one click away instead of behind tabs.
- Transcripts are laid out as a radio script: timecodes in the margin, a speaker column, and the text. The tape strip above shows the recording's waveform; click it or use the arrow keys on it to move through the audio.
- Progress speaks plainly: "3 of 12 sections · 25% · About 2 min left", "Graphics card (WebGPU)" or "Processor (WASM)", and the script so far with its timecodes.
- The library reads like a program log, with dates in the margin, the speakers of each transcript, a match count while you search and a Clear search button. An empty library explains what will appear there and offers Transcribe something or Import a backup.
- Clearer messages when the microphone is blocked or missing, and when a transcript can't be found.

### Added
- Speaker cues: type a name beside any line (names you've used are suggested). The Speakers list counts each speaker's lines and renames a speaker everywhere at once. Names appear in TXT, Markdown, SRT and WebVTT exports (WebVTT uses voice tags).
- Transcription keys that work while you type: Alt+K play or pause, Alt+J back 5 seconds, Alt+L forward 5 seconds.
- Copy text: copies the whole transcript with timecodes and speakers.
- The waveform is saved with new transcripts (a few hundred numbers, never the audio), so the tape strip shows it later even when the audio isn't kept. Older transcripts open as before.

### Tooling
- Tests for the waveform peaks, speaker cues and their exports, and the time-left estimate. The PNG icons are now rendered from the SVG mark; the old PowerShell icon script, which drew the previous logo, was removed.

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

[Unreleased]: https://github.com/lance6x5/private-transcriber/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/lance6x5/private-transcriber/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/lance6x5/private-transcriber/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/lance6x5/private-transcriber/releases/tag/v1.0.0
