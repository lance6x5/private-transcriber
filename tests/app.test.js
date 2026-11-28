import { describe, it, expect } from 'vitest';
import { buildSummaryPrompt, maskHeaders, previewRequest, estimateTokens, SUMMARY_SYSTEM } from '../src/lib/summary.js';
import { PROVIDERS } from '../src/lib/providers/index.js';
import { buildBackup, parseBackup, mergeTranscripts, cleanTranscript, cleanSegments, defaultTitle, BACKUP_FORMAT } from '../src/lib/transcripts.js';
import { migrateSettings, DEFAULT_SETTINGS, effectiveModel } from '../src/lib/settings.js';
import { parseHash, href } from '../src/lib/router.js';
import { LANGUAGES, languageName, languageFromTokenId, maskToAllowed, isLanguageCode } from '../src/lib/languages.js';
import { MODELS, getModel, dtypeFor, sizeLabel, ortFiles, modelCardUrl, MODEL_REVISION } from '../src/lib/models.js';
import { createProgressTracker, formatBytes } from '../src/lib/progress.js';
import { repoFromCacheUrl, groupCacheEntries } from '../src/lib/modelCache.js';
import { FAQ, faqJsonLd } from '../src/lib/faq.js';
import { buildCsp, CONNECT_SRC, MODEL_HOSTS } from '../src/lib/csp.js';

const TRANSCRIPT = {
  title: 'Planning call',
  segments: [
    { start: 0, end: 2, text: 'We agreed to ship Friday.' },
    { start: 2, end: 4, text: ' Sam will write the release notes. ' },
  ],
};

describe('summary request', () => {
  it('sends only the transcript text (no timestamps) with a fixed system prompt', () => {
    const p = buildSummaryPrompt(TRANSCRIPT);
    expect(p.system).toBe(SUMMARY_SYSTEM);
    expect(p.prompt).toBe('Title: Planning call\n\nTranscript:\n"""\nWe agreed to ship Friday. Sam will write the release notes.\n"""');
    expect(p.prompt).not.toMatch(/\d:\d\d|start|end/);
    expect(p.tokens).toBe(estimateTokens(SUMMARY_SYSTEM + p.prompt));
    expect(SUMMARY_SYSTEM).toMatch(/Summary[\s\S]*Key decisions[\s\S]*Action items/);
  });
  it('masks every kind of key header to the last 4 characters', () => {
    expect(maskHeaders({ 'x-api-key': 'test-key-wxyz', authorization: 'Bearer test-key-abcd', 'x-goog-api-key': 'test-1234', 'content-type': 'application/json' })).toEqual({
      'x-api-key': '••••wxyz',
      authorization: 'Bearer ••••abcd',
      'x-goog-api-key': '••••1234',
      'content-type': 'application/json',
    });
  });
  it('the preview is the exact request each provider will send, with the key masked', () => {
    const key = 'test-preview-not-real-9876';
    const { system, prompt } = buildSummaryPrompt(TRANSCRIPT);
    for (const p of PROVIDERS) {
      const args = { key: p.needsKey ? key : '', model: p.defaultModel, maxTokens: 800, system, prompt };
      const preview = previewRequest(p, args);
      const real = p.buildRequest(args);
      expect(preview.url).toBe(real.url);
      expect(new URL(preview.url).origin).toBe(p.origin);
      expect(JSON.parse(preview.body)).toEqual(JSON.parse(real.init.body));
      expect(preview.body).toContain('We agreed to ship Friday.');
      expect(JSON.stringify(preview)).not.toContain(key);
      if (p.needsKey && p.id !== 'openrouter') expect(JSON.stringify(preview.headers)).toContain('9876');
    }
  });
});

describe('transcripts and backups', () => {
  const rec = cleanTranscript({ id: 'a', title: 'A', createdAt: 1, updatedAt: 5, duration: 12, language: 'fr', model: 'base', device: 'webgpu', segments: TRANSCRIPT.segments, audio: 'x', evil: 1 });
  it('sanitises records', () => {
    expect(rec.evil).toBeUndefined();
    expect(rec.audio).toBeUndefined();
    expect(rec.language).toBe('fr');
    expect(cleanTranscript({ language: 'xx', model: 'huge', task: 'x' })).toMatchObject({ language: '', model: '', task: 'transcribe', title: 'Untitled transcript' });
    expect(cleanSegments([{ start: -5, end: -9, text: 3 }, null])).toEqual([{ id: 1, start: 0, end: 0, text: '' }]);
    expect(cleanTranscript('nope')).toBeNull();
  });
  it('round-trips a backup without audio', () => {
    const doc = buildBackup([{ ...rec, audio: new Uint8Array(4) }], '1.0.0');
    expect(doc.format).toBe(BACKUP_FORMAT);
    expect(JSON.stringify(doc)).not.toContain('audio":');
    const back = parseBackup(JSON.stringify(doc));
    expect(back.transcripts).toEqual([rec]);
  });
  it('rejects bad backups with friendly messages', () => {
    expect(() => parseBackup('{')).toThrow('not valid JSON');
    expect(() => parseBackup({ format: 'other' })).toThrow('not a Hushscribe backup');
    expect(() => parseBackup({ format: BACKUP_FORMAT, schemaVersion: 99, transcripts: [] })).toThrow('newer version');
    expect(() => parseBackup({ format: BACKUP_FORMAT, schemaVersion: 1 })).toThrow('no transcripts');
  });
  it('merges: new ids added, newer copies win, local audio kept', () => {
    const existing = [{ ...rec, audio: 'blob' }];
    const r = mergeTranscripts(existing, [{ ...rec, title: 'Newer', updatedAt: 9 }, { ...rec, id: 'b' }, { ...rec, title: 'Older', updatedAt: 1 }]);
    expect(r.added).toBe(1);
    expect(r.updated).toBe(1);
    const a = r.list.find((t) => t.id === 'a');
    expect(a.title).toBe('Newer');
    expect(a.audio).toBe('blob');
  });
  it('default titles', () => {
    expect(defaultTitle('file', new Date(), 'Interview 3.m4a')).toBe('Interview 3');
    expect(defaultTitle('recording', new Date(2026, 10, 27, 14, 5))).toMatch(/^Recording – /);
  });
});

describe('settings', () => {
  it('migrates and validates stored values', () => {
    expect(migrateSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.saveAudio).toBe(false);
    expect(DEFAULT_SETTINGS.model).toBe('base');
    const s = migrateSettings({ model: 'small', language: 'de', translate: true, backend: 'wasm', saveAudio: true, provider: 'openai', models: { openai: 'custom' }, customModels: { openai: 'gpt-x' } });
    expect(s).toMatchObject({ model: 'small', language: 'de', translate: true, backend: 'wasm', saveAudio: true, provider: 'openai' });
    expect(effectiveModel(s)).toBe('gpt-x');
    const bad = migrateSettings({ model: 'large', language: 'zz', backend: 'cuda', provider: 'evil', models: [1] });
    expect(bad).toMatchObject({ model: 'base', language: 'auto', backend: 'auto', provider: 'anthropic', models: {} });
  });
});

describe('router', () => {
  it('parses routes', () => {
    expect(parseHash('')).toEqual({ name: 'home' });
    expect(parseHash('#/')).toEqual({ name: 'home' });
    expect(parseHash('#/t/abc%20d')).toEqual({ name: 'transcript', id: 'abc d' });
    expect(parseHash('#/library')).toEqual({ name: 'library' });
    expect(parseHash('#/settings/')).toEqual({ name: 'settings' });
    expect(parseHash('#/nope/x')).toEqual({ name: 'notfound' });
    expect(href('transcript', 'a b')).toBe('#/t/a%20b');
    expect(href('home')).toBe('#/');
  });
});

describe('languages', () => {
  it('has the Whisper language list', () => {
    expect(LANGUAGES.length).toBe(99);
    expect(new Set(LANGUAGES.map(([c]) => c)).size).toBe(99);
    expect(languageName('fr')).toBe('French');
    expect(languageName('auto')).toBe('Auto-detect');
    expect(isLanguageCode('haw')).toBe(true);
  });
  it('maps a detected language token back to a code', () => {
    const langToId = { '<|en|>': 50259, '<|fr|>': 50265, '<|haw|>': 50352 };
    expect(languageFromTokenId(50265n, langToId)).toBe('fr');
    expect(languageFromTokenId(50352, langToId)).toBe('haw');
    expect(languageFromTokenId(1, langToId)).toBeNull();
  });
  it('masks logits to the allowed ids only', () => {
    const logits = Float32Array.from([5, 1, 9, 2]);
    maskToAllowed(logits, [1, 3]);
    expect(Array.from(logits)).toEqual([-Infinity, 1, -Infinity, 2]);
  });
});

describe('models', () => {
  it('offers tiny, base (default) and small with sizes', () => {
    expect(MODELS.map((m) => m.id)).toEqual(['tiny', 'base', 'small']);
    expect(getModel('nope').id).toBe('base');
    for (const m of MODELS) {
      expect(m.repo).toMatch(/^onnx-community\/whisper-(tiny|base|small)$/);
      expect(modelCardUrl(m)).toBe(`https://huggingface.co/${m.repo}`);
      expect(m.sizeMB.wasm).toBeLessThan(m.sizeMB.webgpu);
    }
    expect(sizeLabel(getModel('tiny'))).toBe('≈40 MB');
    expect(MODEL_REVISION).toBeTruthy();
  });
  it('dtype per backend', () => {
    expect(dtypeFor('webgpu')).toEqual({ encoder_model: 'fp32', decoder_model_merged: 'q4' });
    expect(dtypeFor('wasm')).toEqual({ encoder_model: 'q8', decoder_model_merged: 'q8' });
    expect(dtypeFor(undefined)).toEqual(dtypeFor('wasm'));
  });
  it('picks the ONNX Runtime build like Transformers.js does', () => {
    const chrome = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140 Safari/537.36';
    const safari17 = 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15';
    const safari26 = 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/26.1 Safari/605.1.15';
    expect(ortFiles(chrome, 'Google Inc.', true).mjs).toBe('ort-wasm-simd-threaded.asyncify.mjs');
    expect(ortFiles(safari17, 'Apple Computer, Inc.', false)).toEqual({ mjs: 'ort-wasm-simd-threaded.mjs', wasm: 'ort-wasm-simd-threaded.wasm' });
    expect(ortFiles(safari17, 'Apple Computer, Inc.', true).wasm).toBe('ort-wasm-simd-threaded.asyncify.wasm');
    expect(ortFiles(safari26, 'Apple Computer, Inc.', false).wasm).toBe('ort-wasm-simd-threaded.asyncify.wasm');
  });
});

describe('download progress', () => {
  it('aggregates per-file events', () => {
    const t = createProgressTracker();
    t.update({ status: 'initiate', file: 'config.json' });
    t.update({ status: 'progress', file: 'encoder.onnx', loaded: 50, total: 100 });
    let s = t.update({ status: 'progress', file: 'decoder.onnx', loaded: 0, total: 300 });
    expect(s).toMatchObject({ loaded: 50, total: 400, percent: 13 });
    t.update({ status: 'progress', file: 'encoder.onnx', loaded: 20, total: 100 }); // never goes backwards
    s = t.update({ status: 'done', file: 'decoder.onnx' });
    expect(s).toMatchObject({ loaded: 350, total: 400, percent: 88, filesDone: 1 });
    expect(t.update(null).total).toBe(400);
  });
  it('formats bytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(250 * 1024 * 1024)).toBe('250 MB');
    expect(formatBytes(3.2 * 1024 ** 3)).toBe('3.2 GB');
  });
});

describe('model cache listing', () => {
  it('groups cached files by repo', () => {
    expect(repoFromCacheUrl('https://huggingface.co/onnx-community/whisper-base/resolve/main/onnx/encoder_model.onnx')).toBe('onnx-community/whisper-base');
    expect(repoFromCacheUrl('https://lance6x5.github.io/private-transcriber/ort/x.wasm')).toBeNull();
    expect(repoFromCacheUrl('not a url')).toBeNull();
    const g = groupCacheEntries([
      { url: 'https://huggingface.co/onnx-community/whisper-tiny/resolve/main/config.json', size: 2 },
      { url: 'https://huggingface.co/onnx-community/whisper-small/resolve/main/onnx/a.onnx', size: 900 },
      { url: 'https://huggingface.co/onnx-community/whisper-tiny/resolve/main/onnx/a.onnx', size: 40 },
      { url: 'https://example.com/other', size: 5 },
    ]);
    expect(g).toEqual([
      { repo: 'onnx-community/whisper-small', files: 1, bytes: 900 },
      { repo: 'onnx-community/whisper-tiny', files: 2, bytes: 42 },
    ]);
  });
});

describe('SEO and CSP', () => {
  it('FAQ JSON-LD mirrors the visible FAQ', () => {
    const ld = faqJsonLd();
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity.length).toBe(FAQ.length);
    expect(ld.mainEntity[0]).toEqual({ '@type': 'Question', name: FAQ[0].q, acceptedAnswer: { '@type': 'Answer', text: FAQ[0].a } });
  });
  it('CSP allows only the app, Hugging Face model hosts and the BYOK providers', () => {
    const csp = buildCsp();
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain(`connect-src ${CONNECT_SRC.join(' ')}`);
    expect(csp).not.toMatch(/jsdelivr|unpkg|abacus|https:\s|\*/);
    for (const h of MODEL_HOSTS) expect(h).toMatch(/^https:\/\/([a-z0-9-]+\.)*(huggingface\.co|hf\.co)$/);
  });
});
