/**
 * Builds the optional bring-your-own-key "Summarize" request.
 * Only the transcript TEXT is ever sent (never audio, never timestamps, never
 * other transcripts) and only to the provider the user picked.
 */
import { plainText } from './formats.js';

export const SUMMARY_SYSTEM = [
  'You summarize transcripts of recordings such as meetings, interviews, lectures and voice notes.',
  'The transcript was produced by automatic speech recognition and may contain recognition errors; infer the intended words when obvious and never invent facts.',
  'Reply in the same language as the transcript, in Markdown, with exactly these three sections:',
  '## Summary (3-6 sentences)',
  '## Key decisions (bullet list; write "None recorded." if there are none)',
  '## Action items (bullet list as "- Owner: task (due date if mentioned)"; use "Unassigned" when no owner is named; write "None recorded." if there are none)',
].join('\n');

/** Rough token estimate (about 4 characters per token for English). */
export function estimateTokens(text) {
  return Math.ceil(String(text || '').length / 4);
}

/**
 * @param {{ title?: string, segments: { text: string }[] }} transcript
 * @returns {{ system: string, prompt: string, chars: number, tokens: number }}
 */
export function buildSummaryPrompt(transcript) {
  const text = plainText(transcript.segments);
  const title = String(transcript.title || '').trim();
  const prompt = `${title ? `Title: ${title}\n\n` : ''}Transcript:\n"""\n${text}\n"""`;
  return { system: SUMMARY_SYSTEM, prompt, chars: prompt.length, tokens: estimateTokens(SUMMARY_SYSTEM + prompt) };
}

/** Mask secrets in a header map for display: show only the last 4 characters. */
export function maskHeaders(headers = {}) {
  const secret = /^(x-api-key|authorization|x-goog-api-key)$/i;
  const out = {};
  for (const [k, v] of Object.entries(headers)) {
    if (!secret.test(k)) {
      out[k] = v;
      continue;
    }
    const s = String(v);
    const bearer = s.startsWith('Bearer ') ? 'Bearer ' : '';
    const raw = s.slice(bearer.length);
    out[k] = raw ? `${bearer}••••${raw.slice(-4)}` : s;
  }
  return out;
}

/**
 * The exact request that will be sent, for the preview panel: built with the
 * same provider.buildRequest() used by the real call, with the key masked.
 */
export function previewRequest(provider, { key, model, maxTokens, system, prompt }) {
  const { url, init } = provider.buildRequest({ key: key || '', model, maxTokens, system, prompt });
  let body = init.body;
  try {
    body = JSON.stringify(JSON.parse(init.body), null, 2);
  } catch {
    /* keep raw */
  }
  return { method: init.method, url, headers: maskHeaders(init.headers), body };
}
