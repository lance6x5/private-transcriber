import { estimateSecondsLeft, formatBytes, formatTimeLeft } from '../lib/progress.js';
import { formatClock } from '../lib/audio.js';
import { formatTimestamp } from '../lib/formats.js';
import { languageName } from '../lib/languages.js';
import { getModel } from '../lib/models.js';
import { TapeStrip } from './Studio.jsx';

export function BackendBadge({ device, reason }) {
  if (!device) return null;
  return (
    <span className={`badge ${device === 'webgpu' ? 'badge-gpu' : 'badge-wasm'}`} title={reason || undefined}>
      {device === 'webgpu' ? 'Graphics card (WebGPU)' : 'Processor (WASM)'}
    </span>
  );
}

/** The tape deck while a job runs: decode → model download → section-by-section transcription. */
export default function JobProgress({ job, settings, onStop, onAbort }) {
  const { status, download, chunk, partial, source } = job;
  const busy = ['decoding', 'loading', 'transcribing'].includes(status);
  if (!busy && status !== 'error') return null;
  const model = getModel(settings.model);
  const done = chunk?.index || 0;
  const total = chunk?.total || 0;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const left = status === 'transcribing' ? formatTimeLeft(estimateSecondsLeft(job.startedAt, done, total)) : '';
  const peaks = source?.peaks || [];

  return (
    <div className="job" aria-labelledby="job-h" aria-busy={busy}>
      <TapeStrip
        peaks={peaks}
        progress={status === 'transcribing' ? done / (total || 1) : status === 'error' ? null : 0}
        spinning={status === 'transcribing'}
        empty={status === 'decoding' ? 'Threading the tape…' : ''}
        label="Recording"
      />
      <h3 id="job-h" className="job-title">
        {status === 'error' ? 'The take didn’t finish' : status === 'transcribing' ? 'Transcribing on your device' : status === 'loading' ? 'Getting the model ready' : 'Reading your audio'}
      </h3>
      {source && (
        <p className="small muted job-source">
          <span className="job-name">{source.title}</span>
          {source.duration ? ` · ${formatClock(source.duration)}` : ''} · Whisper {model.label}
          {job.language ? ` · ${languageName(job.language)}` : ''}
          {job.device && (
            <>
              {' · '}
              <BackendBadge device={job.device} reason={job.deviceReason} />
            </>
          )}
        </p>
      )}

      <div role="status" aria-live="polite" className="job-steps">
        {status === 'decoding' && <p>Decoding the audio on this device…</p>}
        {status === 'loading' && (
          <div>
            <p>
              {download?.total
                ? `Downloading Whisper ${model.label}: ${formatBytes(download.loaded)} of ${formatBytes(download.total)}. Only the first time; after that it loads from this browser.`
                : 'Preparing the model…'}
            </p>
            <progress max="100" value={download?.total ? download.percent : undefined} aria-label="Model download progress" />
          </div>
        )}
        {status === 'transcribing' && chunk && (
          <p className="job-count">
            <strong>
              {done} of {total} section{total === 1 ? '' : 's'}
            </strong>{' '}
            · {pct}%{left ? ` · ${left}` : ''}
          </p>
        )}
      </div>
      {status === 'transcribing' && <p className="small muted">Long audio is transcribed in 30-second sections. Stop keeps every finished section.</p>}
      {job.deviceReason && <p className="small muted">{job.deviceReason}</p>}
      {job.warning && <p className="warning small">{job.warning}</p>}
      {status === 'error' && (
        <p className="error" role="alert">
          {job.error}
        </p>
      )}

      {busy && (
        <div className="actions start">
          {status === 'transcribing' && (
            <button type="button" className="btn primary" onClick={onStop}>
              Stop and keep what’s done
            </button>
          )}
          <button type="button" className="btn danger" onClick={onAbort}>
            Cancel
          </button>
        </div>
      )}
      {status === 'error' && (
        <div className="actions start">
          <button type="button" className="btn primary" onClick={onAbort}>
            Dismiss
          </button>
        </div>
      )}

      {partial?.length > 0 && status === 'transcribing' && (
        <details className="partial" open>
          <summary>Script so far</summary>
          <ol className="script script-preview">
            {partial.map((s, i) => (
              <li key={i} className="script-line">
                <span className="tc">{formatTimestamp(s.start)}</span>
                <span className="line-text">{s.text}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
