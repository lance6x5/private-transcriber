import { useEffect, useRef, useState } from 'react';
import { formatClock, levelFromBytes, pickRecorderMime } from '../lib/audio.js';
import { TapeStrip } from './Studio.jsx';

const HISTORY = 90; // level samples shown on the tape while recording
const SAMPLE_MS = 80;

/**
 * Microphone recorder (MediaRecorder). While recording, the live level is
 * written onto the tape strip as a rolling waveform, with a timer.
 * The recording stays in memory and is handed to `onComplete(blob)`.
 * Idle, it renders only the Record button (the deck shows the rest).
 */
export default function Recorder({ onComplete, disabled, onLiveChange }) {
  const [state, setState] = useState('idle'); // idle | requesting | recording
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState([]);
  const [error, setError] = useState('');
  const refs = useRef({});
  const liveRef = useRef(onLiveChange);
  liveRef.current = onLiveChange;

  const cleanup = () => {
    const r = refs.current;
    cancelAnimationFrame(r.raf);
    clearInterval(r.timer);
    r.stream?.getTracks().forEach((t) => t.stop());
    r.ctx?.close?.().catch(() => {});
    refs.current = {};
    setLevels([]);
  };
  useEffect(
    () => () => {
      cleanup();
      liveRef.current?.(false);
    },
    []
  );
  useEffect(() => {
    liveRef.current?.(state === 'recording');
  }, [state]);

  const startRec = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Recording is not supported in this browser. You can still open an audio file.');
      return;
    }
    setState('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mimeType = pickRecorderMime(MediaRecorder.isTypeSupported?.bind(MediaRecorder));
      const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        const discard = refs.current.discard;
        const type = rec.mimeType || mimeType || 'audio/webm';
        cleanup();
        setState('idle');
        if (!discard && chunks.length) onComplete(new Blob(chunks, { type }));
      };
      const AC = window.AudioContext || window.webkitAudioContext;
      let analyser = null;
      let ctx = null;
      if (AC) {
        ctx = new AC();
        analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(analyser);
      }
      const bytes = analyser ? new Uint8Array(analyser.fftSize) : null;
      let last = 0;
      let peak = 0;
      const tick = (t) => {
        if (analyser) {
          analyser.getByteTimeDomainData(bytes);
          peak = Math.max(peak, levelFromBytes(bytes));
          if (t - last >= SAMPLE_MS) {
            const v = Math.round(peak * 100);
            setLevels((l) => (l.length >= HISTORY ? [...l.slice(1), v] : [...l, v]));
            peak = 0;
            last = t;
          }
        }
        refs.current.raf = requestAnimationFrame(tick);
      };
      const t0 = Date.now();
      refs.current = { stream, rec, ctx, discard: false, timer: setInterval(() => setElapsed((Date.now() - t0) / 1000), 250) };
      setElapsed(0);
      rec.start(1000);
      refs.current.raf = requestAnimationFrame(tick);
      setState('recording');
    } catch (err) {
      cleanup();
      setState('idle');
      setError(
        err?.name === 'NotAllowedError'
          ? 'Microphone access was blocked. Allow it in your browser’s site settings, or open a file instead.'
          : err?.name === 'NotFoundError'
            ? 'No microphone was found. Plug one in, or open a file instead.'
            : `Could not start recording: ${err?.message || err}`
      );
    }
  };

  const stopRec = (discard = false) => {
    refs.current.discard = discard;
    try {
      refs.current.rec?.stop();
    } catch {
      cleanup();
      setState('idle');
    }
  };

  const current = levels[levels.length - 1] || 0;
  if (state === 'recording') {
    return (
      <div className="recorder live">
        <div role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={current}>
          <TapeStrip peaks={levels} spinning label="Recording" className="recording" />
        </div>
        <div className="deck-status">
          <span className="rec-light" aria-hidden="true" />
          <span className="rec-time" aria-label={`Recording time ${formatClock(elapsed)}`}>
            {formatClock(elapsed)}
          </span>
          <span className="small muted">Recording. It stays in this tab’s memory until you transcribe it.</span>
        </div>
        <div className="actions start">
          <button type="button" className="btn primary" onClick={() => stopRec(false)}>
            <StopIcon /> Stop and transcribe
          </button>
          <button type="button" className="btn" onClick={() => stopRec(true)}>
            Discard
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      <button type="button" className="btn record" onClick={startRec} disabled={disabled || state === 'requesting'}>
        <span className="rec-light" aria-hidden="true" /> {state === 'requesting' ? 'Waiting for the microphone…' : 'Record'}
      </button>
      {error && (
        <p className="error deck-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

function StopIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="10" height="10" rx="1.5" fill="currentColor" />
    </svg>
  );
}
