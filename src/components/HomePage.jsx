import { useEffect, useRef, useState } from 'react';
import Recorder from './Recorder.jsx';
import TranscribeOptions from './TranscribeOptions.jsx';
import JobProgress from './JobProgress.jsx';
import { TapeStrip } from './Studio.jsx';
import { ACCEPT } from '../lib/audio.js';
import { FAQ } from '../lib/faq.js';
import { defaultTitle } from '../lib/transcripts.js';
import { listCachedModels } from '../lib/modelCache.js';

export function PrivacyBadge() {
  return (
    <p className="privacy-badge">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" focusable="false">
        <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M12 3 5 6v5c0 4.4 3 8.4 7 9.6 4-1.2 7-5.2 7-9.6V6z" />
        <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="m8.8 12 2.2 2.2 4.2-4.4" />
      </svg>
      Transcribed on your device. Your audio is never uploaded.
    </p>
  );
}

function FileIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
      <path d="M5 2.5h6.5L15 6v11.5H5z M11.5 2.5V6H15" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M8 12.5v-3l4-1v3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="7.2" cy="12.8" r="1.1" fill="currentColor" />
      <circle cx="11.2" cy="11.8" r="1.1" fill="currentColor" />
    </svg>
  );
}

export default function HomePage({ settings, onSettingsChange, transcriber, titleRef, onRecordingChange }) {
  const { job, start, stop, abort } = transcriber;
  const [dragging, setDragging] = useState(false);
  const [recording, setRecording] = useState(false);
  const [cached, setCached] = useState(null);
  const fileRef = useRef(null);
  const busy = ['decoding', 'loading', 'transcribing', 'preloading'].includes(job.status);
  const showJob = ['decoding', 'loading', 'transcribing', 'error'].includes(job.status);

  useEffect(() => {
    listCachedModels()
      .then((list) => setCached(new Set(list.map((m) => m.repo))))
      .catch(() => setCached(null));
  }, [job.status]);

  const pickFile = (file) => {
    if (!file || busy || recording) return;
    start(file, { title: defaultTitle('file', new Date(), file.name), kind: 'file' });
  };
  const onLive = (live) => {
    setRecording(live);
    onRecordingChange?.(live);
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

      <section className="console" aria-label="Transcriber">
        <div className="module setup">
          <h2 className="plate">Model and language</h2>
          <TranscribeOptions settings={settings} onChange={onSettingsChange} disabled={busy || recording} cachedRepos={cached} />
        </div>

        <div
          className={`module deck${dragging ? ' dragging' : ''}`}
          onDragOver={(e) => {
            if (busy || recording) return;
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pickFile(e.dataTransfer.files?.[0]);
          }}
        >
          <h2 className="plate">Add audio</h2>
          {showJob ? (
            <JobProgress job={job} settings={settings} onStop={stop} onAbort={abort} />
          ) : (
            <>
              {!recording && (
                <>
                  <TapeStrip empty={dragging ? 'Let go to load this file' : 'Drop an audio or video file here'} label="Recording" />
                  <p className="deck-hint">
                    <strong>Open a file or record from your microphone.</strong>{' '}
                    <span className="muted">MP3, M4A, WAV, WebM, MP4 and more, decoded on this device. Transcription starts straight away with the model and language you chose.</span>
                  </p>
                </>
              )}
              <div className={recording ? '' : 'actions start deck-actions'}>
                {!recording && (
                  <button type="button" className="btn primary" onClick={() => fileRef.current?.click()} disabled={busy}>
                    <FileIcon /> Choose a file
                  </button>
                )}
                <Recorder
                  disabled={busy}
                  onLiveChange={onLive}
                  onComplete={(blob) => start(blob, { title: defaultTitle('recording'), kind: 'recording' })}
                />
              </div>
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
            </>
          )}
        </div>
      </section>

      <div className="notes">
        <section className="landing how" aria-labelledby="how-h">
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
              <strong>Transcribe.</strong> Whisper runs in a background worker using your graphics card (WebGPU) when available, or WebAssembly. Long
              recordings are split into overlapping 30-second sections and stitched back together.
            </li>
            <li>
              <strong>Edit and export.</strong> Click a timecode to hear that line, fix words, name the speakers, find and replace, then export TXT,
              Markdown, SRT or VTT.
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
      </div>
    </>
  );
}
