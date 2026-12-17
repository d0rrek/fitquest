import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { produce, type Draft } from 'immer';
import type { AppState, DateKey, XpEntry } from '../types';
import { loadState, saveState } from './storage';
import { logicalToday } from './date';
import { computeStreak, computeXpLedger, levelInfo, totalXp, type StreakInfo } from './gamification';

interface StoreValue {
  state: AppState;
  update: (recipe: (draft: Draft<AppState>) => void) => void;
  replace: (next: AppState) => void;
  today: DateKey;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadState());
  const [today, setToday] = useState<DateKey>(() => logicalToday(state.settings.dayStartHour));
  const stateRef = useRef(state);
  stateRef.current = state;

  const update = useCallback((recipe: (draft: Draft<AppState>) => void) => {
    setState((prev) => produce(prev, recipe));
  }, []);
  const replace = useCallback((next: AppState) => setState(next), []);

  // Speichern (entprellt) + sofort beim Verlassen/Minimieren (iOS beendet PWAs gerne ohne Vorwarnung)
  useEffect(() => {
    const t = setTimeout(() => saveState(state), 250);
    return () => clearTimeout(t);
  }, [state]);
  useEffect(() => {
    const flush = () => saveState(stateRef.current);
    const onVis = () => {
      if (document.visibilityState === 'hidden') flush();
      else setToday(logicalToday(stateRef.current.settings.dayStartHour));
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flush);
    const iv = setInterval(() => setToday(logicalToday(stateRef.current.settings.dayStartHour)), 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flush);
      clearInterval(iv);
    };
  }, []);
  useEffect(() => {
    setToday(logicalToday(state.settings.dayStartHour));
  }, [state.settings.dayStartHour]);

  const value = useMemo(() => ({ state, update, replace, today }), [state, update, replace, today]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore außerhalb des StoreProvider');
  return ctx;
}

export interface GameInfo {
  ledger: XpEntry[];
  xp: number;
  level: ReturnType<typeof levelInfo>;
  streak: StreakInfo;
}

const GameContext = createContext<GameInfo | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const { state, today } = useStore();
  // Nur neu berechnen, wenn sich XP-relevante Daten ändern (nicht bei jeder Eingabe im aktiven Workout).
  const value = useMemo(() => {
    const ledger = computeXpLedger(state, today);
    const xp = totalXp(ledger);
    return { ledger, xp, level: levelInfo(xp), streak: computeStreak(state, today) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state.meals, state.days, state.workouts, state.exercises, state.supplements, state.goals, state.jokers,
    state.shifts, state.defaultShift, state.weekPlan, state.planOverrides, state.templates, state.questbook, today,
  ]);
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameInfo {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame außerhalb des GameProvider');
  return ctx;
}
