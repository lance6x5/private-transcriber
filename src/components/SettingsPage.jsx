import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { maskKey } from '../lib/keyStore.js';
import { KEYED_PROVIDERS, KEY_NOTICE, getProvider } from '../lib/providers/index.js';
import { MODELS, getModel, modelCardUrl } from '../lib/models.js';
import { clearCachedModels, listCachedModels, storageEstimate } from '../lib/modelCache.js';
import { formatBytes } from '../lib/progress.js';
import { listTranscripts, putMany, clearTranscripts } from '../lib/db.js';
import { buildBackup, mergeTranscripts, parseBackup } from '../lib/transcripts.js';
import { clearSettings } from '../lib/settings.js';
import { downloadText, sessionAudio } from '../lib/browser.js';
import { APP_VERSION } from '../lib/feedback.js';
import TranscribeOptions from './TranscribeOptions.jsx';
import ModelFields from './ModelFields.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { BackendBadge } from './JobProgress.jsx';

const hostOf = (origin) => origin.replace(/^https?:\/\//, '');

/** One provider's key slot (from Promptvault): status, forget, replace, remember-on-device. */
function KeySlot({ provider, keyStore, onKeyChange, notify }) {
  const uid = useId();
  const [draft, setDraft] = useState('');
  const [remember, setRemember] = useState(keyStore.isRemembered(provider.id));
  const savedKey = keyStore.get(provider.id);
  const name = provider.shortLabel;

  const saveKey = (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    keyStore.set(provider.id, draft, remember);
    setDraft('');
    onKeyChange();
    notify(remember ? `${name} key saved on this device` : `${name} key saved for this tab only`);
  };

  const toggleRemember = (checked) => {
    setRemember(checked);
    if (savedKey) {
      keyStore.setRemember(provider.id, checked);
      onKeyChange();
      notify(checked ? `${name} key will be remembered on this device` : `${name} key removed from device storage (kept for this tab)`);
    }
  };

  return (
    <details className="key-slot" open={Boolean(savedKey) || undefined}>
      <summary>
        <strong>{provider.label}</strong> <span className="small muted">{savedKey ? `key ${maskKey(savedKey)}` : 'no key'}</span>
      </summary>
      <p className="small muted">
        Sent only to <code>{hostOf(provider.origin)}</code>.{' '}
        <a href={provider.keyHelpUrl} target="_blank" rel="noopener noreferrer">
          Get a {name} key
        </a>{' '}
        (create a dedicated key with a spending limit).
      </p>
      {savedKey ? (
        <div className="key-status">
          <p>
            Current key: <code aria-label={`Key ending in ${savedKey.slice(-4)}`}>{maskKey(savedKey)}</code>{' '}
            <span className="small muted">
              ({keyStore.isRemembered(provider.id) ? 'remembered on this device' : 'in memory only — cleared when this tab closes'})
            </span>
          </p>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              keyStore.forget(provider.id);
              setRemember(false);
              onKeyChange();
              notify(`${name} key forgotten`);
            }}
          >
            Forget key
          </button>
        </div>
      ) : (
        <p className="small">No key set.</p>
      )}
      <form onSubmit={saveKey} className="key-form">
        <div className="field">
          <label htmlFor={`${uid}-key`}>{savedKey ? `Replace ${name} API key` : `${name} API key`}</label>
          <input id={`${uid}-key`} type="password" value={draft} onChange={(e) => setDraft(e.target.value)} autoComplete="off" spellCheck="false" placeholder="Paste your key" />
        </div>
        <div className="field checkbox-field">
          <label>
            <input type="checkbox" checked={remember} onChange={(e) => toggleRemember(e.target.checked)} /> Remember on this device
          </label>
          {remember && (
            <p className="warning small" role="note">
              Warning: the key will be saved in this browser's localStorage. Anyone with access to this browser or device (including browser
              extensions) could read it. Use only on a personal device.
            </p>
          )}
        </div>
        <button type="submit" className="btn primary" disabled={!draft.trim()}>
          Save key
        </button>
      </form>
    </details>
  );
}

function ModelStorage({ transcriber, settings, notify }) {
  const [list, setList] = useState(null);
  const [est, setEst] = useState(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const { job, preload } = transcriber;
  const refresh = useCallback(async () => {
    setList(await listCachedModels().catch(() => []));
    setEst(await storageEstimate());
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh, job.readyModel]);
  const total = (list || []).reduce((n, m) => n + m.bytes, 0);
  const nameOf = (repo) => MODELS.find((m) => m.repo === repo)?.label || repo;
  const current = getModel(settings.model);
  const preloading = job.status === 'preloading';

  return (
    <div className="panel">
      <h2>Downloaded models</h2>
      <p className="small muted">
        Model files are cached in this browser (Cache API) so they download only once.
        {est ? ` This site currently uses ${formatBytes(est.usage)} of storage in total.` : ''}
      </p>
      {list === null ? (
        <p role="status">Checking…</p>
      ) : list.length === 0 ? (
        <p>No models downloaded yet.</p>
      ) : (
        <table className="simple-table">
          <caption className="visually-hidden">Downloaded models</caption>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Files</th>
              <th scope="col">Size</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.repo}>
                <td>
                  Whisper {nameOf(m.repo)} <span className="small muted">({m.repo})</span>
                </td>
                <td>{m.files}</td>
                <td>{formatBytes(m.bytes)}</td>
                <td>
                  <button
                    type="button"
                    className="btn small-btn"
                    onClick={async () => {
                      await clearCachedModels(m.repo);
                      notify(`Removed Whisper ${nameOf(m.repo)}`);
                      refresh();
                    }}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td />
              <td>{formatBytes(total)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      )}
      <div className="actions start">
        <button type="button" className="btn" onClick={preload} disabled={preloading || ['decoding', 'loading', 'transcribing'].includes(job.status)}>
          {preloading ? `Downloading Whisper ${current.label}… ${job.download?.total ? `${job.download.percent}%` : ''}` : `Download Whisper ${current.label} now`}
        </button>
        <button type="button" className="btn danger" disabled={!list?.length} onClick={() => setConfirmAll(true)}>
          Clear downloaded models ({formatBytes(total)})
        </button>
      </div>
      {preloading && <progress max="100" value={job.download?.total ? job.download.percent : undefined} aria-label="Model download progress" />}
      {job.readyModel && job.device && (
        <p className="small">
          Whisper {getModel(job.readyModel).label} is ready on <BackendBadge device={job.device} reason={job.deviceReason} />
        </p>
      )}
      {job.status === 'error' && <p className="error">{job.error}</p>}
      {confirmAll && (
        <ConfirmDialog
          title="Clear downloaded models?"
          message="All Whisper model files are removed from this browser. They download again the next time you transcribe. Your transcripts are not affected."
          confirmLabel="Clear models"
          danger
          onClose={() => setConfirmAll(false)}
          onConfirm={async () => {
            transcriber.abort();
            await clearCachedModels();
            notify('Downloaded models cleared');
            refresh();
          }}
        />
      )}
    </div>
  );
}

function DataPanel({ notify, keyStore, onReset, transcriber }) {
  const fileRef = useRef(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const exportAll = async () => {
    const list = await listTranscripts();
    const doc = buildBackup(list, APP_VERSION);
    downloadText(JSON.stringify(doc, null, 2), `hushscribe-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    notify(`Exported ${list.length} transcript${list.length === 1 ? '' : 's'}`);
  };

  const importFile = async (file) => {
    if (!file) return;
    try {
      const { transcripts } = parseBackup(await file.text());
      const existing = await listTranscripts();
      const { list, added, updated } = mergeTranscripts(existing, transcripts);
      const changed = new Set(transcripts.map((t) => t.id));
      await putMany(list.filter((t) => changed.has(t.id)));
      notify(`Imported: ${added} new, ${updated} updated`);
    } catch (err) {
      notify(err.message || 'Import failed');
    }
  };

  return (
    <div className="panel">
      <h2>Your data</h2>
      <p className="small muted">Transcripts and summaries are stored only in this browser. Back them up as JSON (audio is not included).</p>
      <div className="actions start">
        <button type="button" className="btn" onClick={exportAll}>
          Export all (JSON)
        </button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          Import (JSON)
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="visually-hidden"
          tabIndex={-1}
          aria-label="Import a Hushscribe backup"
          onChange={(e) => {
            importFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn danger" onClick={() => setConfirmReset(true)}>
          Reset all data
        </button>
      </div>
      {confirmReset && (
        <ConfirmDialog
          title="Reset all data?"
          message="This deletes every transcript, summary and saved audio, your settings, any remembered API keys and the downloaded models from this browser. Export a backup first if you want to keep anything."
          confirmLabel="Delete everything"
          danger
          requireText="RESET"
          onClose={() => setConfirmReset(false)}
          onConfirm={async () => {
            transcriber.abort();
            await clearTranscripts();
            sessionAudio.clear();
            keyStore.forgetAll();
            clearSettings();
            await clearCachedModels();
            onReset();
            notify('All data reset');
          }}
        />
      )}
    </div>
  );
}

export default function SettingsPage({ settings, onChange, keyStore, onKeyChange, notify, transcriber, onReset, titleRef }) {
  const uid = useId();
  const [slotsVersion, setSlotsVersion] = useState(0);
  const active = getProvider(settings.provider);
  const anyKey = KEYED_PROVIDERS.some((p) => keyStore.has(p.id));
  const busy = ['decoding', 'loading', 'transcribing', 'preloading'].includes(transcriber.job.status);

  return (
    <section aria-labelledby="page-title">
      <h1 id="page-title" ref={titleRef} tabIndex={-1}>
        Settings
      </h1>

      <div className="panel">
        <h2>Transcription</h2>
        <TranscribeOptions settings={settings} onChange={onChange} disabled={busy} />
        <div className="grid-2">
          <div className="field">
            <label htmlFor={`${uid}-backend`}>Compute backend</label>
            <select id={`${uid}-backend`} value={settings.backend} onChange={(e) => onChange({ backend: e.target.value })} disabled={busy}>
              <option value="auto">Automatic (WebGPU when available, else WASM)</option>
              <option value="wasm">WASM only (CPU)</option>
            </select>
            <p className="small muted">
              WebGPU {typeof navigator !== 'undefined' && 'gpu' in navigator ? 'is available in this browser.' : 'is not available in this browser; WASM will be used.'}
            </p>
          </div>
          <div className="field checkbox-field">
            <label>
              <input type="checkbox" checked={settings.saveAudio} onChange={(e) => onChange({ saveAudio: e.target.checked })} /> Keep audio with saved
              transcripts
            </label>
            <p className="small muted">Off by default to save space. Audio stays on this device either way and is never included in JSON backups.</p>
          </div>
        </div>
      </div>

      <ModelStorage transcriber={transcriber} settings={settings} notify={notify} />

      <div className="panel">
        <h2>AI summaries (optional, bring your own key)</h2>
        <p className="notice" role="note">
          <strong>{KEY_NOTICE}</strong>
        </p>
        <p className="small muted">
          The Summarize button on a transcript sends only that transcript’s text, directly from your browser to the provider you pick, after
          showing you the exact request. Hushscribe has no server. Each key is kept in its own slot and only ever sent to that provider’s API.
        </p>
        <h3>Provider and model</h3>
        <ModelFields settings={settings} onChange={onChange} getKey={(id) => keyStore.get(id)} notify={notify} />
        {!active.needsKey && (
          <div className="notice small" role="note">
            <p>
              <strong>Ollama runs models locally and needs no key.</strong> It only works on the computer that runs Ollama, which must allow this
              site’s origin. Start it with:
            </p>
            <pre className="raw">OLLAMA_ORIGINS=https://lance6x5.github.io ollama serve</pre>
          </div>
        )}
        <h3>API keys</h3>
        <div className="key-slots" key={slotsVersion}>
          {KEYED_PROVIDERS.map((p) => (
            <KeySlot key={p.id} provider={p} keyStore={keyStore} onKeyChange={onKeyChange} notify={notify} />
          ))}
        </div>
        <div className="actions start">
          <button
            type="button"
            className="btn danger"
            disabled={!anyKey}
            onClick={() => {
              keyStore.forgetAll();
              setSlotsVersion((v) => v + 1);
              onKeyChange();
              notify('All keys forgotten');
            }}
          >
            Forget all keys
          </button>
        </div>
      </div>

      <DataPanel notify={notify} keyStore={keyStore} onReset={onReset} transcriber={transcriber} />

      <p className="small muted">
        Model cards:{' '}
        {MODELS.map((m, i) => (
          <span key={m.id}>
            {i ? ', ' : ''}
            <a href={modelCardUrl(m)} target="_blank" rel="noopener noreferrer">
              {m.repo}
            </a>
          </span>
        ))}
        .
      </p>
    </section>
  );
}
