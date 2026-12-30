import { useEffect } from 'react';
import { BASE } from './audio/boot';
import { engine } from './audio/engine';
import { Chart } from './screens/Chart';
import { Exercise } from './screens/Exercise';
import { Home } from './screens/Home';
import { Jam, Stage } from './screens/Jam';
import { Learn, LessonScreen } from './screens/Learn';
import { LongTones, Practice, Sprint } from './screens/Practice';
import { pending } from './learn/drills';
import { Play } from './screens/Play';
import { SettingsScreen } from './screens/Settings';
import { Studio } from './screens/Studio';
import { toast, Toasts } from './ui/controls';
import { usePlace } from './ui/nav';

export function App() {
  const p = usePlace();
  useEffect(() => { engine.onfail = toast; engine.preload(BASE).catch(() => { /* reported when they press Play */ }); }, []);
  const screen = p.screen === 'play' ? <Play /> : p.screen === 'jam' ? <Jam /> : p.screen === 'stage' ? <Stage /> : p.screen === 'learn' ? <Learn /> : p.screen === 'chart' ? <Chart /> : p.screen === 'practice' ? <Practice />
    : p.screen === 'studio' ? <Studio /> : p.screen === 'settings' ? <SettingsScreen /> : p.screen === 'exercise' ? (p.param === 'long' ? <LongTones /> : p.param === 'sprint' ? <Sprint /> : p.param === 'drill' && pending ? <Exercise title={pending.title} cards={pending.cards} /> : <LessonScreen id={p.param!} key={p.param} />) : <Home />;
  return <>{screen}<Toasts /></>;
}
