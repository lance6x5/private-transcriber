/**
 * FAQ shown on the home page. The same list is turned into FAQPage JSON-LD
 * at build time (vite.config.js), so the structured data always matches the
 * visible text.
 */
export const FAQ = [
  {
    q: 'Is my audio uploaded anywhere?',
    a: 'No. Hushscribe decodes and transcribes your audio inside your browser with an open-source Whisper model. Your recordings, files and transcripts never leave your device. The only downloads are the app itself and, the first time you use a model, its weights from the Hugging Face Hub.',
  },
  {
    q: 'Is it really free?',
    a: 'Yes. There is no account, no subscription and no usage limit, because your own device does the work. There is no server that costs money per minute of audio.',
  },
  {
    q: 'Does it work offline?',
    a: 'Yes, after the first visit. The app is an installable PWA and the model files are cached in your browser, so once a model has downloaded you can transcribe with Wi-Fi turned off.',
  },
  {
    q: 'Which model size should I pick?',
    a: 'Base is a good default. Tiny is the fastest and smallest download (about 40 MB) but makes more mistakes. Small is the most accurate (about 250 MB) and slower, especially without WebGPU.',
  },
  {
    q: 'What is WebGPU and do I need it?',
    a: 'WebGPU lets the browser use your graphics card, which makes transcription several times faster. Hushscribe uses it automatically when available and otherwise falls back to WebAssembly (WASM) on the CPU, which works in every modern browser. The active backend is shown on screen.',
  },
  {
    q: 'Which audio and video formats can I use?',
    a: 'MP3, M4A, WAV, WebM, MP4 and most other formats your browser can play, including the audio track of video files. You can also record straight from your microphone.',
  },
  {
    q: 'How long can a recording be?',
    a: 'Long recordings are split into 30-second windows that overlap by 5 seconds and are stitched back together. Hours of audio work on most computers; the limit depends on your device memory and the app tells you if a file is too long.',
  },
  {
    q: 'Which languages are supported?',
    a: 'Whisper understands about 99 languages. Leave the language on auto-detect or pick it yourself, and optionally translate the speech to English.',
  },
  {
    q: 'What does the optional Summarize button send?',
    a: 'Only if you click it, and only after showing you exactly what will be sent: the transcript text (never the audio) goes directly from your browser to the AI provider you choose, using your own API key. Hushscribe has no server and never sees your key.',
  },
];

/** schema.org FAQPage object for JSON-LD. */
export function faqJsonLd(items = FAQ) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  };
}
