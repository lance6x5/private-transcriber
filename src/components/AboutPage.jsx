import { MODELS, MODEL_LICENSE, MODEL_REVISION, modelCardUrl, sizeLabel } from '../lib/models.js';
import { MODEL_HOSTS, PROVIDER_HOSTS } from '../lib/csp.js';
import { href } from '../lib/router.js';

export default function AboutPage({ titleRef }) {
  return (
    <section aria-labelledby="page-title" className="about">
      <h1 id="page-title" ref={titleRef} tabIndex={-1}>
        About Hushscribe and its models
      </h1>
      <p className="lead">
        Hushscribe is a private transcriber: it runs OpenAI’s open-source Whisper speech-recognition model in your browser with{' '}
        <a href="https://github.com/huggingface/transformers.js" target="_blank" rel="noopener noreferrer">
          Transformers.js
        </a>{' '}
        and ONNX Runtime Web. Your audio, transcripts and summaries never leave your device unless you choose to send a transcript’s text to an AI
        provider with your own key.
      </p>

      <div className="panel">
        <h2>Models</h2>
        <table className="simple-table">
          <caption className="visually-hidden">Whisper models</caption>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Parameters</th>
              <th scope="col">Download (WASM / WebGPU)</th>
              <th scope="col">License</th>
            </tr>
          </thead>
          <tbody>
            {MODELS.map((m) => (
              <tr key={m.id}>
                <td>
                  <a href={modelCardUrl(m)} target="_blank" rel="noopener noreferrer">
                    Whisper {m.label}
                  </a>
                  <br />
                  <span className="small muted">{m.repo}</span>
                </td>
                <td>{m.params}</td>
                <td>
                  {sizeLabel(m, 'wasm')} / {sizeLabel(m, 'webgpu')}
                </td>
                <td>
                  <a href={MODEL_LICENSE.url} target="_blank" rel="noopener noreferrer">
                    MIT
                  </a>{' '}
                  <span className="small muted">(model card: Apache-2.0)</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">
          Weights: OpenAI Whisper, converted to ONNX by the onnx-community organisation on Hugging Face, requested at revision{' '}
          <code>{MODEL_REVISION}</code>. WASM uses 8-bit quantized encoder and decoder; WebGPU uses a full-precision encoder and a 4-bit decoder (as in the
          Transformers.js Whisper WebGPU example). Sizes are approximate; Settings shows the exact space used. Both licenses are permissive and allow
          commercial use.
        </p>
      </div>

      <div className="panel">
        <h2>Privacy: every network request this app can make</h2>
        <ul>
          <li>
            <strong>The app itself</strong> from lance6x5.github.io, including the ONNX Runtime WebAssembly files (self-hosted, no CDN).
          </li>
          <li>
            <strong>Model weights</strong>, once per model, from Hugging Face: {MODEL_HOSTS.map((h) => h.replace('https://', '')).join(', ')} (the Hub
            redirects large files to its storage CDNs). These are downloads only; nothing about your audio is sent.
          </li>
          <li>
            <strong>Only if you click Summarize → Send</strong>: the transcript text, directly to the provider you choose (
            {PROVIDER_HOSTS.map((h) => h.replace(/^https?:\/\//, '')).join(', ')}).
          </li>
        </ul>
        <p>
          There is <strong>no analytics, no visit counter, no cookies and no backend</strong>. A strict Content-Security-Policy makes the browser block any
          other connection, and the transcription worker inherits that policy.
        </p>
        <p className="small muted">
          Verify it yourself: open DevTools → Network while transcribing, or download a model and then transcribe with Wi-Fi turned off.
        </p>
      </div>

      <div className="panel">
        <h2>Tips</h2>
        <ul>
          <li>Base is the best balance for most recordings. Try Small for accents, noisy audio or non-English speech.</li>
          <li>WebGPU (Chrome, Edge, recent Safari) is much faster. The active backend is shown while transcribing.</li>
          <li>Whisper sometimes invents text during long silences or music; silent stretches are skipped to reduce this.</li>
          <li>
            Install Hushscribe as an app for offline use. Manage downloaded models in <a href={href('settings')}>Settings</a>.
          </li>
        </ul>
      </div>

      <div className="panel">
        <h2>More from Silverlight DevTech</h2>
        <ul>
          <li>
            <a href="https://lance6x5.github.io/private-file-toolkit/">Fileward</a>: PDF and image tools that never upload your files.
          </li>
          <li>
            <a href="https://lance6x5.github.io/prompt-library/">Promptvault</a>: a local-first library for your AI prompts.
          </li>
          <li>
            <a href="https://lance6x5.github.io/">All apps</a>
          </li>
        </ul>
      </div>
    </section>
  );
}
