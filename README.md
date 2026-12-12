<p align="center"><img src="public/logo.svg" alt="Hushscribe logo" width="420"></p>

# Hushscribe

**Your words, transcribed on your device.**

A **Silverlight DevTech** project · © 2026 Silverlight DevTech. Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

More apps: https://lance6x5.github.io/

Hushscribe (repo: `private-transcriber`) is a free, private transcriber. It turns recordings and video soundtracks into text with OpenAI's open-source **Whisper** model running **inside your browser** via [Transformers.js](https://github.com/huggingface/transformers.js) and ONNX Runtime Web. Your audio is never uploaded, there is no account, and it works offline once a model has downloaded. React + Vite, hosted on GitHub Pages.

**Live app:** https://lance6x5.github.io/private-transcriber/

## Features

- **A broadcast-studio console.** Set the model and language first, then load audio onto the tape deck: the recording is drawn as a waveform on a strip of magnetic tape between two reels, the reels turn while Whisper works, and a red ON AIR lamp in the header lights while you record or transcribe. Light theme: the cream studio console; dark theme: the studio after hours.
- **Record or upload.** Record from the microphone (MediaRecorder) with a live timer and a rolling waveform on the tape, or open MP3, M4A, WAV, WebM, MP4 and other files your browser can decode. Audio is decoded with the Web Audio API and resampled to 16 kHz mono on your device.
- **Pick a model size.** Tiny (fastest, ≈40 MB), Base (default, ≈80 MB) or Small (most accurate, ≈250 MB). Sizes are shown before you download; WebGPU uses a higher-precision encoder, so its downloads are larger (shown too).
- **WebGPU or WASM.** WebGPU is used automatically when the browser has a usable GPU adapter, with a WebAssembly fallback (also used if WebGPU fails to load the model). The active backend is shown while transcribing and on each transcript. You can force WASM in Settings.
- **Runs in a Web Worker**, so the page stays responsive.
- **Downloads once.** Model files are cached by Transformers.js in the Cache API, with a download progress bar. Settings lists the downloaded models and their size, with **Remove** per model and **Clear downloaded models**.
- **Languages.** Auto-detect (the app asks Whisper's decoder for the most likely language token on the first voiced 30 seconds) or pick one of 99 languages; optional **translate to English**.
- **Long recordings.** Audio is split into 30-second windows overlapping by 5 seconds. Each window is transcribed with timestamps, and segments are stitched by giving each overlap's first half to the earlier window and the second half to the later one (by segment midpoint), with duplicate removal at the seams. Silent windows are skipped (Whisper tends to invent text for silence). Progress is shown per 30-second section with an estimate of the time left and the script so far, and **Stop** keeps what's done.
- **Transcript editor, laid out as a radio script.** Timecodes in the margin that play the audio from that line (the current line is highlighted while playing), a speaker cue column with name suggestions and a Speakers list to rename a speaker everywhere, editable text, find and replace (match case, whole words; plain text, not regex), auto-save. The tape strip above the script shows the recording's waveform and can be clicked or arrow-keyed to seek. Keyboard: **Alt+K** play/pause, **Alt+J** back 5 s, **Alt+L** forward 5 s, even while typing.
- **Export** TXT, Markdown, SRT and WebVTT (speaker names included; WebVTT uses voice tags), or **Copy text** with timecodes.
- **Library.** Transcripts are saved locally in IndexedDB, searchable. Keeping the audio is **off by default** to save space (turn on "Keep audio with saved transcripts" in Settings). Audio from the current session can still be played.
- **Summarize (optional, bring your own key).** Sends **only the transcript text** (never audio) to your chosen provider and returns a summary, key decisions and action items. You review the **exact request** (URL, headers with the key masked, JSON body) before the Send button unlocks, and there is a Stop button while it streams. The summary is saved with the transcript.
- **Your data.** JSON export / import (merge; audio is never included) and **Reset all data** with a typed confirmation.
- **Installable PWA** with an "Install app" button when the browser supports it (Add-to-Home-Screen steps on iPhone/iPad), works offline, light and dark mode, mobile-first (375px and up), keyboard accessible with visible focus.
- **SEO:** landing title "Free Private Transcription – Audio to Text, No Upload, Works Offline", FAQ with FAQPage JSON-LD generated from the same list the page shows, Open Graph image, `sitemap.xml`, `robots.txt`.

## Models

| Model | Hugging Face repo | Params | Approx. download (WASM / WebGPU) | License |
| --- | --- | --- | --- | --- |
| Whisper Tiny | [onnx-community/whisper-tiny](https://huggingface.co/onnx-community/whisper-tiny) | 39M | ≈40 MB / ≈115 MB | MIT |
| Whisper Base (default) | [onnx-community/whisper-base](https://huggingface.co/onnx-community/whisper-base) | 74M | ≈80 MB / ≈210 MB | MIT |
| Whisper Small | [onnx-community/whisper-small](https://huggingface.co/onnx-community/whisper-small) | 244M | ≈250 MB / ≈590 MB | MIT |

- Weights are OpenAI's multilingual Whisper checkpoints, released under the [MIT License](https://github.com/openai/whisper/blob/main/LICENSE); the Hugging Face model cards list Apache-2.0. Both are permissive and **allow commercial use**, so they don't block Silverlight DevTech's commercial licensing. ONNX conversions by the onnx-community organisation.
- Precision: WASM uses 8-bit (`q8`) encoder and decoder; WebGPU uses an `fp32` encoder and a 4-bit (`q4`) decoder, as in the Transformers.js Whisper WebGPU example.
- Revision: the app requests revision `main` (`MODEL_REVISION` in `src/lib/models.js`). Pinning a commit hash is supported by Transformers.js; it wasn't done for v1.0.0 because the Hub is unreachable from the build machine, so the hashes couldn't be verified.
- Sizes are estimates; the progress bar and Settings show the exact bytes.
- The in-app **About & models** page lists the same information with links to the model cards.

## Privacy

- Your audio, transcripts and summaries **never leave your device** unless you choose to send a transcript's text with **Summarize**.
- **No analytics, no visit counter, no cookies, no backend.** This is a no-upload privacy app like [Fileward](https://lance6x5.github.io/private-file-toolkit/).
- The only outside requests are:
  1. **Model weights**, once per model, from the Hugging Face Hub (`huggingface.co`, which redirects large files to its storage CDNs). Downloads only.
  2. **Only when you click Summarize → Send:** the transcript text, directly to the provider you picked.
- The ONNX Runtime WebAssembly files are **self-hosted** (copied from `onnxruntime-web` at build time into `ort/<version>/`), so no CDN is used.
- A strict production **Content-Security-Policy** (`src/lib/csp.js`) lists exactly what the page may connect to:
  `'self' blob: data:`, `https://huggingface.co`, `https://cas-bridge.xethub.hf.co`, `https://cdn-lfs.hf.co`, `https://cdn-lfs-us-1.hf.co`, `https://cdn-lfs-eu-1.hf.co`, `https://cdn-lfs.huggingface.co`, the four BYOK provider APIs and local Ollama (`http://localhost:11434`, `http://127.0.0.1:11434`). No wildcards. `script-src` adds only `'wasm-unsafe-eval'` (compiling WebAssembly, not JS eval).
- The transcription worker is started from a `blob:` URL so it **inherits the page's CSP** (same pattern as Fileward).
- Verify it: open DevTools → Network while transcribing, or turn off Wi-Fi after the model has downloaded.

The Hugging Face redirect hosts were taken from Transformers.js' hub code and Hugging Face's current storage setup (Xet bridge plus the older LFS CDNs). If Hugging Face adds a new storage host, downloads will be blocked by the CSP until it's added to `MODEL_HOSTS`.

## Security (bring-your-own-key summaries)

Summarize uses a **bring-your-own-key (BYOK)** model reused from [Promptvault](https://lance6x5.github.io/prompt-library/): requests go **directly from your browser** to the provider you choose. Hushscribe has no server and never sees your keys or transcripts.

| Provider | Key | Requests go only to |
| --- | --- | --- |
| Anthropic (Claude) | your Anthropic key | `https://api.anthropic.com` |
| OpenAI (GPT) | your OpenAI key | `https://api.openai.com` |
| Google Gemini | your Gemini API key | `https://generativelanguage.googleapis.com` |
| OpenRouter (Llama, Mistral, DeepSeek, Qwen…) | your OpenRouter key | `https://openrouter.ai` |
| Ollama (local models) | none | `http://localhost:11434` on your own computer |

- **Only the transcript text is sent**, never audio, timestamps or other transcripts, and only after you open the request preview, which shows the exact URL, headers (key masked) and body built by the same function as the real call.
- **One key slot per provider**; each key is only ever sent to its own provider (a unit test checks hosts and key isolation). Gemini keys travel in the `x-goog-api-key` header, never in the URL.
- **Memory-only by default.** Keys disappear when the tab closes. Opt in to **"Remember on this device"** per provider to store a key in `localStorage`; anyone with access to that browser (or a malicious extension) could read it. Keys are masked to the last 4 characters; **Forget key** and **Forget all keys** remove them. "Reset all data" removes them too.
- **Browser-direct access has risks.** Any key used from browser code is visible to that browser. That is acceptable here only because each user supplies their own key. Anthropic requires the `anthropic-dangerous-direct-browser-access: true` header for exactly this reason (see the comment in `src/lib/providers/anthropic.js`).
- **Create a dedicated key with a spending limit** for this app.
- **Never commit keys.** The repo contains no keys; `.env` files are git-ignored. Tests use obviously fake values.
- Ollama must allow the site's origin: `OLLAMA_ORIGINS=https://lance6x5.github.io ollama serve`.

## Feedback & issues

Found a bug or have an idea? Use the **Feedback** menu in the app footer, or go to the [Issues page](https://github.com/lance6x5/private-transcriber/issues):

- [Report a bug](https://github.com/lance6x5/private-transcriber/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/lance6x5/private-transcriber/issues/new?template=feature_request.yml)

The in-app links open a pre-filled GitHub issue form with only the app version and your browser, never your transcripts or audio. A free GitHub account is required. See [CONTRIBUTING.md](CONTRIBUTING.md) for how issues are triaged.

## Versioning

Hushscribe follows [Semantic Versioning](https://semver.org/):

- **MAJOR**: a breaking data or schema change (e.g. saved transcripts or backups need migration).
- **MINOR**: new features.
- **PATCH**: bug fixes.

The current version is shown in the app footer. All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Local development

Requires Node 22+.

```bash
npm install
npm run dev      # http://localhost:5173/private-transcriber/
npm test         # Vitest unit tests
npm run build    # production build into dist/ (+ post-build checks in scripts/check-dist.mjs)
npm run preview  # serve the production build
```

The PNG icons are screenshots of `public/mark.svg` (192 and 512 px) and `public/icon-maskable.svg` (512 px maskable, 180 px Apple touch icon) taken in a headless browser; regenerate them the same way if the mark changes.

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs on every push to `main` (and by hand via workflow_dispatch): `npm ci`, tests, build, then `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`.

**One-time setup:** Repo Settings → Pages → Source: **"GitHub Actions"**.

If you fork under a different name, change `BASE` in `vite.config.js`.

## Testing

Unit tests (Vitest) cover everything around the model with plain data and mocks: chunk planning and stitching, silence detection, ASR output normalisation, downmix and resampling, recorder helpers, language-token mapping and logit masking, ONNX Runtime file selection, download-progress aggregation, model-cache grouping, export formats (TXT/Markdown/SRT/VTT), find and replace, summary prompt assembly and the exact-request preview for every provider, backups, settings, routing, FAQ JSON-LD, CSP, feedback URLs, and the reused Promptvault provider suite (request builders, stream parsers, error mapping, key isolation).

Real Whisper inference could not be tested on the build machine because its network blocks huggingface.co. See CHANGELOG for the status of live testing.

## Project structure

```
src/
  lib/          pure logic: models, languages, chunking (plan/stitch), audio (decode/resample),
                formats (exports), findReplace, progress, modelCache, summary, transcripts (backup),
                settings, db (IndexedDB), router, csp, feedback, faq, keyStore, providers/ (BYOK)
  worker/       transcriber.worker.js — Transformers.js Whisper pipeline, language detection, chunk loop
  components/   React views: HomePage, Recorder, TranscribeOptions, JobProgress, TranscriptPage,
                SummarizePanel, LibraryPage, SettingsPage, AboutPage, Header, Footer, ...
  install.js    "Install app" button
tests/          Vitest unit tests
scripts/        check-dist.mjs (post-build checks)
src/fonts/      Fjalla One and Cabin (self-hosted woff2, see THIRD-PARTY-NOTICES.md)
```

## License

Hushscribe is **source-available**, not open source in the OSI sense. It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md) (SPDX: `PolyForm-Noncommercial-1.0.0`).

- **Free for noncommercial use:** personal, educational, research, nonprofit and other noncommercial use is allowed under the license terms.
- **Commercial use needs a separate license:** this includes selling it, hosting it as a paid service, or using it inside a business product. Commercial licenses are available from Silverlight DevTech; to ask, open a [GitHub issue on this repo](https://github.com/lance6x5/private-transcriber/issues).
- **Redistribution:** anyone who shares a copy must keep [LICENSE.md](LICENSE.md) and its `Required Notice:` line.

Third-party dependencies and the Whisper models keep their own licenses (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).

## Trademarks

Hushscribe and its logo are trademarks of Silverlight DevTech. The license covers the code only, not the names or logos, so forks must use a different name and logo.
