import { href } from '../lib/router.js';
import { OnAirLamp, RibbonMic } from './Studio.jsx';

const NAV = [
  ['home', 'Transcribe'],
  ['library', 'Library'],
  ['settings', 'Settings'],
  ['about', 'About & models'],
];

export default function Header({ route, onAir, onAirReason }) {
  const current = route.name === 'transcript' ? 'library' : route.name;
  return (
    <header className="app-header">
      <div className="header-inner">
        <a className="brand" href={href('home')} aria-label="Hushscribe home">
          <RibbonMic size={34} />
          <span className="wordmark">Hushscribe</span>
        </a>
        <nav aria-label="Main" className="main-nav">
          <ul className="nav">
            {NAV.map(([name, label]) => (
              <li key={name}>
                <a href={href(name)} aria-current={current === name ? 'page' : undefined}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <OnAirLamp lit={onAir} reason={onAirReason} />
      </div>
    </header>
  );
}
