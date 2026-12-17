import type { DateKey } from '../types';

const pad = (n: number) => String(n).padStart(2, '0');

/** Lokales Datum → 'YYYY-MM-DD' (bewusst NICHT toISOString, das wäre UTC). */
export function toKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0); // Mittag → keine DST-Probleme
}

/**
 * Logischer "Heute"-Tag. Für Schichtarbeit: vor `dayStartHour` Uhr (z. B. 04:00)
 * zählt alles noch zum Vortag – ein Snack um 2 Uhr in der Nachtschicht landet
 * also beim richtigen Tag.
 */
export function logicalToday(dayStartHour = 4, now = new Date()): DateKey {
  const d = new Date(now.getTime() - dayStartHour * 3600_000);
  return toKey(d);
}

export function addDays(key: DateKey, n: number): DateKey {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
}

export function daysBetween(a: DateKey, b: DateKey): number {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000);
}

/** Wochentag 0 = Sonntag … 6 = Samstag */
export function weekday(key: DateKey): number {
  return fromKey(key).getDay();
}

/** Montag der Woche (ISO-Woche beginnt Montag). */
export function weekStart(key: DateKey): DateKey {
  const wd = weekday(key);
  const diff = wd === 0 ? -6 : 1 - wd;
  return addDays(key, diff);
}

export function weekDays(key: DateKey): DateKey[] {
  const start = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** ISO-Kalenderwoche als Schlüssel, z. B. '2026-W51'. */
export function isoWeekKey(key: DateKey): string {
  const d = fromKey(key);
  const target = new Date(d.valueOf());
  const dayNr = (d.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const week = 1 + Math.round(((target.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
  return `${target.getFullYear()}-W${pad(week)}`;
}

export function lastNDays(endKey: DateKey, n: number): DateKey[] {
  return Array.from({ length: n }, (_, i) => addDays(endKey, i - n + 1));
}

const WD_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WD_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

export const weekdayShort = (key: DateKey) => WD_SHORT[weekday(key)];
export const weekdayLong = (key: DateKey) => WD_LONG[weekday(key)];
export const WEEKDAY_LONG = WD_LONG;

export function formatDate(key: DateKey, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit' }): string {
  return fromKey(key).toLocaleDateString('de-DE', opts);
}

export function formatDayLabel(key: DateKey, today: DateKey): string {
  const diff = daysBetween(today, key);
  if (diff === 0) return 'Heute';
  if (diff === -1) return 'Gestern';
  if (diff === 1) return 'Morgen';
  return `${weekdayShort(key)}, ${formatDate(key)}`;
}

export function isValidKey(s: unknown): s is DateKey {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = fromKey(s);
  return toKey(d) === s;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Gute Nacht';
  if (h < 11) return 'Guten Morgen';
  if (h < 17) return 'Hallo';
  if (h < 22) return 'Guten Abend';
  return 'Gute Nacht';
}
