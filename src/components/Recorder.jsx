import { useEffect, useRef, useState } from 'react';
import { formatClock, levelFromBytes, pickRecorderMime } from '../lib/audio.js';

/**
 * Microphone recorder (MediaRecorder) with a live timer and level meter.
 * The recording stays in memory and is handed to `onComplete(blob)`.
 */
export default function Recorder({ onComplete, disabled }) {
  const [state, setState] = useState('idle'); // idle | requesting | recording
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const refs = useRef({});

  const cleanup = () => {
    const r = refs.current;
    cancelAnimationFrame(r.raf);
    clearInterval(r.timer);
    r.stream?.getTracks().forEach((t) => t.stop());
    r.ctx?.close?.().catch(() => {});
    refs.current = {};
    setLevel(0);
  };
  useEffect(() => cleanup, []);

  const startRec = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Recording is not supported in this browser. You can still upload an audio file.');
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
      // Level meter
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
      const tick = () => {
        if (analyser) {
          analyser.getByteTimeDomainData(bytes);
          setLevel(levelFromBytes(bytes));
        }
        refs.current.raf = requestAnimationFrame(tick);
      };
      const t0 = Date.now();
      refs.current = { stream, rec, ctx, discard: false, timer: setInterval(() => setElapsed((Date.now() - t0) / 1000), 250) };
      setElapsed(0);
      rec.start(1000);
      tick();
      setState('recording');
    } catch (err) {
      cleanup();
      setState('idle');
      setError(
        err?.name === 'NotAllowedError'
          ? 'Microphone access was blocked. Allow it in your browser’s site settings, or upload a file instead.'
          : err?.name === 'NotFoundError'
            ? 'No microphone was found.'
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

  const pct = Math.round(level * 100);
  return (
    <div className="recorder">
      {state === 'recording' ? (
        <>
          <div className="rec-live" role="group" aria-label="Recording">
            <span className="rec-dot" aria-hidden="true" />
            <span className="rec-time" aria-live="off">
              {formatClock(elapsed)}
            </span>
            <div className="meter" role="meter" aria-label="Microphone level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
              <div className="meter-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="actions start">
            <button type="button" className="btn primary" onClick={() => stopRec(false)}>
              Stop and transcribe
            </button>
            <button type="button" className="btn" onClick={() => stopRec(true)}>
              Discard
            </button>
          </div>
          <p className="small muted">Recording stays in this tab’s memory until you transcribe it.</p>
        </>
      ) : (
        <button type="button" className="btn record" onClick={startRec} disabled={disabled || state === 'requesting'}>
          <span className="rec-dot static" aria-hidden="true" /> {state === 'requesting' ? 'Waiting for microphone…' : 'Start recording'}
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
