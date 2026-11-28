import { useEffect, useRef, useState } from 'react';
import Recorder from './Recorder.jsx';
import TranscribeOptions from './TranscribeOptions.jsx';
import JobProgress from './JobProgress.jsx';
import { ACCEPT } from '../lib/audio.js';
import { FAQ } from '../lib/faq.js';
import { defaultTitle } from '../lib/transcripts.js';
import { listCachedModels } from '../lib/modelCache.js';

export function PrivacyBadge() {
  return (
    <p className="privacy-badge">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
        <path fill="currentColor" d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5zm-1.2 14.2-3.5-3.5 1.4-1.4 2.1 2.1 4.6-4.6 1.4 1.4z" />
      </svg>
      Transcribed on your device. Your audio is never uploaded.
    </p>
  );
}

export default function HomePage({ settings, onSettingsChange, transcriber, titleRef }) {
  const { job, start, stop, abort } = transcriber;
  const [tab, setTab] = useState('upload');
  const [dragging, setDragging] = useState(false);
  const [cached, setCached] = useState(null);
  const fileRef = useRef(null);
  const busy = ['decoding', 'loading', 'transcribing', 'preloading'].includes(job.status);

  useEffect(() => {
    listCachedModels()
      .then((list) => setCached(new Set(list.map((m) => m.repo))))
      .catch(() => setCached(null));
  }, [job.status]);

  const pickFile = (file) => {
    if (!file || busy) return;
    start(file, { title: defaultTitle('file', new Date(), file.name), kind: 'file' });
  };

  return (
    <>
      <section className="hero" aria-labelledby="page-title">
        <h1 id="page-title" ref={titleRef} tabIndex={-1}>
          Free private transcription: audio to text, no upload
        </h1>
        <p className="lead">
          Hushscribe turns recordings into text with OpenAI’s open-source Whisper model running <strong>inside your browser</strong>.
          Nothing is uploaded, there’s no account, and it works offline once the model has downloaded.
        </p>
        <PrivacyBadge />
      </section>

      <section className="panel" aria-labelledby="input-h">
        <h2 id="input-h">1. Add audio</h2>
        <div className="tabs" role="tablist" aria-label="Audio source">
          {[
            ['upload', 'Upload a file'],
            ['record', 'Record'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              tabIndex={tab === id ? 0 : -1}
              className={`tab${tab === id ? ' active' : ''}`}
              onClick={() => setTab(id)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  const next = tab === 'upload' ? 'record' : 'upload';
                  setTab(next);
                  document.getElementById(`tab-${next}`)?.focus();
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'upload' ? (
          <div id="panel-upload" role="tabpanel" aria-labelledby="tab-upload">
            <div
              className={`dropzone${dragging ? ' dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                pickFile(e.dataTransfer.files?.[0]);
              }}
            >
              <p>
                <strong>Drop an audio or video file here</strong>
                <br />
                <span className="small muted">MP3, M4A, WAV, WebM, MP4 and more. Decoded locally with the Web Audio API.</span>
              </p>
              <button type="button" className="btn primary" onClick={() => fileRef.current?.click()} disabled={busy}>
                Choose a file
              </button>
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT}
                className="visually-hidden"
                tabIndex={-1}
                aria-label="Choose an audio or video file"
                onChange={(e) => {
                  pickFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        ) : (
          <div id="panel-record" role="tabpanel" aria-labelledby="tab-record">
            <Recorder disabled={busy} onComplete={(blob) => start(blob, { title: defaultTitle('recording'), kind: 'recording' })} />
          </div>
        )}
      </section>

      <section className="panel" aria-labelledby="opts-h">
        <h2 id="opts-h">2. Options</h2>
        <TranscribeOptions settings={settings} onChange={onSettingsChange} disabled={busy} cachedRepos={cached} />
      </section>

      <JobProgress job={job} settings={settings} onStop={stop} onAbort={abort} />

      <section className="landing" aria-labelledby="how-h">
        <h2 id="how-h">How it works</h2>
        <ol className="steps">
          <li>
            <strong>Pick a model.</strong> The first time, your browser downloads the Whisper weights from Hugging Face (about 40–250 MB)
            and keeps them in its cache.
          </li>
          <li>
            <strong>Add audio.</strong> Record from your microphone or open a file. It is decoded and resampled to 16 kHz mono on your device.
          </li>
          <li>
            <strong>Transcribe.</strong> Whisper runs in a background worker using WebGPU when available, or WebAssembly. Long recordings are split
            into overlapping 30-second windows and stitched back together.
          </li>
          <li>
            <strong>Edit and export.</strong> Click timestamps to jump in the audio, fix words, find and replace, then export TXT, Markdown, SRT or VTT.
          </li>
        </ol>
        <p className="small muted">
          Want to check? Open your browser’s DevTools → Network while transcribing: you’ll see model files coming in, never your audio going out.
          Or turn off Wi-Fi after the model has downloaded. It still works.
        </p>
      </section>

      <section className="landing faq" aria-labelledby="faq-h">
        <h2 id="faq-h">Frequently asked questions</h2>
        {FAQ.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>
    </>
  );
}
