# Third-party notices

Hushscribe's own code, logo, ribbon-microphone emblem and icons are original works of Silverlight DevTech (see [LICENSE.md](LICENSE.md)).
The provider code in `src/lib/providers/` and `src/lib/keyStore.js` is reused from Promptvault (same owner, same license).

## Runtime dependencies (bundled into the built app)

| Package | License |
| --- | --- |
| [@huggingface/transformers](https://github.com/huggingface/transformers.js) (Transformers.js) | Apache-2.0 |
| [onnxruntime-web](https://github.com/microsoft/onnxruntime) (incl. the self-hosted `ort-wasm-*` files) | MIT |
| [react](https://github.com/facebook/react), [react-dom](https://github.com/facebook/react) | MIT |
| [workbox](https://github.com/GoogleChrome/workbox) (service worker, via vite-plugin-pwa) | MIT |

## Models (downloaded by the user's browser at runtime, not distributed with this repo)

| Model | Source | License |
| --- | --- | --- |
| Whisper tiny / base / small | OpenAI, [github.com/openai/whisper](https://github.com/openai/whisper); ONNX conversions by [onnx-community](https://huggingface.co/onnx-community) | MIT (model cards list Apache-2.0) |

## Build-time tools (not shipped)

vite (MIT), @vitejs/plugin-react (MIT), vite-plugin-pwa (MIT), vitest (MIT).

## Fonts (self-hosted in `src/fonts/`, latin subset)

Both families are licensed under the [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/). The woff2 files come unmodified from the `@fontsource/fjalla-one` and `@fontsource/cabin` packages, version 5.3.1, and are served by the app itself (no font is loaded from the internet).

| File | Family | Copyright | SHA-256 |
| --- | --- | --- | --- |
| `fjalla-one-latin-400-normal.woff2` | Fjalla One 400 | Copyright 2012 The Fjalla Project Authors (github.com/SorkinType/FjallaOne) | `96bbdb37b0db8ffc26756924566453f5fdcdf58ada20262cd75071b540361b12` |
| `cabin-latin-400-normal.woff2` | Cabin 400 | Copyright 2018 The Cabin Project Authors (github.com/impallari/Cabin) | `77f442b8d11d3f4fad140744b15500493939a8be0542814ca9eb63164fbdfacd` |
| `cabin-latin-600-normal.woff2` | Cabin 600 | Copyright 2018 The Cabin Project Authors | `93c1d2b407063bfa62a028ff3154e8f29aae06325971d657e925962bbe49253f` |
| `cabin-latin-700-normal.woff2` | Cabin 700 | Copyright 2018 The Cabin Project Authors | `2721cbdaf3cafa9f5f2964f94a436afb6540326958a43447a25dc253f3c2005b` |
