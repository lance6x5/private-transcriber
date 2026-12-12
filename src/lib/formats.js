/**
 * Transcript export formats: TXT, Markdown, SRT and WebVTT.
 * A transcript is { title, createdAt, duration, language, model, task, segments: [{ start, end, text }] }.
 */
import { languageName } from './languages.js';

const pad = (n, w = 2) => String(n).padStart(w, '0');

/**
 * @param {number} sec
 * @param {'srt'|'vtt'|'clock'} style
 *   srt: 00:01:02,345  vtt: 00:01:02.345  clock: 1:02 or 1:01:02
 */
export function formatTimestamp(sec, style = 'clock') {
  const totalMs = Math.max(0, Math.round((Number(sec) || 0) * 1000));
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  if (style === 'srt') return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
  if (style === 'vtt') return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}`;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const usable = (segments) => (segments || []).filter((s) => clean(s.text));

/** Make sure every cue has a positive duration and doesn't run past the next one. */
export function cueTimes(segments) {
  const segs = usable(segments);
  return segs.map((s, i) => {
    const start = Math.max(0, Number(s.start) || 0);
    let end = Number(s.end) || 0;
    const next = segs[i + 1];
    if (end <= start) end = start + 1;
    if (next && end > Number(next.start) && Number(next.start) > start) end = Number(next.start);
    const speaker = clean(s.speaker);
    return speaker ? { start, end, text: clean(s.text), speaker } : { start, end, text: clean(s.text) };
  });
}

/** Plain text. With timestamps: "[1:02] text" per line; without: paragraphs. */
export function toTxt(t, { timestamps = true } = {}) {
  const segs = usable(t.segments);
  if (!timestamps) {
    if (!segs.some((s) => clean(s.speaker))) return segs.map((s) => clean(s.text)).join(' ').trim() + '\n';
    return speakerTurns(segs).map((t) => cue(t.speaker) + t.text).join('\n\n') + '\n';
  }
  return segs.map((s) => `[${formatTimestamp(s.start)}] ${cue(s.speaker)}${clean(s.text)}`).join('\n') + '\n';
}

/** Markdown with a small metadata block and timestamped lines. */
export function toMarkdown(t) {
  const lines = [`# ${clean(t.title) || 'Transcript'}`, ''];
  const meta = [];
  if (t.createdAt) meta.push(`- **Date:** ${new Date(t.createdAt).toISOString().slice(0, 10)}`);
  if (t.duration) meta.push(`- **Length:** ${formatTimestamp(t.duration)}`);
  if (t.language) meta.push(`- **Language:** ${languageName(t.language)}${t.task === 'translate' ? ' (translated to English)' : ''}`);
  if (t.model) meta.push(`- **Model:** Whisper ${t.model} (transcribed on-device with Hushscribe)`);
  if (meta.length) lines.push(...meta, '');
  if (t.summary && clean(t.summary)) lines.push('## Summary', '', String(t.summary).trim(), '');
  lines.push('## Transcript', '');
  for (const s of usable(t.segments)) {
    const who = clean(s.speaker) ? `**${clean(s.speaker).replace(/[*_\\]/g, (m) => '\\' + m)}:** ` : '';
    lines.push(`**[${formatTimestamp(s.start)}]** ${who}${escapeMd(clean(s.text))}  `);
  }
  return lines.join('\n').replace(/ {2}$/, '') + '\n';
}

function escapeMd(text) {
  // Stop a line that starts with "#", "-", ">" or "1." from turning into markup.
  return text.replace(/^([#>\-+*]|\d+\.)/, '\\$1');
}

export function toSrt(segments) {
  return cueTimes(segments)
    .map((c, i) => `${i + 1}\n${formatTimestamp(c.start, 'srt')} --> ${formatTimestamp(c.end, 'srt')}\n${cue(c.speaker)}${c.text}\n`)
    .join('\n');
}

export function toVtt(segments) {
  const body = cueTimes(segments)
    .map((c) => `${formatTimestamp(c.start, 'vtt')} --> ${formatTimestamp(c.end, 'vtt')}\n${c.speaker ? `<v ${c.speaker.replace(/[<>&]/g, '')}>` : ''}${c.text.replace(/-->/g, '->')}\n`)
    .join('\n');
  return `WEBVTT\n\n${body}`;
}

/** "Name: " prefix for a speaker cue, or "" without one. */
function cue(speaker) {
  const name = clean(speaker);
  return name ? `${name}: ` : '';
}

/** Consecutive segments by the same speaker merged into one turn. */
export function speakerTurns(segments) {
  const turns = [];
  for (const s of usable(segments)) {
    const speaker = clean(s.speaker);
    const last = turns[turns.length - 1];
    if (last && last.speaker === speaker) last.text += ' ' + clean(s.text);
    else turns.push({ speaker, start: Number(s.start) || 0, text: clean(s.text) });
  }
  return turns;
}

/** Plain transcript text used for summaries (no timestamps). */
export function plainText(segments) {
  return usable(segments).map((s) => clean(s.text)).join(' ').trim();
}

/** A safe file name from a title. */
export function fileBase(title) {
  const base = clean(title).replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '-').slice(0, 60);
  return base || 'transcript';
}

export const EXPORTS = [
  { id: 'txt', label: 'TXT', ext: 'txt', mime: 'text/plain', build: (t) => toTxt(t) },
  { id: 'md', label: 'Markdown', ext: 'md', mime: 'text/markdown', build: (t) => toMarkdown(t) },
  { id: 'srt', label: 'SRT subtitles', ext: 'srt', mime: 'application/x-subrip', build: (t) => toSrt(t.segments) },
  { id: 'vtt', label: 'WebVTT subtitles', ext: 'vtt', mime: 'text/vtt', build: (t) => toVtt(t.segments) },
];
