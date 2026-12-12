import { useCallback, useEffect, useRef, useState } from 'react';
import { TranscriberClient } from './lib/worker-client.js';
import { computePeaks, decodeToPcm } from './lib/audio.js';
import { maxDurationSec } from './lib/chunking.js';
import { formatClock } from './lib/audio.js';
import { requestPersistentStorage } from './lib/modelCache.js';

const IDLE = {
  status: 'idle', // idle | preloading | decoding | loading | transcribing | done | error
  device: null,
  readyModel: null,
  deviceReason: '',
  download: null, // { percent, loaded, total }
  chunk: null, // { index, total }
  partial: [],
  language: null,
  warning: '',
  error: '',
  source: null, // { title, kind, blob, duration, peaks }
  startedAt: 0, // when the first 30-second section started (for the time-left estimate)
};

/**
 * Owns the transcription worker and the state of the current job.
 * `onFinished(result)` is called with { segments, language, model, device, cancelled, source }.
 */
export function useTranscriber(settings, onFinished) {
  const [job, setJob] = useState(IDLE);
  const clientRef = useRef(null);
  const sourceRef = useRef(null);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const handle = useCallback((msg) => {
    switch (msg.type) {
      case 'status':
        setJob((j) => {
          let status = j.status;
          if (msg.phase === 'transcribing') status = 'transcribing';
          else if (msg.phase === 'ready' && j.status === 'preloading') status = 'idle';
          return {
            ...j,
            status,
            device: msg.device || j.device,
            deviceReason: msg.reason ?? j.deviceReason,
            readyModel: msg.phase === 'ready' ? msg.model : msg.phase === 'loading' ? null : j.readyModel,
          };
        });
        break;
      case 'download':
        setJob((j) => ({ ...j, download: { percent: msg.percent, loaded: msg.loaded, total: msg.total } }));
        break;
      case 'plan':
        setJob((j) => ({ ...j, chunk: { index: 0, total: msg.total }, startedAt: Date.now() }));
        break;
      case 'language':
        setJob((j) => ({ ...j, language: msg.code }));
        break;
      case 'chunk-start':
        setJob((j) => ({ ...j, chunk: { index: msg.index, total: msg.total } }));
        break;
      case 'chunk':
        setJob((j) => ({ ...j, chunk: { index: msg.index + 1, total: msg.total }, partial: msg.segments }));
        break;
      case 'warning':
        setJob((j) => ({ ...j, warning: msg.message }));
        break;
      case 'done':
        setJob((j) => ({ ...j, status: 'done', partial: msg.segments }));
        finishedRef.current?.({ ...msg, source: sourceRef.current });
        break;
      case 'error':
        setJob((j) => ({ ...j, status: 'error', error: msg.message }));
        break;
      default:
        break;
    }
  }, []);

  const client = useCallback(() => {
    if (!clientRef.current) clientRef.current = new TranscriberClient((m) => handle(m));
    return clientRef.current;
  }, [handle]);

  useEffect(() => () => clientRef.current?.terminate(), []);

  /** Decode a Blob/File locally and start transcribing it. */
  const start = useCallback(
    async (blob, { title, kind }) => {
      const s = settingsRef.current;
      sourceRef.current = { title, kind, blob, duration: 0 };
      setJob({ ...IDLE, status: 'decoding', source: sourceRef.current });
      let decoded;
      try {
        decoded = await decodeToPcm(blob);
      } catch (err) {
        setJob((j) => ({ ...j, status: 'error', error: err.message || 'Could not decode that audio.' }));
        return;
      }
      if (!decoded.pcm.length) {
        setJob((j) => ({ ...j, status: 'error', error: 'That file has no audio track.' }));
        return;
      }
      const max = maxDurationSec(globalThis.navigator?.deviceMemory);
      if (decoded.duration > max) {
        setJob((j) => ({
          ...j,
          status: 'error',
          error: `That recording is ${formatClock(decoded.duration)} long. On this device the limit is ${formatClock(max)}; split it into shorter parts and transcribe them one by one.`,
        }));
        return;
      }
      // Peaks are taken before the PCM buffer is handed to the worker.
      sourceRef.current = { ...sourceRef.current, duration: decoded.duration, peaks: computePeaks(decoded.pcm, 240) };
      setJob((j) => ({ ...j, status: 'loading', source: sourceRef.current }));
      requestPersistentStorage();
      client().post(
        {
          type: 'transcribe',
          pcm: decoded.pcm,
          language: s.language,
          task: s.translate ? 'translate' : 'transcribe',
          model: s.model,
          backend: s.backend,
        },
        [decoded.pcm.buffer]
      );
    },
    [client]
  );

  /** Download/prepare a model without transcribing (Settings "Download now"). */
  const preload = useCallback(() => {
    const s = settingsRef.current;
    setJob((j) => ({ ...j, status: 'preloading', download: null, error: '' }));
    client().post({ type: 'load', model: s.model, backend: s.backend });
  }, [client]);

  /** Stop after the current 30-second window; the partial transcript is kept. */
  const stop = useCallback(() => clientRef.current?.post({ type: 'cancel' }), []);

  /** Abort immediately (throws away the worker; the cached model reloads quickly). */
  const abort = useCallback(() => {
    clientRef.current?.terminate();
    clientRef.current = null;
    setJob(IDLE);
  }, []);

  const reset = useCallback(() => setJob(IDLE), []);

  return { job, start, stop, abort, reset, preload };
}

/** Subscribe to location.hash. */
export function useHash() {
  const [hash, setHash] = useState(() => (typeof location !== 'undefined' ? location.hash : ''));
  useEffect(() => {
    const on = () => setHash(location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}

/** Tiny toast helper: returns [message, notify]. */
export function useToast() {
  const [msg, setMsg] = useState('');
  const timer = useRef(0);
  const notify = useCallback((m) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 3500);
  }, []);
  return [msg, notify];
}
