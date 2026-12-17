/** ID-Generator mit Fallback (crypto.randomUUID fehlt in unsicheren Kontexten, z. B. http://192.168…). */
export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      /* fällt durch */
    }
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const round = (v: number, step = 1) => Math.round(v / step) * step;

const nf0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

export const fmt = (v: number | undefined | null, digits: 0 | 1 | 2 = 0) =>
  v == null || Number.isNaN(v) ? '–' : (digits === 0 ? nf0 : digits === 1 ? nf1 : nf2).format(v);

/** Zahl robust parsen – akzeptiert "7,5", "7.5", "6.500" (Tausenderpunkt), "6 500". */
export function parseNumber(raw: unknown, kind: 'int' | 'decimal' = 'decimal'): number | undefined {
  if (raw == null) return undefined;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined;
  let s = String(raw).trim().replace(/\s|\u00a0|\u202f/g, '');
  if (!s) return undefined;
  // Einheiten/Text entfernen ("82,4 kg", "7,45 Std.") – sonst stört z. B. der Punkt aus "Std."
  s = s.replace(/[^\d.,-]/g, '').replace(/[.,]+$/, '');
  if (!s) return undefined;
  if (kind === 'int') {
    // Für Ganzzahlen (Schritte) alle Trennzeichen entfernen; Dezimalanteil abschneiden, falls eindeutig
    const m = s.match(/^(-?[\d.,]+?)(?:[.,](\d{1,2}))?$/);
    if (m && m[2] !== undefined && !/[.,]\d{3}$/.test(s)) s = m[1];
    const n = Number(s.replace(/[.,]/g, ''));
    return Number.isFinite(n) ? n : undefined;
  }
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // beide vorhanden → das letzte Zeichen ist der Dezimaltrenner
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (lastComma > -1) {
    s = s.replace(',', '.');
  }
  // erste Zahl nehmen – Einheiten wie "kg" oder "Std." stören so nicht
  const m = s.match(/-?\d+(?:\.\d+)?|-?\.\d+/);
  const n = m ? Number(m[0]) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

export function sum<T>(arr: T[], fn: (x: T) => number): number {
  let s = 0;
  for (const x of arr) s += fn(x) || 0;
  return s;
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function vibrate(pattern: number | number[] = 30) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* iOS unterstützt kein vibrate – ignorieren */
  }
}
