/**
 * Transcript records and the JSON backup format.
 * Backups never contain audio (it can be large and is optional anyway).
 */
import { isLanguageCode } from './languages.js';

export const BACKUP_FORMAT = 'hushscribe.transcripts';
export const SCHEMA_VERSION = 1;
const MAX_TEXT = 20000; // per segment
const MAX_SEGMENTS = 50000;
const MAX_SPEAKER = 60;
const MAX_PEAKS = 400;

export function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Default title such as "Recording – 27 Nov 2026, 14:05". */
export function defaultTitle(kind, date = new Date(), fileName = '') {
  if (fileName) return fileName.replace(/\.[a-z0-9]{1,5}$/i, '').slice(0, 120);
  const d = date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const t = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${kind === 'recording' ? 'Recording' : 'Transcript'} – ${d}, ${t}`;
}

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v, max = 500) => (typeof v === 'string' ? v.slice(0, max) : '');

/** A speaker cue: a short single-line name ("" when absent). */
export function cleanSpeaker(v) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, MAX_SPEAKER) : '';
}

/** Speaker names used in a transcript, most frequent first (ties: first appearance). */
export function listSpeakers(segments) {
  const counts = new Map();
  for (const s of segments || []) {
    const name = cleanSpeaker(s?.speaker);
    if (name) counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

/** Rename one speaker everywhere (an empty name clears the cue). */
export function renameSpeaker(segments, from, to) {
  const name = cleanSpeaker(to);
  return (segments || []).map((s) => {
    if (cleanSpeaker(s.speaker) !== from) return s;
    const { speaker, ...rest } = s;
    return name ? { ...rest, speaker: name } : rest;
  });
}

/** Waveform peaks kept with a transcript (see computePeaks in audio.js). */
export function cleanPeaks(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_PEAKS).map((v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0))));
}

/** Sanitise segments from any source (worker output, edits, imports). */
export function cleanSegments(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_SEGMENTS).flatMap((s, i) => {
    if (!s || typeof s !== 'object') return [];
    const start = Math.max(0, num(s.start));
    const end = Math.max(start, num(s.end, start));
    const seg = { id: num(s.id, i + 1), start, end, text: str(s.text, MAX_TEXT) };
    const speaker = cleanSpeaker(s.speaker);
    if (speaker) seg.speaker = speaker;
    return [seg];
  });
}

/** Sanitise one transcript record (drops unknown fields; audio handled separately). */
export function cleanTranscript(t) {
  if (!t || typeof t !== 'object') return null;
  const segments = cleanSegments(t.segments);
  const now = Date.now();
  return {
    id: str(t.id, 100) || newId(),
    title: str(t.title, 200) || 'Untitled transcript',
    createdAt: num(t.createdAt, now),
    updatedAt: num(t.updatedAt, now),
    duration: Math.max(0, num(t.duration)),
    language: t.language === 'auto' || isLanguageCode(t.language) ? t.language : '',
    task: t.task === 'translate' ? 'translate' : 'transcribe',
    model: ['tiny', 'base', 'small'].includes(t.model) ? t.model : '',
    device: t.device === 'webgpu' ? 'webgpu' : t.device === 'wasm' ? 'wasm' : '',
    source: t.source === 'recording' ? 'recording' : 'file',
    summary: str(t.summary, 50000),
    peaks: cleanPeaks(t.peaks),
    segments,
  };
}

/** Build the export document. */
export function buildBackup(transcripts, appVersion) {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    appVersion: String(appVersion || ''),
    exportedAt: new Date().toISOString(),
    note: 'Audio is never included in backups.',
    transcripts: transcripts.map((t) => cleanTranscript(t)),
  };
}

/**
 * Validate and sanitise an imported document.
 * @returns {{ transcripts: object[] }} or throws an Error with a friendly message.
 */
export function parseBackup(json) {
  let doc = json;
  if (typeof json === 'string') {
    try {
      doc = JSON.parse(json);
    } catch {
      throw new Error('That file is not valid JSON.');
    }
  }
  if (!doc || typeof doc !== 'object') throw new Error('That file is not a Hushscribe backup.');
  if (doc.format !== BACKUP_FORMAT) throw new Error('That file is not a Hushscribe backup.');
  if (Number(doc.schemaVersion) > SCHEMA_VERSION) throw new Error('This backup was made by a newer version of Hushscribe. Update the app and try again.');
  if (!Array.isArray(doc.transcripts)) throw new Error('The backup has no transcripts list.');
  return { transcripts: doc.transcripts.map(cleanTranscript).filter(Boolean) };
}

/** Merge imported transcripts: same id -> keep the newer one. */
export function mergeTranscripts(existing, incoming) {
  const map = new Map(existing.map((t) => [t.id, t]));
  let added = 0;
  let updated = 0;
  for (const t of incoming) {
    const cur = map.get(t.id);
    if (!cur) {
      map.set(t.id, t);
      added++;
    } else if (t.updatedAt > cur.updatedAt) {
      map.set(t.id, { ...t, audio: cur.audio, audioType: cur.audioType });
      updated++;
    }
  }
  return { list: [...map.values()], added, updated };
}
