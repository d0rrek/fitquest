import type { AppSettings, AvatarLook, BeardStyle, GlassesStyle, HairStyle } from '../types';

// Bewusst nicht in Avatar3D.tsx, damit Dashboard & Settings das Three.js-Bundle nicht sofort laden.

export const SKIN_TONES = ['#f6d7bd', '#f1c9a5', '#e0ac85', '#d29a6e', '#c68863', '#a8714c', '#8a5a3c', '#6b4532', '#4f3326'];
export const HAIR_COLORS = ['#141110', '#2e1f16', '#4a3020', '#6e4628', '#9a6a3c', '#c49a5e', '#e0c48a', '#8f3b1b', '#b0552a', '#8c8c8c', '#e8e4dc'];
export const EYE_COLORS = ['#4a2e1c', '#7a5230', '#5d7a3a', '#3f6f8f', '#7c8c99'];
export const SHIRT_COLORS = ['#4b5563', '#1f2937', '#1e3a8a', '#7f1d1d', '#14532d', '#6b21a8', '#f5f5f4', '#c2410c'];

export const HAIR_LABEL: Record<HairStyle, string> = {
  glatze: 'Glatze',
  buzz: 'Buzz Cut',
  kurz: 'Kurz',
  scheitel: 'Seitenscheitel',
  undercut: 'Undercut',
  locken: 'Locken',
  mittel: 'Mittellang',
  lang: 'Lang',
  zopf: 'Zopf',
  dutt: 'Dutt',
};
export const BEARD_LABEL: Record<BeardStyle, string> = {
  keiner: 'Kein Bart',
  stoppeln: 'Stoppeln',
  kurz: 'Kurzer Bart',
  voll: 'Vollbart',
  schnurrbart: 'Schnurrbart',
  kinnbart: 'Kinnbart',
};
export const GLASSES_LABEL: Record<GlassesStyle, string> = { keine: 'Keine', rund: 'Rund', eckig: 'Eckig' };

export const DEFAULT_LOOK: AvatarLook = {
  skin: SKIN_TONES[2],
  hairStyle: 'kurz',
  hairColor: HAIR_COLORS[1],
  beard: 'keiner',
  glasses: 'keine',
  eyeColor: EYE_COLORS[0],
  build: 'mittel',
  figure: 'gerade',
  shirtColor: SHIRT_COLORS[0],
};

/** Alte Hautton-Indizes (5 Töne) auf die neue Palette abbilden. */
const LEGACY_SKIN = ['#f1c9a5', '#e0ac85', '#c68863', '#9a6646', '#6b4532'];

const HEX = /^#[0-9a-f]{6}$/i;

export function getLook(settings: AppSettings): AvatarLook {
  const l = settings.avatarLook;
  if (!l) return { ...DEFAULT_LOOK, skin: LEGACY_SKIN[settings.avatarSkin] ?? DEFAULT_LOOK.skin };
  return sanitizeLook(l);
}

/** Fehlende/ungültige Felder (z. B. aus alten Backups oder KI-Antworten) auffüllen. */
export function sanitizeLook(l: Partial<AvatarLook>): AvatarLook {
  const pick = <T extends string>(v: unknown, allowed: readonly T[], fb: T): T => (allowed.includes(v as T) ? (v as T) : fb);
  const color = (v: unknown, fb: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fb);
  return {
    skin: color(l.skin, DEFAULT_LOOK.skin),
    hairStyle: pick(l.hairStyle, Object.keys(HAIR_LABEL) as HairStyle[], DEFAULT_LOOK.hairStyle),
    hairColor: color(l.hairColor, DEFAULT_LOOK.hairColor),
    beard: pick(l.beard, Object.keys(BEARD_LABEL) as BeardStyle[], DEFAULT_LOOK.beard),
    glasses: pick(l.glasses, Object.keys(GLASSES_LABEL) as GlassesStyle[], DEFAULT_LOOK.glasses),
    eyeColor: color(l.eyeColor, DEFAULT_LOOK.eyeColor),
    build: pick(l.build, ['schmal', 'mittel', 'breit'] as const, DEFAULT_LOOK.build),
    figure: pick(l.figure, ['gerade', 'kurvig'] as const, DEFAULT_LOOK.figure),
    shirtColor: color(l.shirtColor, DEFAULT_LOOK.shirtColor),
  };
}
