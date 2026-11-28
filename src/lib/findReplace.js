/** Find-and-replace across transcript segments. Plain text only (no regex syntax for users). */

export function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Build the search pattern, or null if there is nothing to find. */
export function buildPattern(find, { matchCase = false, wholeWord = false } = {}) {
  if (!find) return null;
  const body = escapeRegExp(find);
  // Unicode-aware word boundaries so "café" or "naïve" work as whole words.
  const src = wholeWord ? `(?<![\\p{L}\\p{N}_])${body}(?![\\p{L}\\p{N}_])` : body;
  return new RegExp(src, `g${matchCase ? '' : 'i'}u`);
}

/** Number of matches in all segments. */
export function countMatches(segments, find, opts) {
  const re = buildPattern(find, opts);
  if (!re) return 0;
  let n = 0;
  for (const s of segments || []) n += (String(s.text).match(re) || []).length;
  return n;
}

/** Indexes of segments that contain a match. */
export function matchingSegments(segments, find, opts) {
  const re = buildPattern(find, opts);
  if (!re) return [];
  return (segments || []).flatMap((s, i) => (String(s.text).search(re) >= 0 ? [i] : []));
}

/**
 * Replace every match. The replacement is literal ("$1" stays "$1").
 * @returns {{ segments: object[], count: number }} new segment objects; untouched ones are reused.
 */
export function replaceAll(segments, find, replacement, opts) {
  const re = buildPattern(find, opts);
  if (!re) return { segments, count: 0 };
  let count = 0;
  const out = segments.map((s) => {
    const text = String(s.text);
    let changed = false;
    const next = text.replace(re, () => {
      count++;
      changed = true;
      return replacement;
    });
    return changed ? { ...s, text: next } : s;
  });
  return { segments: out, count };
}
