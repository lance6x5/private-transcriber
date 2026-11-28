import { useEffect, useMemo, useRef, useState } from 'react';
import { getTranscript, putTranscript, deleteTranscript } from '../lib/db.js';
import { cleanTranscript } from '../lib/transcripts.js';
import { EXPORTS, fileBase, formatTimestamp } from '../lib/formats.js';
import { countMatches, matchingSegments, replaceAll } from '../lib/findReplace.js';
import { downloadText, sessionAudio } from '../lib/browser.js';
import { languageName } from '../lib/languages.js';
import { getModel } from '../lib/models.js';
import { href, navigate } from '../lib/router.js';
import { BackendBadge } from './JobProgress.jsx';
import SummarizePanel from './SummarizePanel.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';

function FindReplace({ segments, onReplace, notify }) {
  const [find, setFind] = useState('');
  const [repl, setRepl] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const opts = { matchCase, wholeWord };
  const count = find ? countMatches(segments, find, opts) : 0;
  return (
    <details className="panel find">
      <summary>
        <strong>Find and replace</strong>
      </summary>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="fr-find">Find</label>
          <input id="fr-find" value={find} onChange={(e) => setFind(e.target.value)} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="fr-repl">Replace with</label>
          <input id="fr-repl" value={repl} onChange={(e) => setRepl(e.target.value)} autoComplete="off" />
        </div>
      </div>
      <div className="actions start">
        <label className="inline">
          <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Match case
        </label>
        <label className="inline">
          <input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} /> Whole words
        </label>
        <span className="small muted" role="status" aria-live="polite">
          {find ? `${count} match${count === 1 ? '' : 'es'}` : ''}
        </span>
        <button
          type="button"
          className="btn"
          disabled={!count}
          onClick={() => {
            const first = matchingSegments(segments, find, opts)[0];
            document.getElementById(`seg-${first}`)?.focus();
          }}
        >
          Go to first
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!count}
          onClick={() => {
            const r = replaceAll(segments, find, repl, opts);
            onReplace(r.segments);
            notify(`Replaced ${r.count} match${r.count === 1 ? '' : 'es'}`);
          }}
        >
          Replace all
        </button>
      </div>
    </details>
  );
}

export default function TranscriptPage({ id, settings, onSettingsChange, keyStore, notify, titleRef }) {
  const [t, setT] = useState(undefined); // undefined = loading, null = missing
  const [saveState, setSaveState] = useState('saved');
  const [current, setCurrent] = useState(-1);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const audioRef = useRef(null);
  const saveTimer = useRef(0);
  const latest = useRef(null);

  useEffect(() => {
    let alive = true;
    setT(undefined);
    getTranscript(id).then((rec) => alive && setT(rec || null));
    return () => {
      alive = false;
    };
  }, [id]);

  // Flush pending edits when leaving the page.
  useEffect(
    () => () => {
      if (saveTimer.current && latest.current) {
        clearTimeout(saveTimer.current);
        putTranscript(latest.current).catch(() => {});
      }
    },
    []
  );

  const audioUrl = useMemo(() => {
    const blob = sessionAudio.get(id) || t?.audio;
    return blob ? URL.createObjectURL(blob) : '';
  }, [id, t?.audio]);
  useEffect(() => () => audioUrl && URL.revokeObjectURL(audioUrl), [audioUrl]);

  const update = (patch, immediate = false) => {
    setT((prev) => {
      const next = { ...prev, ...patch, updatedAt: Date.now() };
      latest.current = next;
      setSaveState('saving');
      clearTimeout(saveTimer.current);
      const doSave = () => {
        saveTimer.current = 0;
        putTranscript(latest.current)
          .then(() => setSaveState('saved'))
          .catch((err) => {
            setSaveState('error');
            notify(err.message);
          });
      };
      if (immediate) doSave();
      else saveTimer.current = setTimeout(doSave, 700);
      return next;
    });
  };

  if (t === undefined) return <p role="status">Loading transcript…</p>;
  if (t === null) {
    return (
      <section>
        <h1 ref={titleRef} tabIndex={-1} id="page-title">
          Transcript not found
        </h1>
        <p>
          It may have been deleted. <a href={href('library')}>Open the library</a>
        </p>
      </section>
    );
  }

  const seek = (sec, i) => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = sec;
    a.play?.().catch(() => {});
    setCurrent(i);
  };

  const onTime = () => {
    const now = audioRef.current?.currentTime ?? 0;
    const i = t.segments.findIndex((s, k) => now >= s.start && (now < (t.segments[k + 1]?.start ?? Infinity)));
    if (i !== current) setCurrent(i);
  };

  const exportAs = (fmt) => {
    const rec = cleanTranscript(t);
    downloadText(fmt.build(rec), `${fileBase(t.title)}.${fmt.ext}`, fmt.mime);
  };

  const model = t.model ? getModel(t.model) : null;
  return (
    <article className="transcript-page" aria-labelledby="page-title">
      <div className="t-head">
        <label htmlFor="t-title" className="visually-hidden">
          Transcript title
        </label>
        <h1 id="page-title" ref={titleRef} tabIndex={-1} className="visually-hidden">
          {t.title}
        </h1>
        <input id="t-title" className="title-input" value={t.title} onChange={(e) => update({ title: e.target.value })} maxLength={200} />
        <p className="small muted">
          {new Date(t.createdAt).toLocaleString()} · {formatTimestamp(t.duration)} · {languageName(t.language)}
          {t.task === 'translate' ? ' → English' : ''}
          {model ? ` · Whisper ${model.label}` : ''} {t.device && <BackendBadge device={t.device} />}{' '}
          <span role="status" className="save-state">
            {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved' : 'Saved on this device'}
          </span>
        </p>
      </div>

      {audioUrl ? (
        <div className="player">
          <audio ref={audioRef} src={audioUrl} controls preload="metadata" onTimeUpdate={onTime} aria-label="Recording" />
        </div>
      ) : (
        <p className="small muted">
          The audio isn’t stored for this transcript, so timestamps can’t play it. Turn on “Keep audio with saved transcripts” in Settings to keep it next time.
        </p>
      )}

      <div className="actions start export">
        <span className="small">Export:</span>
        {EXPORTS.map((f) => (
          <button key={f.id} type="button" className="btn" onClick={() => exportAs(f)}>
            {f.label}
          </button>
        ))}
        <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
          Delete
        </button>
      </div>

      <FindReplace segments={t.segments} onReplace={(segments) => update({ segments }, true)} notify={notify} />

      <section className="segments" aria-label="Transcript (editable)">
        {t.segments.length === 0 && <p>No speech was recognised.</p>}
        {t.segments.map((s, i) => (
          <div key={s.id ?? i} className={`segment${i === current ? ' current' : ''}`}>
            <button
              type="button"
              className="ts"
              onClick={() => seek(s.start, i)}
              disabled={!audioUrl}
              aria-label={`Play from ${formatTimestamp(s.start)}`}
            >
              {formatTimestamp(s.start)}
            </button>
            <textarea
              id={`seg-${i}`}
              aria-label={`Text at ${formatTimestamp(s.start)}`}
              value={s.text}
              rows={Math.max(1, Math.ceil(s.text.length / 70))}
              onChange={(e) => {
                const segments = t.segments.slice();
                segments[i] = { ...s, text: e.target.value };
                update({ segments });
              }}
            />
          </div>
        ))}
      </section>

      <SummarizePanel
        transcript={t}
        settings={settings}
        onSettingsChange={onSettingsChange}
        keyStore={keyStore}
        notify={notify}
        onSummary={(summary) => update({ summary }, true)}
      />

      {confirmDelete && (
        <ConfirmDialog
          title="Delete transcript?"
          message={`“${t.title}” will be removed from this device. This can’t be undone.`}
          confirmLabel="Delete"
          danger
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            clearTimeout(saveTimer.current);
            saveTimer.current = 0;
            latest.current = null;
            await deleteTranscript(t.id);
            sessionAudio.delete(t.id);
            notify('Transcript deleted');
            navigate('library');
          }}
        />
      )}
    </article>
  );
}
