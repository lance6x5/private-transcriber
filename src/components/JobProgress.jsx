import { formatBytes } from '../lib/progress.js';
import { formatClock } from '../lib/audio.js';
import { languageName } from '../lib/languages.js';
import { getModel } from '../lib/models.js';

export function BackendBadge({ device, reason }) {
  if (!device) return null;
  return (
    <span className={`badge ${device === 'webgpu' ? 'badge-gpu' : 'badge-wasm'}`} title={reason || undefined}>
      {device === 'webgpu' ? 'WebGPU (graphics card)' : 'WASM (CPU)'}
    </span>
  );
}

/** Progress for the current job: decode → model download → per-chunk transcription. */
export default function JobProgress({ job, settings, onStop, onAbort }) {
  const { status, download, chunk, partial, source } = job;
  const busy = ['decoding', 'loading', 'transcribing'].includes(status);
  if (!busy && status !== 'error') return null;
  const model = getModel(settings.model);
  const chunkPct = chunk?.total ? Math.round((chunk.index / chunk.total) * 100) : 0;

  return (
    <section className="panel job" aria-labelledby="job-h" aria-busy={busy}>
      <h2 id="job-h">{status === 'error' ? 'Something went wrong' : 'Transcribing on your device'}</h2>
      {source && (
        <p className="small muted">
          {source.title}
          {source.duration ? ` · ${formatClock(source.duration)}` : ''} · Whisper {model.label}
          {job.language ? ` · ${languageName(job.language)}` : ''}
        </p>
      )}
      <p>
        Backend: <BackendBadge device={job.device} reason={job.deviceReason} />{' '}
        {job.deviceReason && <span className="small muted">{job.deviceReason}</span>}
      </p>

      <div role="status" aria-live="polite" className="job-steps">
        {status === 'decoding' && <p>Decoding audio locally…</p>}
        {status === 'loading' && (
          <div>
            <p>
              {download?.total
                ? `Downloading model: ${formatBytes(download.loaded)} of ${formatBytes(download.total)} (only the first time)`
                : 'Preparing the model…'}
            </p>
            <progress max="100" value={download?.total ? download.percent : undefined} aria-label="Model download progress" />
          </div>
        )}
        {status === 'transcribing' && chunk && (
          <div>
            <p>
              {chunk.index} of {chunk.total} chunk{chunk.total === 1 ? '' : 's'} done ({chunkPct}%) · 30-second windows with 5 s overlap
            </p>
            <progress max="100" value={chunkPct} aria-label="Transcription progress" />
          </div>
        )}
      </div>
      {job.warning && <p className="warning small">{job.warning}</p>}
      {status === 'error' && (
        <p className="error" role="alert">
          {job.error}
        </p>
      )}

      {busy && (
        <div className="actions start">
          {status === 'transcribing' && (
            <button type="button" className="btn" onClick={onStop}>
              Stop and keep what's done
            </button>
          )}
          <button type="button" className="btn danger" onClick={onAbort}>
            Cancel
          </button>
        </div>
      )}
      {status === 'error' && (
        <div className="actions start">
          <button type="button" className="btn" onClick={onAbort}>
            Dismiss
          </button>
        </div>
      )}

      {partial?.length > 0 && status === 'transcribing' && (
        <details className="partial" open>
          <summary>Transcript so far</summary>
          <p className="partial-text">{partial.map((s) => s.text).join(' ')}</p>
        </details>
      )}
    </section>
  );
}
