import { createRoot } from 'react-dom/client';
import { App } from './App';
import './ui/base.css';
import './ui/screens.css';

// Pinch and double-tap zoom would fire in the middle of a phrase.
for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, (x) => x.preventDefault(), { passive: false });
createRoot(document.getElementById('root')!).render(<App />);

// Test hook, only with ?debug in the address.
if (location.search.includes('debug')) void Promise.all([import('./audio/engine'), import('./trumpet/player'), import('./band/conductor'), import('./store/settings')]).then(([a, b, c, d]) => Object.assign(globalThis, { pt: { engine: a.engine, player: b.player, conductor: c.conductor, settings: d.settings } }));
