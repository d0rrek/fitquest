import type { AppState, DateKey } from '../types';
import { isValidKey, toKey } from './date';
import { parseNumber } from './util';

export interface HealthRecord {
  date: DateKey;
  steps?: number;
  sleepHours?: number;
  weight?: number;
}

const STEP_KEYS = ['steps', 'schritte', 'step_count', 'stepcount'];
const SLEEP_KEYS = ['sleep', 'schlaf', 'sleephours', 'sleep_hours'];
const SLEEP_MIN_KEYS = ['sleepmin', 'sleep_min', 'sleepminutes', 'schlafmin'];
const WEIGHT_KEYS = ['weight', 'gewicht', 'kg'];
const DATE_KEYS = ['date', 'datum', 'day', 'tag'];

/** Datum in vielen Formaten akzeptieren: 2026-12-17, 17.12.2026, ISO-Zeitstempel, "17. Dez. 2026". */
export function parseDate(raw: unknown, fallback: DateKey): DateKey {
  if (raw == null || raw === '') return fallback;
  const s = String(raw).trim();
  if (isValidKey(s.slice(0, 10))) return s.slice(0, 10);
  const de = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
  if (de) {
    const y = de[3].length === 2 ? 2000 + Number(de[3]) : Number(de[3]);
    const key = `${y}-${de[2].padStart(2, '0')}-${de[1].padStart(2, '0')}`;
    if (isValidKey(key)) return key;
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return toKey(d);
  return fallback;
}

/**
 * Schlaf normalisieren. Kurzbefehle liefern je nach Aufbau Stunden, Minuten oder Sekunden –
 * wir erkennen das automatisch: ≤ 24 → Stunden, ≤ 1440 → Minuten, sonst Sekunden. "7:30" geht auch.
 */
export function parseSleep(raw: unknown, unit: 'auto' | 'min' = 'auto'): number | undefined {
  if (raw == null || raw === '') return undefined;
  const s = String(raw).trim();
  const hm = s.match(/^(\d{1,2}):(\d{2})/);
  if (hm) return Math.round((Number(hm[1]) + Number(hm[2]) / 60) * 100) / 100;
  const hText = s.match(/^(\d+)\s*(?:h|std)\.?\s*(?:(\d+)\s*(?:m|min))?/i);
  if (hText) return Math.round((Number(hText[1]) + Number(hText[2] ?? 0) / 60) * 100) / 100;
  let n = parseNumber(s, 'decimal');
  if (n == null || n < 0) return undefined;
  if (unit === 'min') n = n / 60;
  else if (n > 1440) n = n / 3600;
  else if (n > 24) n = n / 60;
  return Math.round(n * 100) / 100;
}

function pick(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const [k, v] of Object.entries(obj)) if (keys.includes(k.toLowerCase().trim())) return v;
  return undefined;
}

function recordFromObject(obj: Record<string, unknown>, fallbackDate: DateKey): HealthRecord | null {
  const date = parseDate(pick(obj, DATE_KEYS), fallbackDate);
  const stepsRaw = pick(obj, STEP_KEYS);
  const sleepRaw = pick(obj, SLEEP_KEYS);
  const sleepMinRaw = pick(obj, SLEEP_MIN_KEYS);
  const weightRaw = pick(obj, WEIGHT_KEYS);
  const rec: HealthRecord = { date };
  const steps = parseNumber(stepsRaw, 'int');
  if (steps != null && steps >= 0 && steps < 200_000) rec.steps = Math.round(steps);
  const sleep = sleepMinRaw != null ? parseSleep(sleepMinRaw, 'min') : parseSleep(sleepRaw);
  if (sleep != null && sleep <= 24) rec.sleepHours = sleep;
  const weight = parseNumber(weightRaw, 'decimal');
  if (weight != null && weight > 25 && weight < 400) rec.weight = Math.round(weight * 10) / 10;
  return rec.steps != null || rec.sleepHours != null || rec.weight != null ? rec : null;
}

/**
 * JSON tolerant lesen. Kurzbefehle setzen Variablen im deutschen Zahlenformat ein (7,25)
 * und iOS macht aus " gern typografische Anführungszeichen – beides wird repariert.
 */
function parseJsonLenient(text: string): unknown {
  const fixed = text
    .replace(/[„“”″]/g, '"')
    .replace(/[‚‘’]/g, "'")
    // Schritte immer als Text lesen: "steps": 6.500 (deutscher Tausenderpunkt) wäre als JSON-Zahl 6,5
    .replace(/("(?:steps|schritte)"\s*:\s*)(-?[\d.,]+)(?=\s*[,}\]])/gi, '$1"$2"')
    // unquotierte Dezimalzahl mit Komma (z. B. "sleep": 7,25) → Text
    .replace(/:\s*(-?\d+,\d+)(?=\s*[,}\]])/g, ': "$1"');
  try {
    return JSON.parse(fixed);
  } catch {
    /* letzter Versuch: lose "schlüssel": wert-Paare je Objekt einsammeln */
  }
  const chunks = fixed.match(/\{[^{}]*\}/g) ?? [fixed];
  return chunks.map((chunk) => {
    const obj: Record<string, unknown> = {};
    for (const m of chunk.matchAll(/["']?([\wäöüÄÖÜ]+)["']?\s*:\s*(?:"([^"]*)"|'([^']*)'|([^,}\]]+))/g)) {
      obj[m[1]] = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    }
    return obj;
  });
}

/**
 * Akzeptiert:
 *  • URL / Query-String:  ?steps=6500&sleep=7.5&date=2026-12-17
 *  • JSON-Objekt:         {"steps": 6500, "sleep": 7.5, "date": "2026-12-17"}
 *  • JSON-Array:          [{...}, {...}]  (mehrere Tage nachtragen)
 *  • Zeilen "Schritte: 6500" / "Schlaf: 7,5"
 */
export function parseHealthInput(input: string, fallbackDate: DateKey): HealthRecord[] {
  const text = input.trim();
  if (!text) return [];
  // JSON
  if (/^[[{]/.test(text)) {
    const data = parseJsonLenient(text);
    const list = Array.isArray(data) ? data : [data];
    return list
      .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
      .map((x) => recordFromObject(x, fallbackDate))
      .filter((x): x is HealthRecord => x !== null);
  }
  // Query-String / URL
  if (text.includes('=')) {
    const q = text.includes('?') ? text.slice(text.indexOf('?') + 1) : text;
    const params = new URLSearchParams(q.replace(/\s*\n\s*/g, '&'));
    const obj: Record<string, unknown> = {};
    params.forEach((v, k) => (obj[k] = v));
    const r = recordFromObject(obj, fallbackDate);
    return r ? [r] : [];
  }
  // "Schlüssel: Wert"-Zeilen
  const obj: Record<string, unknown> = {};
  for (const line of text.split(/\n|;/)) {
    const m = line.match(/^\s*([\wäöüÄÖÜ_]+)\s*[:=]\s*(.+)$/);
    if (m) obj[m[1]] = m[2];
  }
  const r = recordFromObject(obj, fallbackDate);
  return r ? [r] : [];
}

/** Prüft die aktuelle URL auf Health-Parameter. */
export function readHealthFromUrl(fallbackDate: DateKey): HealthRecord[] {
  const params = new URLSearchParams(window.location.search);
  const relevant = [...STEP_KEYS, ...SLEEP_KEYS, ...SLEEP_MIN_KEYS, ...WEIGHT_KEYS];
  let found = false;
  params.forEach((_, k) => {
    if (relevant.includes(k.toLowerCase())) found = true;
  });
  if (!found) return [];
  return parseHealthInput(`?${params.toString()}`, fallbackDate);
}

export function clearHealthParamsFromUrl() {
  const url = new URL(window.location.href);
  const keys = [...STEP_KEYS, ...SLEEP_KEYS, ...SLEEP_MIN_KEYS, ...WEIGHT_KEYS, ...DATE_KEYS];
  for (const k of [...url.searchParams.keys()]) if (keys.includes(k.toLowerCase())) url.searchParams.delete(k);
  window.history.replaceState(null, '', url.pathname + (url.searchParams.toString() ? `?${url.searchParams}` : '') + url.hash);
}

/** Schreibt Health-Daten in den State (für immer-Drafts). */
export function applyHealthRecords(draft: AppState, records: HealthRecord[], source: 'shortcut' | 'json' | 'manuell') {
  for (const r of records) {
    const day = (draft.days[r.date] ??= { date: r.date, supplements: {} });
    if (r.steps != null) day.steps = r.steps;
    if (r.sleepHours != null) day.sleepHours = r.sleepHours;
    if (r.weight != null) day.weight = r.weight;
    day.healthSource = source;
    day.healthImportedAt = new Date().toISOString();
  }
}

export function describeRecords(records: HealthRecord[]): string {
  return records
    .map((r) => {
      const parts: string[] = [];
      if (r.steps != null) parts.push(`${r.steps.toLocaleString('de-DE')} Schritte`);
      if (r.sleepHours != null) parts.push(`${r.sleepHours.toLocaleString('de-DE', { maximumFractionDigits: 1 })} h Schlaf`);
      if (r.weight != null) parts.push(`${r.weight.toLocaleString('de-DE')} kg`);
      return `${r.date.split('-').reverse().join('.')}: ${parts.join(', ')}`;
    })
    .join(' · ');
}
