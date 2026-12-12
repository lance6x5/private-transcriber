import { useEffect, useState } from 'react';
import { listTranscripts, deleteTranscript, isMemoryOnly } from '../lib/db.js';
import { formatTimestamp, plainText } from '../lib/formats.js';
import { languageName } from '../lib/languages.js';
import { listSpeakers } from '../lib/transcripts.js';
import { href } from '../lib/router.js';
import { sessionAudio } from '../lib/browser.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { TapeStrip } from './Studio.jsx';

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
    <section aria-labelledby="page-title" className="library">
      <div className="page-head">
        <h1 id="page-title" ref={titleRef} tabIndex={-1}>
          Your transcripts
        </h1>
        <p className="small muted">
          Saved in this browser only. Back them up from <a href={href('settings')}>Settings → Your data</a>.
          {isMemoryOnly() && ' Storage is unavailable in this browser mode, so transcripts will be lost when you close the tab.'}
        </p>
      </div>
      {list === null ? (
        <p role="status">Loading…</p>
      ) : list.length === 0 ? (
        <div className="empty-state module">
          <TapeStrip empty="No tapes on the shelf yet" label="Recording" />
          <h2>No transcripts yet</h2>
          <p>
            Every recording or file you transcribe is saved here automatically, with its timecodes, speakers and summary. Nothing leaves this
            device.
          </p>
          <p className="actions start">
            <a className="btn primary" href={href('home')}>
              Transcribe something
            </a>
            <a className="btn" href={href('settings')}>
              Import a backup
            </a>
          </p>
        </div>
      ) : (
        <>
          <div className="field search">
            <label htmlFor="lib-q">Search titles and text</label>
            <input id="lib-q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="A word, a name, a title…" />
          </div>
          <p className="small muted" role="status" aria-live="polite">
            {q ? `${shown.length} of ${list.length} transcript${list.length === 1 ? '' : 's'} match` : `${list.length} transcript${list.length === 1 ? '' : 's'}`}
          </p>
          <ul className="log">
            {shown.map((t) => {
              const cast = listSpeakers(t.segments);
              return (
                <li key={t.id} className="log-row">
                  <div className="log-date">
                    <span>{new Date(t.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                    <span className="log-year">{new Date(t.createdAt).getFullYear()}</span>
                  </div>
                  <div className="log-body">
                    <a href={href('transcript', t.id)} className="log-title">
                      {t.title}
                    </a>
                    <p className="small muted log-meta">
                      {formatTimestamp(t.duration)} · {languageName(t.language)}
                      {cast.length ? ` · ${cast.slice(0, 3).join(', ')}${cast.length > 3 ? ` +${cast.length - 3}` : ''}` : ''}
                      {t.audio ? ' · audio saved' : ''}
                      {t.summary ? ' · summary' : ''}
                    </p>
                    <p className="small log-snippet">{plainText(t.segments).slice(0, 180) || 'No speech recognised.'}</p>
                  </div>
                  <button type="button" className="btn danger small-btn" onClick={() => setToDelete(t)} aria-label={`Delete ${t.title}`}>
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && (
            <div className="no-results">
              <p>No transcripts match “{query.trim()}”.</p>
              <button type="button" className="btn" onClick={() => setQuery('')}>
                Clear search
              </button>
            </div>
          )}
        </>
      )}
      {toDelete && (
        <ConfirmDialog
          title="Delete transcript?"
          message={`“${toDelete.title}” will be removed from this device. This can’t be undone.`}
          confirmLabel="Delete transcript"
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
