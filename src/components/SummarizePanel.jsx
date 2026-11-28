import { useEffect, useId, useRef, useState } from 'react';
import { clampMaxTokens, getProvider, KEY_NOTICE } from '../lib/providers/index.js';
import { effectiveModel } from '../lib/settings.js';
import { maskKey } from '../lib/keyStore.js';
import { buildSummaryPrompt, previewRequest } from '../lib/summary.js';
import { copyText } from '../lib/browser.js';
import { href } from '../lib/router.js';
import ModelFields from './ModelFields.jsx';

/**
 * Optional bring-your-own-key "Summarize". Shows exactly what will be sent
 * (the transcript text only, never audio), then streams the reply with a Stop button.
 */
export default function SummarizePanel({ transcript, settings, onSettingsChange, keyStore, onSummary, notify }) {
  const uid = useId();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [output, setOutput] = useState('');
  const [status, setStatus] = useState('idle'); // idle | running | done | error
  const [error, setError] = useState(null);
  const [stopReason, setStopReason] = useState(null);
  const abortRef = useRef(null);
  const provider = getProvider(settings.provider);
  const key = provider.needsKey ? keyStore.get(provider.id) : '';
  const model = effectiveModel(settings, provider.id);
  const maxTokens = clampMaxTokens(settings.maxTokens);
  const { system, prompt, chars, tokens } = buildSummaryPrompt(transcript);
  const empty = !transcript.segments.some((s) => s.text.trim());

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    abortRef.current?.abort();
    setError(null);
  }, [provider.id]);

  const send = async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setOutput('');
    setError(null);
    setStopReason(null);
    setStatus('running');
    let text = '';
    try {
      const res = await provider.stream({
        key,
        model,
        maxTokens,
        system,
        prompt,
        signal: ctrl.signal,
        onText: (t) => {
          text += t;
          setOutput((o) => o + t);
        },
      });
      setStopReason(res.stopReason);
      setStatus('done');
      if (text.trim()) onSummary(text.trim());
    } catch (err) {
      if (err.kind === 'aborted') {
        setStatus('done');
        setStopReason('stopped');
      } else {
        setError(err);
        setStatus('error');
      }
    }
  };

  const missingKey = provider.needsKey && !key;
  const preview = previewOpen ? previewRequest(provider, { key, model, maxTokens, system, prompt }) : null;

  return (
    <section className="panel summarize" aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`}>Summarize with AI (optional, bring your own key)</h2>
      <p className="small">
        Creates a summary, key decisions and action items. Only when you press <strong>Send</strong>, the <strong>transcript text</strong>{' '}
        (never the audio) goes directly from your browser to the provider below. {KEY_NOTICE}
      </p>
      <ModelFields settings={settings} onChange={onSettingsChange} getKey={(id) => keyStore.get(id)} notify={notify} compact />
      {missingKey ? (
        <p>
          To summarize with {provider.shortLabel}, add your own API key in <a href={href('settings')}>Settings</a>.
        </p>
      ) : (
        <>
          <p className="small muted">
            {provider.needsKey ? `Using ${provider.shortLabel} key ${maskKey(key)}. ` : 'Runs on the Ollama server on this computer. '}
            About {tokens.toLocaleString()} input tokens ({chars.toLocaleString()} characters).
          </p>
          <div className="actions start">
            <button type="button" className="btn" aria-expanded={previewOpen} onClick={() => setPreviewOpen((v) => !v)} disabled={empty}>
              {previewOpen ? 'Hide what will be sent' : 'Review what will be sent'}
            </button>
            {status === 'running' ? (
              <button type="button" className="btn danger" onClick={() => abortRef.current?.abort()}>
                Stop
              </button>
            ) : (
              <button type="button" className="btn primary" onClick={send} disabled={empty || !previewOpen} title={previewOpen ? undefined : 'Review what will be sent first'}>
                Send to {provider.shortLabel}
              </button>
            )}
            {output && status !== 'running' && (
              <button type="button" className="btn" onClick={async () => notify((await copyText(output)) ? 'Summary copied' : 'Copy failed')}>
                Copy summary
              </button>
            )}
          </div>
          {!previewOpen && !empty && <p className="small muted">Review the request first; the Send button unlocks once it's open.</p>}
        </>
      )}

      {preview && (
        <div className="preview" aria-label="Exact request preview">
          <p className="small">
            <strong>Exactly this request will be sent</strong> (your key is masked here):
          </p>
          <pre className="raw">
            {`${preview.method} ${preview.url}\n`}
            {Object.entries(preview.headers)
              .map(([k, v]) => `${k}: ${v}`)
              .join('\n')}
            {`\n\n${preview.body}`}
          </pre>
        </div>
      )}

      <p className="small" role="status">
        {status === 'running' && `Summarizing with ${provider.shortLabel}…`}
        {status === 'done' &&
          (stopReason === 'stopped' ? 'Stopped.' : stopReason === 'max_tokens' ? 'Done (hit the max tokens limit). Saved with this transcript.' : 'Done. Saved with this transcript.')}
      </p>
      {error && (
        <p className="error" role="alert">
          {error.message}
          {(error.kind === 'invalid_key' || error.kind === 'no_key') && (
            <>
              {' '}
              <a href={href('settings')}>Open Settings</a>
            </>
          )}
        </p>
      )}
      {(output || status === 'running') && (
        <pre className="raw ai-output" aria-busy={status === 'running'} aria-label="AI summary" tabIndex={0}>
          {output}
        </pre>
      )}
      {!output && transcript.summary && status === 'idle' && (
        <>
          <h3>Saved summary</h3>
          <pre className="raw ai-output" tabIndex={0}>
            {transcript.summary}
          </pre>
        </>
      )}
    </section>
  );
}
