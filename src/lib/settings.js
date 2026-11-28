import { DEFAULT_MAX_TOKENS, DEFAULT_PROVIDER, getProvider, PROVIDER_IDS } from './providers/index.js';
import { DEFAULT_MODEL, MODELS } from './models.js';
import { isLanguageCode } from './languages.js';

/** Small UI settings kept in localStorage (never an API key - see keyStore.js). */
export const SETTINGS_KEY = 'hushscribe.settings';

export const DEFAULT_SETTINGS = {
  // Transcription
  model: DEFAULT_MODEL, // 'tiny' | 'base' | 'small'
  language: 'auto', // 'auto' or a Whisper language code
  translate: false, // translate to English instead of transcribing
  backend: 'auto', // 'auto' (WebGPU when available) | 'wasm'
  saveAudio: false, // keep audio with saved transcripts (off to save space)
  // Bring-your-own-key summaries (same shape as Promptvault)
  provider: DEFAULT_PROVIDER,
  models: {}, // providerId -> model id, or 'custom'
  customModels: {}, // providerId -> free-text model id
  fetchedModels: {}, // providerId -> [{ id, label }] from "Refresh models"
  maxTokens: DEFAULT_MAX_TOKENS,
};

/** Normalise stored settings, dropping anything unknown or invalid. */
export function migrateSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const s = { ...DEFAULT_SETTINGS };
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? { ...v } : {});
  if (MODELS.some((m) => m.id === r.model)) s.model = r.model;
  if (r.language === 'auto' || isLanguageCode(r.language)) s.language = r.language;
  s.translate = r.translate === true;
  s.backend = r.backend === 'wasm' ? 'wasm' : 'auto';
  s.saveAudio = r.saveAudio === true;
  if (PROVIDER_IDS.includes(r.provider)) s.provider = r.provider;
  s.models = obj(r.models);
  s.customModels = obj(r.customModels);
  s.fetchedModels = obj(r.fetchedModels);
  if (r.maxTokens === '' || Number(r.maxTokens) > 0) s.maxTokens = r.maxTokens;
  return s;
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return migrateSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return migrateSettings(null);
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage full or unavailable - settings just won't persist */
  }
}

export function clearSettings() {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    /* ignore */
  }
}

/** The model selection for a provider: a model id or 'custom'. */
export function selectedModel(s, providerId = s.provider) {
  return s.models?.[providerId] || getProvider(providerId).defaultModel;
}

/** Resolve the effective model id for a provider (default: the active one). */
export function effectiveModel(s, providerId = s.provider) {
  const provider = getProvider(providerId);
  const sel = selectedModel(s, providerId);
  if (sel === 'custom') return String(s.customModels?.[providerId] || '').trim() || provider.defaultModel;
  return sel;
}

/** Patch helper: set one provider's entry in a per-provider map. */
export function withProviderValue(s, field, providerId, value) {
  return { [field]: { ...(s[field] || {}), [providerId]: value } };
}
