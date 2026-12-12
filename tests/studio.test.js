import { describe, it, expect } from 'vitest';
import { computePeaks } from '../src/lib/audio.js';
import { cleanSegments, cleanSpeaker, cleanTranscript, cleanPeaks, listSpeakers, renameSpeaker, buildBackup, parseBackup } from '../src/lib/transcripts.js';
import { toTxt, toMarkdown, toSrt, toVtt, speakerTurns, plainText } from '../src/lib/formats.js';
import { estimateSecondsLeft, formatTimeLeft } from '../src/lib/progress.js';

const CAST = [
  { start: 0, end: 2, text: 'Welcome to the show.', speaker: 'Host' },
  { start: 2, end: 4, text: 'Glad to be here.', speaker: 'Guest' },
  { start: 4, end: 6, text: 'Let us begin.', speaker: 'Host' },
  { start: 6, end: 8, text: 'Right away.', speaker: 'Host' },
  { start: 8, end: 9, text: 'Unattributed line.' },
];

describe('tape waveform peaks', () => {
  it('returns one 0–100 value per bucket, scaled to the loudest part', () => {
    const pcm = new Float32Array(1600);
    pcm.fill(0.5, 0, 400); // loud first quarter
    pcm.fill(0.125, 400, 800); // a quarter as loud
    const peaks = computePeaks(pcm, 4);
    expect(peaks).toEqual([100, 50, 0, 0]);
  });
  it('handles silence, empty input and more buckets than samples', () => {
    expect(computePeaks(new Float32Array(10), 5)).toEqual([0, 0, 0, 0, 0]);
    expect(computePeaks(new Float32Array(0), 5)).toEqual([]);
    expect(computePeaks(Float32Array.from([0, 1, 0]), 6)).toHaveLength(6);
  });
  it('sanitises stored peaks', () => {
    expect(cleanPeaks([150, -3, 'x', 42.6])).toEqual([100, 0, 0, 43]);
    expect(cleanPeaks('nope')).toEqual([]);
    expect(cleanPeaks(new Array(900).fill(5))).toHaveLength(400);
    expect(cleanTranscript({ peaks: [1, 2, 3] }).peaks).toEqual([1, 2, 3]);
    expect(cleanTranscript({}).peaks).toEqual([]);
  });
});

describe('speaker cues', () => {
  it('keeps a trimmed single-line speaker on segments and drops empty ones', () => {
    const segs = cleanSegments([{ start: 0, text: 'a', speaker: '  Ana \n Lee ' }, { start: 1, text: 'b', speaker: '   ' }, { start: 2, text: 'c', speaker: 7 }]);
    expect(segs[0].speaker).toBe('Ana Lee');
    expect('speaker' in segs[1]).toBe(false);
    expect('speaker' in segs[2]).toBe(false);
    expect(cleanSpeaker('x'.repeat(100))).toHaveLength(60);
  });
  it('old transcripts without speakers load unchanged', () => {
    const rec = cleanTranscript({ id: 'old', title: 'Old', segments: [{ start: 0, end: 1, text: 'hi' }] });
    expect(rec.segments).toEqual([{ id: 1, start: 0, end: 1, text: 'hi' }]);
  });
  it('lists speakers by how often they speak and renames one everywhere', () => {
    expect(listSpeakers(CAST)).toEqual(['Host', 'Guest']);
    const renamed = renameSpeaker(CAST, 'Host', 'Mara');
    expect(listSpeakers(renamed)).toEqual(['Mara', 'Guest']);
    expect(renamed[1]).toBe(CAST[1]);
    const cleared = renameSpeaker(CAST, 'Guest', '  ');
    expect('speaker' in cleared[1]).toBe(false);
  });
  it('survives a backup round trip', () => {
    const doc = buildBackup([{ id: 'c', title: 'Cast', segments: CAST, peaks: [10, 20] }], '1.1.0');
    const back = parseBackup(JSON.stringify(doc)).transcripts[0];
    expect(back.segments.map((s) => s.speaker)).toEqual(['Host', 'Guest', 'Host', 'Host', undefined]);
    expect(back.peaks).toEqual([10, 20]);
  });
});

describe('exports with speakers', () => {
  const t = { title: 'Show', segments: CAST };
  it('TXT puts the name after the timecode, and groups turns without timecodes', () => {
    expect(toTxt(t).split('\n')[0]).toBe('[0:00] Host: Welcome to the show.');
    expect(toTxt(t).split('\n')[4]).toBe('[0:08] Unattributed line.');
    expect(toTxt(t, { timestamps: false })).toBe('Host: Welcome to the show.\n\nGuest: Glad to be here.\n\nHost: Let us begin. Right away.\n\nUnattributed line.\n');
  });
  it('Markdown bolds the speaker name and escapes markup in it', () => {
    const md = toMarkdown({ ...t, segments: [{ start: 0, end: 1, text: 'Hi', speaker: 'Dr *Who*' }] });
    expect(md).toContain('**[0:00]** **Dr \\*Who\\*:** Hi');
  });
  it('SRT prefixes the name; WebVTT uses voice tags', () => {
    expect(toSrt(CAST)).toContain('00:00:00,000 --> 00:00:02,000\nHost: Welcome to the show.');
    const vtt = toVtt([{ start: 0, end: 1, text: 'Hi', speaker: 'A<b>' }, { start: 1, end: 2, text: 'Plain' }]);
    expect(vtt).toContain('<v Ab>Hi');
    expect(vtt).toContain('00:00:01.000 --> 00:00:02.000\nPlain');
  });
  it('merges consecutive lines by the same speaker into turns', () => {
    expect(speakerTurns(CAST).map((x) => x.speaker)).toEqual(['Host', 'Guest', 'Host', '']);
  });
  it('summary and search text stay speaker-free', () => {
    expect(plainText(CAST)).toBe('Welcome to the show. Glad to be here. Let us begin. Right away. Unattributed line.');
  });
});

describe('time left estimate', () => {
  it('uses the average time per finished section', () => {
    expect(estimateSecondsLeft(1000, 2, 10, 1000 + 20000)).toBe(80);
    expect(estimateSecondsLeft(1000, 0, 10, 5000)).toBeNull();
    expect(estimateSecondsLeft(0, 2, 10)).toBeNull();
    expect(estimateSecondsLeft(1000, 10, 10, 9000)).toBeNull();
  });
  it('words it plainly', () => {
    expect(formatTimeLeft(null)).toBe('');
    expect(formatTimeLeft(30)).toBe('Less than a minute left');
    expect(formatTimeLeft(170)).toBe('About 3 min left');
    expect(formatTimeLeft(3600 + 600)).toBe('About 1 h 10 min left');
    expect(formatTimeLeft(7200)).toBe('About 2 h left');
  });
});
