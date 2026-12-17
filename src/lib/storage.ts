import type { AppState } from '../types';
import { createDefaultState } from '../data/defaults';

export const STORAGE_KEY = 'fitquest:v1';

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Fehlende Felder mit Standardwerten auffüllen (vorwärtskompatibel für spätere Versionen). */
function mergeDefaults<T>(defaults: T, value: unknown): T {
  if (!isObject(defaults) || !isObject(value)) return (value === undefined ? defaults : (value as T));
  const out: Record<string, unknown> = { ...defaults };
  for (const [k, v] of Object.entries(value)) {
    const d = (defaults as Record<string, unknown>)[k];
    out[k] = isObject(d) && isObject(v) && !k.match(/^(days|shifts|planOverrides|weekPlan)$/) ? mergeDefaults(d, v) : v;
  }
  return out as T;
}

export function migrate(raw: unknown): AppState {
  const defaults = createDefaultState();
  if (!isObject(raw)) return defaults;
  const merged = mergeDefaults(defaults, raw);
  // Sicherheitsnetze für Arrays
  for (const key of ['supplements', 'exercises', 'templates', 'meals', 'workouts', 'recipes', 'jokers', 'favorites'] as const) {
    if (!Array.isArray(merged[key])) (merged as unknown as Record<string, unknown>)[key] = defaults[key];
  }
  if (!isObject(merged.questbook)) merged.questbook = defaults.questbook;
  merged.questbook.started ??= {};
  merged.questbook.claimed ??= {};
  merged.version = 1;
  return merged;
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return migrate(JSON.parse(raw));
  } catch (err) {
    console.error('Konnte Daten nicht laden', err);
    return createDefaultState();
  }
}

export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.error('Speichern fehlgeschlagen', err);
    return false;
  }
}

/** Bittet den Browser, den Speicher nicht automatisch zu löschen. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* nicht unterstützt */
  }
}

export interface BackupFile {
  app: 'fitquest';
  exportedAt: string;
  state: AppState;
}

export function buildBackup(state: AppState, includeKeys: boolean): BackupFile {
  const copy: AppState = JSON.parse(JSON.stringify(state));
  if (!includeKeys) {
    copy.ai.anthropicKey = '';
    copy.ai.openaiKey = '';
  }
  return { app: 'fitquest', exportedAt: new Date().toISOString(), state: copy };
}

/** Backup als Datei teilen (iOS Share-Sheet → "In Dateien sichern") oder herunterladen. */
export async function exportBackup(state: AppState, includeKeys: boolean): Promise<'shared' | 'downloaded'> {
  const backup = buildBackup(state, includeKeys);
  const json = JSON.stringify(backup, null, 2);
  const date = new Date().toISOString().slice(0, 10);
  const filename = `fitquest-backup-${date}.json`;
  const file = new File([json], filename, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({ files: [file], title: 'FitQuest Backup' });
      return 'shared';
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') throw err;
      /* sonst Fallback auf Download */
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}

export function parseBackup(text: string): AppState {
  const data = JSON.parse(text);
  const state = isObject(data) && data.app === 'fitquest' && isObject(data.state) ? data.state : data;
  if (!isObject(state) || !('goals' in state) || !('meals' in state)) {
    throw new Error('Keine gültige FitQuest-Backup-Datei.');
  }
  return migrate(state);
}
