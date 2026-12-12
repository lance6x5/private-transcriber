import { useEffect, useMemo, useRef, useState } from 'react';
import { getTranscript, putTranscript, deleteTranscript } from '../lib/db.js';
import { cleanSpeaker, cleanTranscript, listSpeakers, renameSpeaker } from '../lib/transcripts.js';
import { EXPORTS, fileBase, formatTimestamp, toTxt } from '../lib/formats.js';
import { countMatches, matchingSegments, replaceAll } from '../lib/findReplace.js';
import { copyText, downloadText, sessionAudio } from '../lib/browser.js';
import { languageName } from '../lib/languages.js';
import { getModel } from '../lib/models.js';
import { href, navigate } from '../lib/router.js';
import { BackendBadge } from './JobProgress.jsx';
import SummarizePanel from './SummarizePanel.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { TapeStrip } from './Studio.jsx';

function FindReplace({ segments, onReplace, notify }) {
  const [find, setFind] = useState('');
  const [repl, setRepl] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const opts = { matchCase, wholeWord };
  const count = find ? countMatches(segments, find, opts) : 0;
  return (
    <details className="tool find">
      <summary>Find and replace</summary>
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
        <label className="inline check">
          <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Match case
        </label>
        <label className="inline check">
          <input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} /> Whole words
        </label>
        <span className="small muted" role="status" aria-live="polite">
          {find ? `${count} match${count === 1 ? '' : 'es'}` : ''}
        </span>
      </div>
      <div className="actions start">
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

/** The cast list: every speaker cue in the script, with a line count and a rename field. */
function CastList({ segments, onRename, notify }) {
  const speakers = listSpeakers(segments);
  const [drafts, setDrafts] = useState({});
  const count = (name) => segments.filter((s) => cleanSpeaker(s.speaker) === name).length;
  return (
    <details className="tool cast">
      <summary>
        Speakers <span className="tool-count">{speakers.length ? speakers.length : 'none yet'}</span>
      </summary>
      <p className="small muted">
        Type a name in the speaker column beside any line. Names you have used are suggested as you type. Speakers appear in TXT, Markdown, SRT and
        WebVTT exports.
      </p>
      {speakers.length > 0 && (
        <ul className="cast-list">
          {speakers.map((name, i) => {
            const draft = drafts[name] ?? name;
            const n = count(name);
            return (
              <li key={name}>
                <form
                  className="cast-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const to = cleanSpeaker(draft);
                    if (to === name) return;
                    onRename(renameSpeaker(segments, name, to));
                    setDrafts((d) => ({ ...d, [name]: undefined }));
                    notify(to ? `Renamed ${name} to ${to} on ${n} line${n === 1 ? '' : 's'}` : `Removed the ${name} cue`);
                  }}
                >
                  <label htmlFor={`cast-${i}`} className="cast-name">
                    {name} <span className="small muted">· {n} line{n === 1 ? '' : 's'}</span>
                  </label>
                  <input id={`cast-${i}`} value={draft} onChange={(e) => setDrafts((d) => ({ ...d, [name]: e.target.value }))} autoComplete="off" maxLength={60} />
                  <button type="submit" className="btn small-btn" disabled={cleanSpeaker(draft) === name}>
                    Rename everywhere
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
}

export default function TranscriptPage({ id, settings, onSettingsChange, keyStore, notify, titleRef }) {
  const [t, setT] = useState(undefined); // undefined = loading, null = missing
  const [saveState, setSaveState] = useState('saved');
  const [current, setCurrent] = useState(-1);
  const [position, setPosition] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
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

  // Transcription keys that work while typing: Alt+K play/pause, Alt+J back 5 s, Alt+L forward 5 s.
  useEffect(() => {
    if (!audioUrl) return undefined;
    const onKey = (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const a = audioRef.current;
      if (!a) return;
      if (e.code === 'KeyK') {
        if (a.paused) a.play?.().catch(() => {});
        else a.pause();
      } else if (e.code === 'KeyJ') a.currentTime = Math.max(0, a.currentTime - 5);
      else if (e.code === 'KeyL') a.currentTime = Math.min(a.duration || Infinity, a.currentTime + 5);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [audioUrl]);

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
      <section className="empty-state">
        <h1 ref={titleRef} tabIndex={-1} id="page-title">
          Transcript not found
        </h1>
        <p>It may have been deleted, or it was saved in a different browser.</p>
        <p>
          <a className="btn primary" href={href('library')}>
            Open the library
          </a>
        </p>
      </section>
    );
  }

  const duration = mediaDuration || t.duration || 0;
  const syncTime = (e) => {
    const a = audioRef.current;
    if (!a) return;
    const loading = e?.type === 'loadedmetadata';
    const now = a.currentTime || 0;
    setPosition(now);
    if (Number.isFinite(a.duration) && a.duration > 0 && a.duration !== mediaDuration) setMediaDuration(a.duration);
    const i = t.segments.findIndex((s, k) => now >= s.start && now < (t.segments[k + 1]?.start ?? Infinity));
    if (!loading && i !== current) setCurrent(i);
  };
  const seekTo = (sec) => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = sec;
    setPosition(sec);
  };
  const playFrom = (sec, i) => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = sec;
    a.play?.().catch(() => {});
    setCurrent(i);
  };

  const exportAs = (fmt) => {
    const rec = cleanTranscript(t);
    downloadText(fmt.build(rec), `${fileBase(t.title)}.${fmt.ext}`, fmt.mime);
  };

  const setSegment = (i, patch) => {
    const segments = t.segments.slice();
    const next = { ...segments[i], ...patch };
    if (next.speaker === '') delete next.speaker;
    segments[i] = next;
    update({ segments });
  };

  const model = t.model ? getModel(t.model) : null;
  const speakers = listSpeakers(t.segments);
  const peaks = t.peaks || [];
  return (
    <article className="transcript-page" aria-labelledby="page-title">
      <header className="script-cover">
        <label htmlFor="t-title" className="visually-hidden">
          Transcript title
        </label>
        <h1 id="page-title" ref={titleRef} tabIndex={-1} className="visually-hidden">
          {t.title}
        </h1>
        <input id="t-title" className="title-input" value={t.title} onChange={(e) => update({ title: e.target.value })} maxLength={200} />
        <p className="script-meta small">
          <span>{new Date(t.createdAt).toLocaleString()}</span>
          <span>{formatTimestamp(t.duration)}</span>
          <span>
            {languageName(t.language)}
            {t.task === 'translate' ? ' → English' : ''}
          </span>
          {model && <span>Whisper {model.label}</span>}
          {t.device && <BackendBadge device={t.device} />}
          <span role="status" className={`save-state ${saveState}`}>
            {saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved' : 'Saved on this device'}
          </span>
        </p>
      </header>

      <section className="module playback" aria-label="Playback">
        {(peaks.length > 0 || audioUrl) && (
          <TapeStrip
            peaks={peaks}
            progress={audioUrl && duration ? position / duration : null}
            duration={audioUrl ? duration : 0}
            onSeek={audioUrl ? seekTo : undefined}
            empty="No waveform was saved with this transcript"
            label="Recording"
          />
        )}
        {audioUrl ? (
          <>
            <audio
              ref={audioRef}
              src={audioUrl}
              controls
              preload="metadata"
              onTimeUpdate={syncTime}
              onSeeked={syncTime}
              onLoadedMetadata={syncTime}
              aria-label="Recording"
            />
            <p className="small muted keys-hint">
              While you edit: <kbd>Alt</kbd>+<kbd>K</kbd> play or pause · <kbd>Alt</kbd>+<kbd>J</kbd> back 5 s · <kbd>Alt</kbd>+<kbd>L</kbd> forward
              5 s. Click a timecode to hear that line.
            </p>
          </>
        ) : (
          <p className="small muted">
            The audio isn’t stored for this transcript, so timecodes can’t play it. Turn on “Keep audio with saved transcripts” in{' '}
            <a href={href('settings')}>Settings</a> to keep it next time.
          </p>
        )}
      </section>

      <div className="toolbar" role="group" aria-label="Export and actions">
        <span className="toolbar-label">Export</span>
        {EXPORTS.map((f) => (
          <button key={f.id} type="button" className="btn" onClick={() => exportAs(f)}>
            {f.label}
          </button>
        ))}
        <button
          type="button"
          className="btn"
          onClick={async () => notify((await copyText(toTxt(cleanTranscript(t)))) ? 'Transcript copied with timecodes' : 'Copy failed')}
        >
          Copy text
        </button>
        <button type="button" className="btn danger" onClick={() => setConfirmDelete(true)}>
          Delete
        </button>
      </div>

      <div className="tools">
        <FindReplace segments={t.segments} onReplace={(segments) => update({ segments }, true)} notify={notify} />
        <CastList segments={t.segments} onRename={(segments) => update({ segments }, true)} notify={notify} />
      </div>

      <section className="script-sheet" aria-label="Transcript (editable)">
        <datalist id="speaker-names">
          {speakers.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <div className="script-head" aria-hidden="true">
          <span>Time</span>
          <span>Speaker</span>
          <span>Script</span>
        </div>
        {t.segments.length === 0 && <p className="script-empty">No speech was recognised in this recording.</p>}
        <ol className="script">
          {t.segments.map((s, i) => {
            const prev = cleanSpeaker(t.segments[i - 1]?.speaker);
            const who = cleanSpeaker(s.speaker);
            return (
              <li key={s.id ?? i} className={`script-line${i === current ? ' current' : ''}${who && who === prev ? ' same-speaker' : ''}`}>
                <button type="button" className="tc" onClick={() => playFrom(s.start, i)} disabled={!audioUrl} aria-label={`Play from ${formatTimestamp(s.start)}`}>
                  {formatTimestamp(s.start)}
                </button>
                <input
                  className="cue"
                  list="speaker-names"
                  value={s.speaker || ''}
                  placeholder="Speaker"
                  maxLength={60}
                  autoComplete="off"
                  aria-label={`Speaker at ${formatTimestamp(s.start)}`}
                  onChange={(e) => setSegment(i, { speaker: e.target.value.trim() ? e.target.value : '' })}
                />
                <textarea
                  id={`seg-${i}`}
                  className="line-text"
                  aria-label={`Text at ${formatTimestamp(s.start)}`}
                  value={s.text}
                  rows={Math.max(1, Math.ceil(s.text.length / 60))}
                  onChange={(e) => setSegment(i, { text: e.target.value })}
                />
              </li>
            );
          })}
        </ol>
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
          confirmLabel="Delete transcript"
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
