/**
 * Transcription worker: loads Whisper with Transformers.js and transcribes
 * 16 kHz mono PCM sent from the page. Runs off the main thread so the UI
 * never freezes.
 *
 * Network: the only requests made here are model-weight downloads from the
 * Hugging Face Hub (cached afterwards by Transformers.js in the Cache API)
 * and the self-hosted ONNX Runtime WASM files from this site. Audio never
 * leaves this worker. The page's CSP applies here too (see worker-client.js).
 */
import { pipeline, env, LogitsProcessor, LogitsProcessorList } from '@huggingface/transformers';
import { getModel, dtypeFor, MODEL_REVISION, ortFiles, SAMPLE_RATE } from '../lib/models.js';
import { planChunks, isSilent, normalizeAsrOutput, stitchSegments } from '../lib/chunking.js';
import { createProgressTracker } from '../lib/progress.js';
import { languageFromTokenId, maskToAllowed } from '../lib/languages.js';

env.allowLocalModels = false; // only the Hub (no probing of /models/ on this site)
env.useBrowserCache = true; // cache weights in the Cache API ("transformers-cache")
// Load ONNX Runtime's .mjs/.wasm straight from this site instead of a blob: URL,
// so script-src can stay 'self' and the service worker can cache them for offline use.
env.useWasmCache = false;

const post = (msg, transfer) => self.postMessage(msg, transfer || []);

let asr = null; // current pipeline
let loaded = { model: null, device: null, pref: null };
let loading = null;
let cancelled = false;

function configureOrt(ortBase) {
  const files = ortFiles(self.navigator?.userAgent || '', self.navigator?.vendor || '', 'gpu' in (self.navigator || {}));
  const wasm = env.backends?.onnx?.wasm;
  if (wasm) {
    wasm.wasmPaths = { mjs: new URL(files.mjs, ortBase).href, wasm: new URL(files.wasm, ortBase).href };
    // No cross-origin isolation on GitHub Pages, so no SharedArrayBuffer threads.
    wasm.numThreads = 1;
  }
}

async function pickDevice(pref) {
  if (pref === 'wasm') return { device: 'wasm', reason: 'WASM selected in Settings' };
  if (!self.navigator?.gpu) return { device: 'wasm', reason: 'WebGPU is not available in this browser' };
  try {
    const adapter = await self.navigator.gpu.requestAdapter();
    if (adapter) return { device: 'webgpu', reason: '' };
    return { device: 'wasm', reason: 'No compatible GPU adapter was found' };
  } catch {
    return { device: 'wasm', reason: 'WebGPU could not start' };
  }
}

async function createPipeline(model, device) {
  const tracker = createProgressTracker();
  return pipeline('automatic-speech-recognition', model.repo, {
    revision: MODEL_REVISION,
    device,
    dtype: dtypeFor(device),
    progress_callback: (ev) => {
      if (ev?.status === 'progress' || ev?.status === 'done') {
        post({ type: 'download', file: ev.file, ...tracker.update(ev) });
      }
    },
  });
}

async function load(modelId, backendPref) {
  const model = getModel(modelId);
  if (asr && loaded.model === model.id && loaded.pref === backendPref) return;
  const want = await pickDevice(backendPref);
  if (asr) {
    try {
      await asr.dispose();
    } catch {
      /* ignore */
    }
    asr = null;
  }
  post({ type: 'status', phase: 'loading', model: model.id, device: want.device, reason: want.reason });
  try {
    asr = await createPipeline(model, want.device);
    loaded = { model: model.id, device: want.device, pref: backendPref };
  } catch (err) {
    // Download problems are not GPU problems: report them instead of retrying on WASM.
    if (want.device !== 'webgpu' || isDownloadError(err)) throw err;
    // WebGPU failed (driver, memory or missing operator): fall back to WASM.
    post({ type: 'status', phase: 'loading', model: model.id, device: 'wasm', reason: `WebGPU failed (${shortError(err)}), using WASM` });
    asr = await createPipeline(model, 'wasm');
    loaded = { model: model.id, device: 'wasm', pref: backendPref };
  }
  post({ type: 'status', phase: 'ready', model: model.id, device: loaded.device });
}

function ensureLoaded(modelId, backendPref) {
  const run = () => load(modelId, backendPref);
  loading = (loading || Promise.resolve()).then(run, run);
  return loading;
}

/** Restricts the next generated token to Whisper's language tokens. */
class LanguageOnly extends LogitsProcessor {
  constructor(ids) {
    super();
    this.ids = ids;
  }
  _call(inputIds, logits) {
    for (let i = 0; i < inputIds.length; i++) maskToAllowed(logits[i].data, this.ids);
    return logits;
  }
}

/**
 * Language detection: feed <|startoftranscript|> and let the decoder pick the
 * most likely language token (Transformers.js has no built-in detection).
 */
async function detectLanguage(pcm) {
  const { model, processor } = asr;
  const gc = model.generation_config || {};
  const langToId = gc.lang_to_id;
  if (!langToId || gc.decoder_start_token_id == null) return null;
  const inputs = await processor(pcm.subarray(0, Math.min(pcm.length, 30 * SAMPLE_RATE)));
  const processors = new LogitsProcessorList();
  processors.push(new LanguageOnly(Object.values(langToId)));
  const out = await model.generate({
    inputs: inputs.input_features,
    decoder_input_ids: [gc.decoder_start_token_id],
    max_new_tokens: 1,
    logits_processor: processors,
  });
  const seq = (out.tolist ? out.tolist() : out.sequences.tolist())[0];
  return languageFromTokenId(Number(seq[seq.length - 1]), langToId);
}

/** First window with sound, for language detection. */
function firstVoiced(pcm, plan) {
  for (const c of plan) {
    const slice = pcm.subarray(c.start, c.end);
    if (!isSilent(slice)) return slice;
  }
  return null;
}

async function transcribe({ pcm, language, task, model, backend }) {
  cancelled = false;
  await ensureLoaded(model, backend);
  const plan = planChunks(pcm.length, SAMPLE_RATE);
  post({ type: 'plan', total: plan.length, duration: pcm.length / SAMPLE_RATE });
  post({ type: 'status', phase: 'transcribing', model: loaded.model, device: loaded.device });

  let lang = language && language !== 'auto' ? language : null;
  if (!lang) {
    const voiced = firstVoiced(pcm, plan);
    if (voiced) {
      try {
        lang = await detectLanguage(voiced);
      } catch (err) {
        post({ type: 'warning', message: `Language detection failed (${shortError(err)}). Using English; pick the language yourself if that's wrong.` });
      }
    }
    lang = lang || 'en';
    post({ type: 'language', code: lang, detected: true });
  }

  const results = [];
  for (const chunk of plan) {
    if (cancelled) break;
    post({ type: 'chunk-start', index: chunk.index, total: plan.length });
    const slice = pcm.subarray(chunk.start, chunk.end);
    let segments = [];
    const skipped = isSilent(slice);
    if (!skipped) {
      const out = await asr(slice, { return_timestamps: true, language: lang, task: task === 'translate' ? 'translate' : 'transcribe' });
      segments = normalizeAsrOutput(out, slice.length / SAMPLE_RATE);
    }
    results.push({ chunk, segments });
    post({ type: 'chunk', index: chunk.index, total: plan.length, skipped, segments: stitchSegments(results, SAMPLE_RATE) });
  }
  post({
    type: 'done',
    segments: stitchSegments(results, SAMPLE_RATE),
    language: lang,
    model: loaded.model,
    device: loaded.device,
    cancelled,
    chunksDone: results.length,
    total: plan.length,
  });
}

const DOWNLOAD_RE = /fetch|network|Failed to load|NetworkError|Forbidden|Unauthorized|Could not locate|not found|\b40[134]\b|\b5\d\d\b/i;

function isDownloadError(err) {
  return DOWNLOAD_RE.test(shortError(err));
}

function shortError(err) {
  return String(err?.message || err || 'unknown error').slice(0, 160);
}

self.onmessage = async (e) => {
  const msg = e.data || {};
  try {
    if (msg.type === 'init') configureOrt(msg.ortBase);
    else if (msg.type === 'load') await ensureLoaded(msg.model, msg.backend);
    else if (msg.type === 'transcribe') await transcribe(msg);
    else if (msg.type === 'cancel') cancelled = true;
  } catch (err) {
    post({ type: 'error', message: friendlyError(err) });
  }
};

function friendlyError(err) {
  const m = shortError(err);
  if (isDownloadError(err)) {
    return `Couldn't download the model (${m}). Check your connection; if a firewall or content filter blocks huggingface.co, model downloads won't work on this network.`;
  }
  if (/memory|allocation|OOM|out of bounds/i.test(m)) {
    return `Your device ran out of memory (${m}). Try a smaller model or a shorter file.`;
  }
  return `Transcription failed: ${m}`;
}
