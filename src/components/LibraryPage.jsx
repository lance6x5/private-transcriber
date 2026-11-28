import { useEffect, useState } from 'react';
import { listTranscripts, deleteTranscript, isMemoryOnly } from '../lib/db.js';
import { formatTimestamp, plainText } from '../lib/formats.js';
import { languageName } from '../lib/languages.js';
import { href } from '../lib/router.js';
import { sessionAudio } from '../lib/browser.js';
import ConfirmDialog from './ConfirmDialog.jsx';

export default function LibraryPage({ notify, titleRef }) {
  const [list, setList] = useState(null);
  const [query, setQuery] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const reload = () => listTranscripts().then(setList);
  useEffect(() => {
    reload();
  }, []);

  const q = query.trim().toLowerCase();
  const shown = (list || []).filter((t) => !q || t.title.toLowerCase().includes(q) || plainText(t.segments).toLowerCase().includes(q));

  return (
    <section aria-labelledby="page-title">
      <h1 id="page-title" ref={titleRef} tabIndex={-1}>
        Your transcripts
      </h1>
      <p className="small muted">
        Saved in this browser only (IndexedDB). Back them up from <a href={href('settings')}>Settings → Your data</a>.
        {isMemoryOnly() && ' Storage is unavailable in this browser mode, so transcripts will be lost when you close the tab.'}
      </p>
      <div className="field search">
        <label htmlFor="lib-q">Search titles and text</label>
        <input id="lib-q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {list === null ? (
        <p role="status">Loading…</p>
      ) : list.length === 0 ? (
        <p>
          No transcripts yet. <a href={href('home')}>Transcribe something</a>.
        </p>
      ) : (
        <ul className="t-list">
          {shown.map((t) => (
            <li key={t.id} className="t-item">
              <div>
                <a href={href('transcript', t.id)} className="t-link">
                  {t.title}
                </a>
                <p className="small muted">
                  {new Date(t.createdAt).toLocaleDateString()} · {formatTimestamp(t.duration)} · {languageName(t.language)}
                  {t.audio ? ' · audio saved' : ''}
                  {t.summary ? ' · summary' : ''}
                </p>
                <p className="small snippet">{plainText(t.segments).slice(0, 160) || 'No speech recognised.'}</p>
              </div>
              <button type="button" className="btn danger small-btn" onClick={() => setToDelete(t)} aria-label={`Delete ${t.title}`}>
                Delete
              </button>
            </li>
          ))}
          {shown.length === 0 && <li>No matches.</li>}
        </ul>
      )}
      {toDelete && (
        <ConfirmDialog
          title="Delete transcript?"
          message={`“${toDelete.title}” will be removed from this device. This can’t be undone.`}
          confirmLabel="Delete"
          danger
          onClose={() => setToDelete(null)}
          onConfirm={async () => {
            await deleteTranscript(toDelete.id);
            sessionAudio.delete(toDelete.id);
            notify('Transcript deleted');
            reload();
          }}
        />
      )}
    </section>
  );
}
