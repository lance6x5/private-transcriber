/**
 * Long-audio handling: split 16 kHz mono PCM into overlapping windows that
 * Whisper can handle (30 s max), then stitch the per-window segments back
 * into one timeline without duplicated words at the seams.
 *
 * Stitching rule: the overlap between window i and i+1 is split in half.
 * Window i "owns" time up to the middle of that overlap, window i+1 owns the
 * rest. A segment is kept only by the window that owns its midpoint, so a
 * sentence spoken across a seam is kept once (from the window that heard
 * most of it), never twice.
 */

export const WINDOW_SEC = 30;
export const OVERLAP_SEC = 5;

/**
 * @param {number} totalSamples
 * @param {number} sampleRate
 * @param {{ windowSec?: number, overlapSec?: number }} [opts]
 * @returns {{ index: number, start: number, end: number, ownStart: number, ownEnd: number }[]}
 *   start/end are sample offsets; ownStart/ownEnd are seconds.
 */
export function planChunks(totalSamples, sampleRate, { windowSec = WINDOW_SEC, overlapSec = OVERLAP_SEC } = {}) {
  if (!(totalSamples > 0)) return [];
  if (!(overlapSec >= 0) || overlapSec >= windowSec) throw new Error('overlapSec must be between 0 and windowSec');
  const win = Math.round(windowSec * sampleRate);
  const step = Math.round((windowSec - overlapSec) * sampleRate);
  const chunks = [];
  let start = 0;
  for (;;) {
    const end = Math.min(start + win, totalSamples);
    chunks.push({ index: chunks.length, start, end });
    if (end >= totalSamples) break;
    start += step;
  }
  const total = totalSamples / sampleRate;
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    c.ownStart = i === 0 ? 0 : (chunks[i - 1].end / sampleRate + c.start / sampleRate) / 2;
    c.ownEnd = total;
  }
  for (let i = 0; i < chunks.length - 1; i++) chunks[i].ownEnd = chunks[i + 1].ownStart;
  return chunks;
}

/** Root-mean-square level of a block of samples (0..1). */
export function rms(samples) {
  if (!samples || !samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

/**
 * True if a window is effectively silent (about -50 dBFS). Whisper tends to
 * invent text ("Thank you.") for silence, so silent windows are skipped.
 */
export function isSilent(samples, threshold = 0.003) {
  return rms(samples) < threshold;
}

const round2 = (x) => Math.round(x * 100) / 100;

/**
 * Normalise a Transformers.js ASR result ({ text, chunks: [{ timestamp: [s, e], text }] })
 * into segments relative to the window: [{ start, end, text }]. A missing end
 * timestamp (speech running past the window) becomes the window duration.
 */
export function normalizeAsrOutput(out, windowDurationSec) {
  const list = Array.isArray(out?.chunks) && out.chunks.length ? out.chunks : out?.text ? [{ timestamp: [0, windowDurationSec], text: out.text }] : [];
  const segs = [];
  for (const c of list) {
    const text = String(c.text || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    let [s, e] = Array.isArray(c.timestamp) ? c.timestamp : [0, null];
    s = Number.isFinite(s) ? Math.max(0, s) : 0;
    e = Number.isFinite(e) ? e : windowDurationSec;
    if (e < s) e = s;
    segs.push({ start: round2(Math.min(s, windowDurationSec)), end: round2(Math.min(e, windowDurationSec)), text });
  }
  return segs;
}

const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Merge per-window results into one absolute timeline.
 * @param {{ chunk: { start: number, ownStart: number, ownEnd: number }, segments: { start: number, end: number, text: string }[] }[]} results
 * @param {number} sampleRate
 */
export function stitchSegments(results, sampleRate) {
  const kept = [];
  for (const { chunk, segments } of results) {
    const offset = chunk.start / sampleRate;
    for (const s of segments || []) {
      const start = offset + s.start;
      const end = offset + s.end;
      const mid = (start + end) / 2;
      if (mid >= chunk.ownStart && mid < chunk.ownEnd) kept.push({ start, end, text: s.text });
    }
  }
  kept.sort((a, b) => a.start - b.start);
  const out = [];
  for (const s of kept) {
    const prev = out[out.length - 1];
    if (prev && s.start < prev.end) {
      // Same words heard by both windows: keep one copy.
      if (norm(prev.text) === norm(s.text) || norm(prev.text).endsWith(norm(s.text))) continue;
      s.start = Math.min(prev.end, s.end);
    }
    out.push({ start: round2(s.start), end: round2(Math.max(s.end, s.start)), text: s.text });
  }
  return out.map((s, i) => ({ id: i + 1, ...s }));
}

/** Longest audio we accept, based on device memory (16 kHz Float32 = 230 MB per hour). */
export function maxDurationSec(deviceMemoryGB) {
  const gb = Number(deviceMemoryGB) || 4;
  if (gb <= 2) return 60 * 60;
  if (gb <= 4) return 2 * 60 * 60;
  return 4 * 60 * 60;
}
