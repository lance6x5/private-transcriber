import { describe, it, expect } from 'vitest';
import { downmix, resample, levelFromBytes, pickRecorderMime, formatClock } from '../src/lib/audio.js';
import { planChunks, rms, isSilent, normalizeAsrOutput, stitchSegments, maxDurationSec } from '../src/lib/chunking.js';

const SR = 16000;
const sine = (n, rate, freq = 440, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / rate));

describe('downmix and resample', () => {
  it('averages channels', () => {
    const out = downmix([Float32Array.from([1, 0, -1]), Float32Array.from([0, 0, 1])]);
    expect(Array.from(out)).toEqual([0.5, 0, 0]);
    const mono = Float32Array.from([0.1]);
    expect(downmix([mono])).toBe(mono);
    expect(downmix([]).length).toBe(0);
  });
  it('downsamples 48 kHz to 16 kHz with the right length and level', () => {
    const src = sine(48000, 48000, 440);
    const out = resample(src, 48000, SR);
    expect(out.length).toBe(16000);
    expect(Math.abs(rms(out) - rms(src))).toBeLessThan(0.02);
  });
  it('box filter removes a tone above the new Nyquist frequency', () => {
    // 12 kHz at 48 kHz has exactly 4 samples per cycle; averaging 3 at a time leaves little energy.
    const out = resample(sine(48000, 48000, 12000), 48000, SR);
    expect(rms(out)).toBeLessThan(0.25);
  });
  it('upsamples 8 kHz to 16 kHz by interpolation', () => {
    const out = resample(Float32Array.from([0, 1, 0, -1]), 8000, SR);
    expect(out.length).toBe(8);
    expect(out[1]).toBeCloseTo(0.5, 5);
    expect(resample(Float32Array.from([1, 2]), SR, SR).length).toBe(2);
  });
});

describe('recorder helpers', () => {
  it('maps analyser bytes to a 0..1 level', () => {
    expect(levelFromBytes(new Uint8Array(64).fill(128))).toBe(0);
    expect(levelFromBytes(Uint8Array.from({ length: 64 }, (_, i) => (i % 2 ? 255 : 0)))).toBe(1);
    expect(levelFromBytes(null)).toBe(0);
  });
  it('picks a supported container', () => {
    expect(pickRecorderMime((t) => t === 'audio/mp4')).toBe('audio/mp4');
    expect(pickRecorderMime(() => true)).toBe('audio/webm;codecs=opus');
    expect(pickRecorderMime(() => false)).toBe('');
    expect(pickRecorderMime(undefined)).toBe('');
  });
  it('formats clocks', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65.9)).toBe('1:05');
    expect(formatClock(3725)).toBe('1:02:05');
  });
});

describe('chunk planning', () => {
  it('a short file is one chunk', () => {
    const plan = planChunks(10 * SR, SR);
    expect(plan.length).toBe(1);
    expect(plan[0]).toEqual({ index: 0, start: 0, end: 10 * SR, ownStart: 0, ownEnd: 10 });
  });
  it('long audio uses 30 s windows stepping 25 s with 5 s overlap', () => {
    const plan = planChunks(70 * SR, SR);
    expect(plan.map((c) => [c.start / SR, c.end / SR])).toEqual([
      [0, 30],
      [25, 55],
      [50, 70],
    ]);
    // ownership splits each overlap in the middle and covers the whole timeline
    expect(plan.map((c) => [c.ownStart, c.ownEnd])).toEqual([
      [0, 27.5],
      [27.5, 52.5],
      [52.5, 70],
    ]);
  });
  it('exactly 30 s is one chunk; empty audio none; bad overlap throws', () => {
    expect(planChunks(30 * SR, SR).length).toBe(1);
    expect(planChunks(0, SR)).toEqual([]);
    expect(() => planChunks(SR, SR, { windowSec: 10, overlapSec: 10 })).toThrow();
  });
  it('every sample is inside some window, for many lengths', () => {
    for (const sec of [1, 29.9, 30.1, 55, 56, 125.3, 3600]) {
      const n = Math.round(sec * SR);
      const plan = planChunks(n, SR);
      expect(plan[0].start).toBe(0);
      expect(plan[plan.length - 1].end).toBe(n);
      for (let i = 1; i < plan.length; i++) expect(plan[i].start).toBeLessThan(plan[i - 1].end);
      for (const c of plan) expect(c.end - c.start).toBeLessThanOrEqual(30 * SR);
    }
  });
});

describe('silence detection', () => {
  it('flags silence and keeps speech-level audio', () => {
    expect(isSilent(new Float32Array(SR))).toBe(true);
    expect(isSilent(sine(SR, SR, 200, 0.001))).toBe(true);
    expect(isSilent(sine(SR, SR, 200, 0.1))).toBe(false);
    expect(rms([])).toBe(0);
  });
});

describe('ASR output normalisation', () => {
  it('trims text, fills a missing end and drops empty chunks', () => {
    const out = normalizeAsrOutput(
      { text: 'x', chunks: [{ timestamp: [0, 4.2], text: '  Hello   there ' }, { timestamp: [4.2, null], text: ' world' }, { timestamp: [9, 9.5], text: '  ' }] },
      28
    );
    expect(out).toEqual([
      { start: 0, end: 4.2, text: 'Hello there' },
      { start: 4.2, end: 28, text: 'world' },
    ]);
  });
  it('falls back to the plain text when there are no chunks', () => {
    expect(normalizeAsrOutput({ text: ' Hi ' }, 3)).toEqual([{ start: 0, end: 3, text: 'Hi' }]);
    expect(normalizeAsrOutput(null, 3)).toEqual([]);
  });
});

describe('stitching', () => {
  const plan = planChunks(60 * SR, SR); // [0-30], [25-55], [50-60]
  it('keeps each overlapping sentence once, from the window that owns its midpoint', () => {
    const results = [
      { chunk: plan[0], segments: [{ start: 0, end: 10, text: 'One.' }, { start: 10, end: 26, text: 'Two.' }, { start: 26, end: 30, text: 'Three' }] },
      // window 2 starts at 25 s: "Three." at 26-29 absolute, then "Four."
      { chunk: plan[1], segments: [{ start: 1, end: 4, text: 'Three.' }, { start: 4, end: 20, text: 'Four.' }, { start: 26, end: 30, text: 'Fi' }] },
      { chunk: plan[2], segments: [{ start: 1, end: 8, text: 'Five.' }] },
    ];
    const out = stitchSegments(results, SR);
    expect(out.map((s) => s.text)).toEqual(['One.', 'Two.', 'Three.', 'Four.', 'Five.']);
    expect(out.map((s) => s.start)).toEqual([0, 10, 26, 29, 51]);
    expect(out.map((s) => s.id)).toEqual([1, 2, 3, 4, 5]);
  });
  it('removes duplicates heard by both windows and never overlaps segments', () => {
    const results = [
      { chunk: plan[0], segments: [{ start: 20, end: 27, text: 'Same words here.' }] },
      { chunk: plan[1], segments: [{ start: 1.5, end: 4, text: 'same words here' }, { start: 2, end: 6, text: 'Next.' }] },
    ];
    const out = stitchSegments(results, SR);
    expect(out.map((s) => s.text)).toEqual(['Same words here.', 'Next.']);
    for (let i = 1; i < out.length; i++) expect(out[i].start).toBeGreaterThanOrEqual(out[i - 1].end);
  });
  it('handles skipped (silent) windows', () => {
    const out = stitchSegments([{ chunk: plan[0], segments: [] }, { chunk: plan[1], segments: [{ start: 10, end: 12, text: 'Hi' }] }], SR);
    expect(out).toEqual([{ id: 1, start: 35, end: 37, text: 'Hi' }]);
  });
  it('limits duration by device memory', () => {
    expect(maxDurationSec(2)).toBe(3600);
    expect(maxDurationSec(undefined)).toBe(7200);
    expect(maxDurationSec(8)).toBe(14400);
  });
});
