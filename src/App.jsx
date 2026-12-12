import { useCallback, useEffect, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import HomePage from './components/HomePage.jsx';
import TranscriptPage from './components/TranscriptPage.jsx';
import LibraryPage from './components/LibraryPage.jsx';
import SettingsPage from './components/SettingsPage.jsx';
import AboutPage from './components/AboutPage.jsx';
import { useHash, useToast, useTranscriber } from './hooks.js';
import { parseHash, href, navigate } from './lib/router.js';
import { loadSettings, saveSettings, migrateSettings } from './lib/settings.js';
import { createKeyStore } from './lib/keyStore.js';
import { cleanTranscript, newId } from './lib/transcripts.js';
import { putTranscript } from './lib/db.js';
import { sessionAudio } from './lib/browser.js';

export default function App() {
  const hash = useHash();
  const route = parseHash(hash);
  const [settings, setSettings] = useState(loadSettings);
  const keyStoreRef = useRef(null);
  if (!keyStoreRef.current) keyStoreRef.current = createKeyStore();
  const [, setKeyVersion] = useState(0);
  const [toast, notify] = useToast();
  const [recording, setRecording] = useState(false);
  const titleRef = useRef(null);
  const firstRender = useRef(true);

  const updateSettings = useCallback((patch) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // A finished (or stopped) job becomes a saved transcript.
  const onFinished = useCallback(
    async (r) => {
      const s = settingsRef.current;
      const src = r.source || {};
      const now = Date.now();
      const rec = cleanTranscript({
        id: newId(),
        title: src.title,
        createdAt: now,
        updatedAt: now,
        duration: src.duration,
        language: r.language,
        task: s.translate ? 'translate' : 'transcribe',
        model: r.model,
        device: r.device,
        source: src.kind,
        segments: r.segments,
        peaks: src.peaks,
      });
      if (s.saveAudio && src.blob) {
        rec.audio = src.blob;
        rec.audioType = src.blob.type;
      }
      if (src.blob) sessionAudio.set(rec.id, src.blob);
      try {
        await putTranscript(rec);
      } catch (err) {
        notify(err.message);
      }
      notify(r.cancelled ? `Stopped after ${r.chunksDone} of ${r.total} chunks; partial transcript saved` : 'Transcript saved on this device');
      transcriberRef.current?.reset();
      navigate('transcript', rec.id);
    },
    [notify]
  );

  const transcriber = useTranscriber(settings, onFinished);
  const transcriberRef = useRef(transcriber);
  transcriberRef.current = transcriber;

  // Move focus to the new page's heading on navigation (not on first load).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  }, [route.name, route.id]);

  // Warn before closing the tab mid-transcription.
  useEffect(() => {
    const busy = ['decoding', 'loading', 'transcribing'].includes(transcriber.job.status);
    if (!busy) return undefined;
    const onBefore = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  }, [transcriber.job.status]);

  const working = ['decoding', 'loading', 'transcribing'].includes(transcriber.job.status);
  const onAir = recording || working;
  const onAirReason = recording ? 'recording' : 'transcribing';

  const common = { titleRef, notify };
  let page;
  switch (route.name) {
    case 'home':
      page = <HomePage {...common} settings={settings} onSettingsChange={updateSettings} transcriber={transcriber} onRecordingChange={setRecording} />;
      break;
    case 'transcript':
      page = <TranscriptPage {...common} key={route.id} id={route.id} settings={settings} onSettingsChange={updateSettings} keyStore={keyStoreRef.current} />;
      break;
    case 'library':
      page = <LibraryPage {...common} />;
      break;
    case 'settings':
      page = (
        <SettingsPage
          {...common}
          settings={settings}
          onChange={updateSettings}
          keyStore={keyStoreRef.current}
          onKeyChange={() => setKeyVersion((v) => v + 1)}
          transcriber={transcriber}
          onReset={() => {
            setSettings(migrateSettings(null));
            setKeyVersion((v) => v + 1);
          }}
        />
      );
      break;
    case 'about':
      page = <AboutPage {...common} />;
      break;
    default:
      page = (
        <section>
          <h1 id="page-title" ref={titleRef} tabIndex={-1}>
            Page not found
          </h1>
          <p>
            <a href={href('home')}>Go to the transcriber</a>
          </p>
        </section>
      );
  }

  return (
    <>
      <button type="button" className="skip-link" onClick={() => document.getElementById('main')?.focus()}>
        Skip to content
      </button>
      <Header route={route} onAir={onAir} onAirReason={onAirReason} />
      <main id="main" tabIndex={-1}>
        {page}
      </main>
      <Footer />
      <div className="toast" role="status" aria-live="polite">
        {toast}
      </div>
    </>
  );
}
