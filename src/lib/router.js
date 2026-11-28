/**
 * Hash routes (refresh-safe on GitHub Pages):
 *   #/                 transcribe (home, landing + FAQ)
 *   #/t/<id>           transcript editor
 *   #/library          saved transcripts
 *   #/settings         models, summaries (BYOK), your data
 *   #/about            about, models and privacy
 */
const SIMPLE = new Set(['library', 'settings', 'about']);

export function parseHash(hash = '') {
  const path = String(hash).replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  const [head = '', ...rest] = path.split('/');
  if (head === '') return { name: 'home' };
  if (head === 't' && rest.length) {
    try {
      return { name: 'transcript', id: decodeURIComponent(rest.join('/')) };
    } catch {
      return { name: 'notfound' };
    }
  }
  if (SIMPLE.has(head)) return { name: head };
  // Anchor links on the home page (e.g. #faq) are not routes.
  if (!path.includes('/') && /^[a-z-]+$/.test(head) && !SIMPLE.has(head)) return { name: 'home', anchor: head };
  return { name: 'notfound' };
}

export function href(name, arg) {
  if (!name || name === 'home') return '#/';
  if (name === 'transcript') return `#/t/${encodeURIComponent(arg)}`;
  return `#/${name}`;
}

export function navigate(name, arg) {
  window.location.hash = href(name, arg);
}
