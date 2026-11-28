import { href } from '../lib/router.js';

const NAV = [
  ['home', 'Transcribe'],
  ['library', 'Library'],
  ['settings', 'Settings'],
  ['about', 'About & models'],
];

export default function Header({ route }) {
  const current = route.name === 'transcript' ? 'library' : route.name;
  return (
    <header className="app-header">
      <div className="header-inner">
        <a className="brand" href={href('home')} aria-label="Hushscribe home">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Hushscribe" width="168" height="36" />
        </a>
        <nav aria-label="Main">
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
      </div>
    </header>
  );
}
