/**
 * Audio helpers: decode any browser-supported audio/video file with the Web
 * Audio API and turn it into 16 kHz mono Float32 PCM for Whisper.
 * Everything happens locally; nothing is uploaded.
 */
import { SAMPLE_RATE } from './models.js';

export const ACCEPT = 'audio/*,video/mp4,video/webm,video/quicktime,.mp3,.m4a,.wav,.webm,.mp4,.ogg,.oga,.flac,.aac,.opus';

/** Average all channels into one. */
export function downmix(channels) {
  if (!channels.length) return new Float32Array(0);
  if (channels.length === 1) return channels[0];
  const n = channels[0].length;
  const out = new Float32Array(n);
  for (const ch of channels) for (let i = 0; i < n; i++) out[i] += ch[i];
  const k = 1 / channels.length;
  for (let i = 0; i < n; i++) out[i] *= k;
  return out;
}

/**
 * Resample with box-filter averaging when downsampling (cheap anti-aliasing)
 * and linear interpolation when upsampling. Used as a fallback when
 * OfflineAudioContext can't do it, and in tests.
 */
export function resample(data, fromRate, toRate) {
  if (fromRate === toRate) return data;
  const ratio = fromRate / toRate;
  const outLen = Math.max(0, Math.floor(data.length / ratio));
  const out = new Float32Array(outLen);
  if (ratio > 1) {
    for (let i = 0; i < outLen; i++) {
      const a = Math.floor(i * ratio);
      const b = Math.min(data.length, Math.max(a + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let j = a; j < b; j++) sum += data[j];
      out[i] = sum / (b - a);
    }
  } else {
    for (let i = 0; i < outLen; i++) {
      const x = i * ratio;
      const a = Math.floor(x);
      const b = Math.min(a + 1, data.length - 1);
      const t = x - a;
      out[i] = data[a] * (1 - t) + data[b] * t;
    }
  }
  return out;
}

function channelsOf(buffer) {
  const list = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) list.push(buffer.getChannelData(c));
  return list;
}

/**
 * Decode a File/Blob to 16 kHz mono PCM.
 * decodeAudioData on a 16 kHz OfflineAudioContext resamples while decoding,
 * which keeps memory low for long files.
 * @returns {Promise<{ pcm: Float32Array, duration: number }>}
 */
export async function decodeToPcm(blob) {
  const bytes = await blob.arrayBuffer();
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  let buffer;
  try {
    const ctx = new OAC(1, 1, SAMPLE_RATE);
    buffer = await ctx.decodeAudioData(bytes);
  } catch {
    // Some browsers refuse a 16 kHz context: decode at the native rate instead.
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) throw new Error('This browser cannot decode audio.');
    const ctx = new AC();
    try {
      // decodeAudioData detaches its input, so read the file again.
      buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    } catch {
      throw new Error("This file's audio couldn't be decoded. Try MP3, M4A, WAV, WebM or MP4.");
    } finally {
      ctx.close?.();
    }
  }
  const mono = downmix(channelsOf(buffer));
  const pcm = buffer.sampleRate === SAMPLE_RATE ? new Float32Array(mono) : resample(mono, buffer.sampleRate, SAMPLE_RATE);
  return { pcm, duration: pcm.length / SAMPLE_RATE };
}

/** Pick a MediaRecorder container this browser supports. */
export function pickRecorderMime(isTypeSupported) {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  if (typeof isTypeSupported !== 'function') return '';
  return candidates.find((t) => {
    try {
      return isTypeSupported(t);
    } catch {
      return false;
    }
  }) || '';
}

/** 0..1 level from analyser time-domain bytes (128 = silence). */
export function levelFromBytes(bytes) {
  if (!bytes || !bytes.length) return 0;
  let sum = 0;
  for (let i = 0; i < bytes.length; i++) {
    const v = (bytes[i] - 128) / 128;
    sum += v * v;
  }
  // RMS mapped onto a perceptual-ish scale so normal speech fills ~half the meter.
  return Math.min(1, Math.sqrt(sum / bytes.length) * 3);
}

/** "1:05:09" / "4:09" for clocks and timers. */
export function formatClock(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(r).padStart(2, '0')}`;
}

/**
 * Waveform overview for the tape strip: `buckets` peak values (0–100) from
 * 16 kHz mono PCM. Peaks are scaled to the loudest bucket and square-rooted so
 * quiet speech still shows. Small enough to keep with a saved transcript.
 */
export function computePeaks(pcm, buckets = 240) {
  const n = Math.max(1, Math.floor(buckets));
  if (!pcm || !pcm.length) return [];
  const size = pcm.length / n;
  const raw = new Array(n).fill(0);
  for (let b = 0; b < n; b++) {
    const from = Math.floor(b * size);
    const to = Math.min(pcm.length, Math.max(from + 1, Math.floor((b + 1) * size)));
    let max = 0;
    for (let i = from; i < to; i++) {
      const v = Math.abs(pcm[i]);
      if (v > max) max = v;
    }
    raw[b] = max;
  }
  const top = Math.max(...raw);
  if (!top) return raw.map(() => 0);
  return raw.map((v) => Math.round(Math.sqrt(v / top) * 100));
}
