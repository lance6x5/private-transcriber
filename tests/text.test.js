import { describe, it, expect } from 'vitest';
import { formatTimestamp, toTxt, toMarkdown, toSrt, toVtt, cueTimes, plainText, fileBase, EXPORTS } from '../src/lib/formats.js';
import { countMatches, replaceAll, matchingSegments, escapeRegExp } from '../src/lib/findReplace.js';

const T = {
  title: 'Team sync',
  createdAt: Date.UTC(2026, 10, 27, 9, 0),
  duration: 75.5,
  language: 'en',
  model: 'base',
  task: 'transcribe',
  segments: [
    { start: 0, end: 4.25, text: ' Hello everyone. ' },
    { start: 4.25, end: 4.25, text: 'Quick update.' },
    { start: 6, end: 9, text: '   ' },
    { start: 61.5, end: 75.5, text: '# not a heading --> ok' },
  ],
};

describe('timestamps', () => {
  it('formats SRT, VTT and clock styles', () => {
    expect(formatTimestamp(3661.042, 'srt')).toBe('01:01:01,042');
    expect(formatTimestamp(3661.042, 'vtt')).toBe('01:01:01.042');
    expect(formatTimestamp(61.5)).toBe('1:01');
    expect(formatTimestamp(3661)).toBe('1:01:01');
    expect(formatTimestamp(-3, 'srt')).toBe('00:00:00,000');
  });
});

describe('exports', () => {
  it('TXT with and without timestamps skips empty segments', () => {
    expect(toTxt(T)).toBe('[0:00] Hello everyone.\n[0:04] Quick update.\n[1:01] # not a heading --> ok\n');
    expect(toTxt(T, { timestamps: false })).toBe('Hello everyone. Quick update. # not a heading --> ok\n');
  });
  it('cue times are positive and never overlap the next cue', () => {
    const cues = cueTimes(T.segments);
    expect(cues.length).toBe(3);
    // a zero-length segment gets 1 s
    expect(cues[1]).toEqual({ start: 4.25, end: 5.25, text: 'Quick update.' });
    for (const c of cues) expect(c.end).toBeGreaterThan(c.start);
  });
  it('SRT', () => {
    expect(toSrt(T.segments)).toBe(
      '1\n00:00:00,000 --> 00:00:04,250\nHello everyone.\n\n2\n00:00:04,250 --> 00:00:05,250\nQuick update.\n\n3\n00:01:01,500 --> 00:01:15,500\n# not a heading --> ok\n'
    );
  });
  it('VTT starts with WEBVTT and escapes the cue arrow in text', () => {
    const v = toVtt(T.segments);
    expect(v.startsWith('WEBVTT\n\n00:00:00.000 --> 00:00:04.250\nHello everyone.\n')).toBe(true);
    expect(v).toContain('# not a heading -> ok');
    expect(v.split('-->').length - 1).toBe(3);
  });
  it('Markdown has metadata, summary and escaped lines', () => {
    const md = toMarkdown({ ...T, summary: '## Summary\nAll good.' });
    expect(md.startsWith('# Team sync\n')).toBe(true);
    expect(md).toContain('- **Date:** 2026-11-27');
    expect(md).toContain('- **Length:** 1:15');
    expect(md).toContain('- **Language:** English');
    expect(md).toContain('All good.');
    expect(md).toContain('**[1:01]** \\# not a heading');
  });
  it('plain text, file names and export list', () => {
    expect(plainText(T.segments)).toBe('Hello everyone. Quick update. # not a heading --> ok');
    expect(fileBase('  My: call / notes? ')).toBe('My-call-notes');
    expect(fileBase('')).toBe('transcript');
    expect(EXPORTS.map((e) => e.ext)).toEqual(['txt', 'md', 'srt', 'vtt']);
    for (const e of EXPORTS) expect(typeof e.build(T)).toBe('string');
  });
});

describe('find and replace', () => {
  const segs = [
    { id: 1, text: 'The cat sat. Cat food.' },
    { id: 2, text: 'concatenate (cat) $1' },
    { id: 3, text: 'nothing' },
  ];
  it('counts case-insensitively by default', () => {
    expect(countMatches(segs, 'cat')).toBe(4);
    expect(countMatches(segs, 'cat', { matchCase: true })).toBe(3);
    expect(countMatches(segs, 'cat', { wholeWord: true })).toBe(3);
    expect(countMatches(segs, '')).toBe(0);
    expect(matchingSegments(segs, 'cat')).toEqual([0, 1]);
  });
  it('treats the search as plain text, not a regex', () => {
    expect(countMatches(segs, '(cat)')).toBe(1);
    expect(countMatches(segs, '$1')).toBe(1);
    expect(countMatches(segs, '.')).toBe(2);
    expect(escapeRegExp('a.b*c')).toBe('a\\.b\\*c');
  });
  it('replaces all matches literally and keeps untouched segments', () => {
    const r = replaceAll(segs, 'cat', '$&dog', { wholeWord: true });
    expect(r.count).toBe(3);
    expect(r.segments[0].text).toBe('The $&dog sat. $&dog food.');
    expect(r.segments[1].text).toBe('concatenate ($&dog) $1');
    expect(r.segments[2]).toBe(segs[2]);
    expect(segs[0].text).toBe('The cat sat. Cat food.');
  });
  it('whole-word works with accented letters', () => {
    expect(countMatches([{ text: 'café cafés caféine' }], 'café', { wholeWord: true })).toBe(1);
  });
});
