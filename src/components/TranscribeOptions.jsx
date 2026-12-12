import { useId } from 'react';
import { MODELS, sizeLabel } from '../lib/models.js';
import { LANGUAGES_BY_NAME } from '../lib/languages.js';
import { hasWebGpu } from '../lib/browser.js';

/** Model size (three console keys), spoken language and translate. */
export default function TranscribeOptions({ settings, onChange, disabled = false, cachedRepos = null }) {
  const uid = useId();
  const likelyDevice = settings.backend !== 'wasm' && hasWebGpu() ? 'webgpu' : 'wasm';
  return (
    <div className="options">
      <fieldset className="model-pick" disabled={disabled}>
        <legend>Model size</legend>
        <div className="keys">
          {MODELS.map((m) => {
            const cached = cachedRepos?.has(m.repo);
            const on = settings.model === m.id;
            return (
              <label key={m.id} className={`key${on ? ' on' : ''}`}>
                <input type="radio" name={`${uid}-model`} value={m.id} checked={on} onChange={() => onChange({ model: m.id })} />
                <span className="key-lamp" aria-hidden="true" />
                <span className="key-name">{m.label}</span>
                <span className="key-hint">{m.hint}</span>
                <span className="key-meta">{cached ? 'Downloaded' : `${sizeLabel(m, likelyDevice)} download`}</span>
              </label>
            );
          })}
        </div>
        <p className="small muted">
          Downloaded once from Hugging Face, then kept in this browser. Sizes are approximate
          {likelyDevice === 'webgpu' ? ' for your graphics card (WebGPU uses a higher-precision encoder)' : ' for the processor (WASM)'}.
        </p>
      </fieldset>
      <div className="option-row">
        <div className="field">
          <label htmlFor={`${uid}-lang`}>Spoken language</label>
          <select id={`${uid}-lang`} value={settings.language} onChange={(e) => onChange({ language: e.target.value })} disabled={disabled}>
            <option value="auto">Detect automatically</option>
            {LANGUAGES_BY_NAME.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="field checkbox-field">
          <label className="check">
            <input type="checkbox" checked={settings.translate} onChange={(e) => onChange({ translate: e.target.checked })} disabled={disabled} />
            <span>Translate to English</span>
          </label>
          <p className="small muted">Writes an English translation instead of a word-for-word transcript.</p>
        </div>
      </div>
    </div>
  );
}
