/**
 * Whisper models offered in the app. Weights are downloaded once by the
 * user's browser from the Hugging Face Hub and cached with the Cache API.
 *
 * All three are OpenAI's multilingual Whisper checkpoints converted to ONNX
 * for Transformers.js by the onnx-community organisation.
 * License: the Whisper code and weights are released by OpenAI under the MIT
 * License (https://github.com/openai/whisper/blob/main/LICENSE); the Hugging
 * Face model cards list Apache-2.0. Both are permissive and allow commercial use.
 */

/**
 * Git revision requested from the Hub. Transformers.js accepts a branch, tag
 * or commit hash here; set a commit hash to freeze the exact files.
 */
export const MODEL_REVISION = 'main';

/**
 * Precision per backend, following the Transformers.js Whisper WebGPU example:
 * full-precision encoder + 4-bit decoder on WebGPU, 8-bit everywhere on WASM.
 */
export const DTYPES = {
  webgpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
  wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' },
};

export const MODELS = [
  {
    id: 'tiny',
    label: 'Tiny',
    hint: 'fastest',
    repo: 'onnx-community/whisper-tiny',
    params: '39M',
    // Approximate download sizes in MB (rounded; the progress bar shows the exact bytes).
    sizeMB: { wasm: 40, webgpu: 115 },
  },
  {
    id: 'base',
    label: 'Base',
    hint: 'default',
    repo: 'onnx-community/whisper-base',
    params: '74M',
    sizeMB: { wasm: 80, webgpu: 210 },
  },
  {
    id: 'small',
    label: 'Small',
    hint: 'most accurate',
    repo: 'onnx-community/whisper-small',
    params: '244M',
    sizeMB: { wasm: 250, webgpu: 590 },
  },
];

export const DEFAULT_MODEL = 'base';
export const MODEL_LICENSE = {
  name: 'MIT (OpenAI Whisper); model cards list Apache-2.0',
  url: 'https://github.com/openai/whisper/blob/main/LICENSE',
  commercialUse: true,
};

export function getModel(id) {
  return MODELS.find((m) => m.id === id) || MODELS.find((m) => m.id === DEFAULT_MODEL);
}

export function modelCardUrl(model) {
  return `https://huggingface.co/${model.repo}`;
}

export function dtypeFor(device) {
  return DTYPES[device === 'webgpu' ? 'webgpu' : 'wasm'];
}

/** "≈80 MB" style label for a model on a backend. */
export function sizeLabel(model, device = 'wasm') {
  const mb = model.sizeMB[device === 'webgpu' ? 'webgpu' : 'wasm'];
  return mb >= 1000 ? `≈${(mb / 1000).toFixed(1)} GB` : `≈${mb} MB`;
}

/**
 * ONNX Runtime WASM files to load (self-hosted under <base>/ort/).
 * Mirrors Transformers.js' own choice: the "asyncify" build (which also
 * powers WebGPU), except Safari < 26 without WebGPU, which needs the plain build.
 */
export function ortFiles(userAgent = '', vendor = '', hasWebGpu = false) {
  const isSafari = vendor.includes('Apple') && !/CriOS|FxiOS|EdgiOS|OPiOS|mercury|brave/i.test(userAgent) && !userAgent.includes('Chrome') && !userAgent.includes('Android');
  const m = userAgent.match(/Version\/(\d+)/);
  const below26 = isSafari && (m ? parseInt(m[1], 10) < 26 : false);
  const suffix = below26 && !hasWebGpu ? '' : '.asyncify';
  return { mjs: `ort-wasm-simd-threaded${suffix}.mjs`, wasm: `ort-wasm-simd-threaded${suffix}.wasm` };
}

/** Sample rate Whisper expects. */
export const SAMPLE_RATE = 16000;
