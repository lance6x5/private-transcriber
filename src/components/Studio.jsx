import { useId } from 'react';
import { formatClock } from '../lib/audio.js';

/** Ribbon-microphone emblem (inline SVG, inherits the text colour). */
export function RibbonMic({ size = 28, className = '' }) {
  return (
    <svg className={`ribbon-mic ${className}`} viewBox="0 0 32 44" width={size * (32 / 44)} height={size} aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="8" y="2" width="16" height="26" rx="8" />
        <path d="M11.5 9h9M10.5 13h11M10.5 17h11M10.5 21h11M11.5 25h9" strokeWidth="1.6" />
        <path d="M4.5 14v3.5a11.5 11.5 0 0 0 23 0V14" />
        <path d="M16 29v9M10 41h12" />
      </g>
    </svg>
  );
}

/** The studio's red ON AIR lamp. Lit while recording or transcribing. */
export function OnAirLamp({ lit, reason = '' }) {
  return (
    <span className={`on-air${lit ? ' lit' : ''}`} role="img" aria-label={lit ? `On air: ${reason || 'working'}` : 'Off air'}>
      <span aria-hidden="true">On air</span>
    </span>
  );
}

/** One tape reel. `pack` (0–1) is how much tape is wound on it. */
function Reel({ pack, spinning, side }) {
  const r = 16 + 18 * Math.sqrt(Math.max(0, Math.min(1, pack)));
  return (
    <svg className={`reel reel-${side}${spinning ? ' spinning' : ''}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="47" className="reel-flange" />
      <circle cx="50" cy="50" r="37" className="reel-groove" />
      <circle cx="50" cy="50" r={r} className="reel-pack" />
      <g className="reel-spokes">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <circle key={a} cx="50" cy="8.5" r="2.6" transform={`rotate(${a} 50 50)`} className="reel-hole" />
        ))}
        <circle cx="50" cy="50" r="11" className="reel-hub" />
        {[0, 120, 240].map((a) => (
          <rect key={a} x="48.4" y="40.5" width="3.2" height="6" rx="1.2" transform={`rotate(${a} 50 50)`} className="reel-notch" />
        ))}
        <circle cx="50" cy="50" r="2.6" className="reel-notch" />
      </g>
    </svg>
  );
}

function bars(values, width, gap) {
  // One path of vertical bars centred on the tape's middle line.
  let d = '';
  values.forEach((v, i) => {
    const h = Math.max(3, Math.min(92, v * 0.92));
    const x = i * (width + gap);
    d += `M${x} ${50 - h / 2}h${width}v${h}h${-width}z`;
  });
  return d;
}

/**
 * A strip of magnetic tape running between two reels, with the audio drawn on
 * it as a waveform. `peaks` are 0–100 values; `progress` (0–1) lights the part
 * already played or transcribed and moves the head. With `onSeek`, an
 * accessible range input over the tape moves the playhead.
 */
export function TapeStrip({ peaks = [], progress = null, spinning = false, duration = 0, onSeek, label = 'Recording', empty, className = '' }) {
  const uid = useId();
  const n = peaks.length;
  const p = progress == null ? 0 : Math.max(0, Math.min(1, progress));
  const split = progress == null ? 0 : Math.round(p * n);
  const W = 3;
  const G = 1.6;
  const vbW = Math.max(1, n * (W + G) - G);
  return (
    <div className={`tape-deck ${className}`}>
      <Reel pack={1 - p * 0.85} spinning={spinning} side="supply" />
      <div className="tape">
        {n > 0 ? (
          <svg className="tape-wave" viewBox={`0 0 ${vbW} 100`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
            {split > 0 && <path className="wave-played" d={bars(peaks.slice(0, split), W, G)} />}
            <path className="wave-ahead" d={bars(peaks.slice(split), W, G)} transform={`translate(${split * (W + G)} 0)`} />
          </svg>
        ) : (
          <span className="tape-empty">{empty}</span>
        )}
        {progress != null && n > 0 && <span className="tape-head" style={{ left: `${p * 100}%` }} aria-hidden="true" />}
        {onSeek && duration > 0 && (
          <>
            <label htmlFor={`${uid}-seek`} className="visually-hidden">
              Position in {label.toLowerCase()}
            </label>
            <input
              id={`${uid}-seek`}
              className="tape-seek"
              type="range"
              min="0"
              max={Math.round(duration * 10)}
              step="1"
              value={Math.round(p * duration * 10)}
              aria-valuetext={`${formatClock(p * duration)} of ${formatClock(duration)}`}
              onChange={(e) => onSeek(Number(e.target.value) / 10)}
            />
          </>
        )}
      </div>
      <Reel pack={0.15 + p * 0.85} spinning={spinning} side="takeup" />
    </div>
  );
}
