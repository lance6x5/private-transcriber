# Third-party notices

Hushscribe's own code, logo and icons are original works of Silverlight DevTech (see [LICENSE.md](LICENSE.md)).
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

## Fonts

No font files are bundled or downloaded; the UI uses system font stacks.
