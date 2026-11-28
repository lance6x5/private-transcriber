import { useId } from 'react';
import { MODELS, sizeLabel } from '../lib/models.js';
import { LANGUAGES_BY_NAME } from '../lib/languages.js';
import { hasWebGpu } from '../lib/browser.js';

/** Model size, language and translate options. */
export default function TranscribeOptions({ settings, onChange, disabled = false, cachedRepos = null }) {
  const uid = useId();
  const likelyDevice = settings.backend !== 'wasm' && hasWebGpu() ? 'webgpu' : 'wasm';
  return (
    <div className="options">
      <fieldset className="model-pick" disabled={disabled}>
        <legend>Model size</legend>
        <div className="radio-cards">
          {MODELS.map((m) => {
            const cached = cachedRepos?.has(m.repo);
            return (
              <label key={m.id} className={`radio-card${settings.model === m.id ? ' selected' : ''}`}>
                <input type="radio" name={`${uid}-model`} value={m.id} checked={settings.model === m.id} onChange={() => onChange({ model: m.id })} />
                <span className="rc-title">
                  {m.label} <span className="muted">({m.hint})</span>
                </span>
                <span className="rc-meta small">
                  {cached ? 'Downloaded' : `${sizeLabel(m, likelyDevice)} download`}
                </span>
              </label>
            );
          })}
        </div>
        <p className="small muted">
          Downloaded once from Hugging Face, then cached in this browser. Sizes are approximate
          {likelyDevice === 'webgpu' ? ' for WebGPU (which uses a higher-precision encoder)' : ' for WASM'}.
        </p>
      </fieldset>
      <div className="grid-2">
        <div className="field">
          <label htmlFor={`${uid}-lang`}>Spoken language</label>
          <select id={`${uid}-lang`} value={settings.language} onChange={(e) => onChange({ language: e.target.value })} disabled={disabled}>
            <option value="auto">Auto-detect</option>
            {LANGUAGES_BY_NAME.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="field checkbox-field">
          <label>
            <input type="checkbox" checked={settings.translate} onChange={(e) => onChange({ translate: e.target.checked })} disabled={disabled} />{' '}
            Translate to English
          </label>
          <p className="small muted">Writes an English translation instead of a word-for-word transcript.</p>
        </div>
      </div>
    </div>
  );
}
