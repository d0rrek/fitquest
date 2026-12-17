import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import type { Tab } from './types';
import { GameProvider, StoreProvider, useGame, useStore } from './lib/store';
import { ToastProvider, useToast } from './components/Toast';
import { BottomNav } from './components/BottomNav';
import Quests from './pages/Quests';
import { claimableCount } from './lib/questbook';
import { Button, Sheet } from './components/ui';
import { applyHealthRecords, clearHealthParamsFromUrl, describeRecords, readHealthFromUrl } from './lib/health';
import { titleForLevel, UNLOCKS } from './lib/gamification';
import Dashboard from './pages/Dashboard';
import Nutrition from './pages/Nutrition';
import Training from './pages/Training';
const Progress = lazy(() => import('./pages/Progress'));
import Settings from './pages/Settings';

// ---------------------------------------------------------------------------
// Navigation (Tab + optionale Absicht, z. B. "Foto-Scanner öffnen")
// ---------------------------------------------------------------------------
export type Intent = 'scan-meal' | 'scan-menu' | 'text-meal' | 'add-meal' | 'start-workout' | 'health-import' | null;
interface Nav {
  tab: Tab;
  go: (tab: Tab, intent?: Intent) => void;
  intent: Intent;
  consumeIntent: () => void;
}
const NavContext = createContext<Nav>({ tab: 'dashboard', go: () => {}, intent: null, consumeIntent: () => {} });
export const useNav = () => useContext(NavContext);

const TAB_KEY = 'fitquest:tab';

function Shell() {
  const { state, update, today } = useStore();
  const game = useGame();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem(TAB_KEY) as Tab) || 'dashboard');
  const [intent, setIntent] = useState<Intent>(null);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const [flexSignal, setFlexSignal] = useState(0);

  const go = useCallback((t: Tab, i: Intent = null) => {
    setTab(t);
    setIntent(i);
    sessionStorage.setItem(TAB_KEY, t);
    window.scrollTo({ top: 0 });
  }, []);
  const consumeIntent = useCallback(() => setIntent(null), []);

  // Apple-Health-Import über URL-Parameter (iOS Kurzbefehl → ?steps=…&sleep=…)
  const urlChecked = useRef(false);
  useEffect(() => {
    if (urlChecked.current) return;
    urlChecked.current = true;
    const records = readHealthFromUrl(today);
    if (records.length) {
      update((d) => applyHealthRecords(d, records, 'shortcut'));
      clearHealthParamsFromUrl();
      toast('Apple Health importiert', 'success', describeRecords(records));
    }
  }, [today, update, toast]);

  // Neue XP-Einträge als Toast anzeigen
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const keys = new Set(game.ledger.map((e) => e.key));
    if (seen.current) {
      const fresh = game.ledger.filter((e) => !seen.current!.has(e.key) && e.date === today);
      const total = fresh.reduce((s, e) => s + e.amount, 0);
      if (fresh.length === 1) toast(`+${fresh[0].amount} XP`, 'xp', fresh[0].label);
      else if (fresh.length > 1) toast(`+${total} XP`, 'xp', fresh.map((f) => f.label).join(' · '));
    }
    seen.current = keys;
  }, [game.ledger, today, toast]);

  // Level-Up erkennen
  useEffect(() => {
    const lvl = game.level.level;
    if (lvl > state.settings.lastLevelSeen) {
      setLevelUp(lvl);
      update((d) => {
        d.settings.lastLevelSeen = lvl;
      });
    } else if (lvl < state.settings.lastLevelSeen) {
      update((d) => {
        d.settings.lastLevelSeen = lvl;
      });
    }
  }, [game.level.level, state.settings.lastLevelSeen, update]);

  // Questbuch: Kapitel bis zum aktuellen Level freischalten (Zählbeginn = heute)
  useEffect(() => {
    const lvl = game.level.level;
    const missing: string[] = [];
    for (let l = 1; l <= lvl; l++) if (!state.questbook.started[String(l)]) missing.push(String(l));
    if (missing.length) update((d) => { for (const l of missing) d.questbook.started[l] = today; });
  }, [game.level.level, state.questbook.started, today, update]);

  const questsReady = useMemo(() => claimableCount(state, game.level.level, today), [state, game.level.level, today]);

  const newUnlocks = levelUp ? UNLOCKS.filter((u) => u.level === levelUp) : [];

  return (
    <NavContext.Provider value={{ tab, go, intent, consumeIntent }}>
      <div className="mx-auto min-h-full max-w-lg px-4 pb-nav">
        {tab === 'dashboard' && <Dashboard flexSignal={flexSignal} />}
        {tab === 'nutrition' && <Nutrition />}
        {tab === 'training' && <Training />}
        {tab === 'quests' && <Quests />}
        {tab === 'progress' && (
          <Suspense fallback={<p className="pt-safe py-10 text-center text-sm text-faint">Diagramme laden …</p>}>
            <Progress />
          </Suspense>
        )}
        {tab === 'settings' && <Settings />}
      </div>
      <BottomNav tab={tab} onChange={(t) => go(t)} trainingActive={!!state.activeWorkout} questsReady={questsReady} />

      <Sheet open={levelUp !== null} onClose={() => setLevelUp(null)} title="Level Up!">
        <div className="animate-pop flex flex-col items-center gap-3 py-4 text-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-accent/15 text-accent glow-accent">
            <Trophy size={48} />
          </div>
          <p className="text-glow font-display text-5xl font-black text-accent">Level {levelUp}</p>
          <p className="text-lg font-semibold">{levelUp ? titleForLevel(levelUp) : ''}</p>
          {newUnlocks.length > 0 ? (
            newUnlocks.map((u) => (
              <p key={u.id} className="rounded-2xl bg-card2 px-4 py-3 text-sm">
                🔓 Neu freigeschaltet: <b>{u.name}</b> – {u.description}
              </p>
            ))
          ) : (
            <p className="text-sm text-mute">Dein Avatar wird athletischer – bleib dran!</p>
          )}
          <Button
            variant="primary"
            size="lg"
            className="mt-2 w-full"
            onClick={() => {
              setLevelUp(null);
              go('dashboard');
              setFlexSignal(Date.now());
            }}
          >
            Avatar ansehen
          </Button>
        </div>
      </Sheet>
    </NavContext.Provider>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <StoreProvider>
        <GameProvider>
          <Shell />
        </GameProvider>
      </StoreProvider>
    </ToastProvider>
  );
}
