import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Camera, Loader2, RotateCcw, ScanFace, Shirt, User } from 'lucide-react';
import type { AvatarLook } from '../types';
import { useGame, useStore } from '../lib/store';
import { avatarParams } from '../lib/gamification';
import { analyzeAvatarPhoto, hasKey } from '../lib/ai';
import { prepareImage } from '../lib/image';
import { cx } from '../lib/util';
import { Button, Segmented, Sheet, Toggle } from './ui';
import { useToast } from './Toast';
import { BEARD_LABEL, DEFAULT_LOOK, EYE_COLORS, getLook, GLASSES_LABEL, HAIR_COLORS, HAIR_LABEL, sanitizeLook, SHIRT_COLORS, SKIN_TONES } from './avatarLook';
import type { AvatarFraming } from './Avatar3D';

const Avatar3D = lazy(() => import('./Avatar3D'));

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-mute">{title}</p>
      {children}
    </div>
  );
}

/** Farbkreise + „eigene Farbe“ über den System-Farbwähler. */
function Swatches({ value, colors, onChange, label }: { value: string; colors: string[]; onChange: (c: string) => void; label: string }) {
  const custom = !colors.includes(value.toLowerCase());
  return (
    <div className="flex flex-wrap gap-2.5">
      {colors.map((c, i) => (
        <button
          key={c}
          type="button"
          aria-label={`${label} ${i + 1}`}
          aria-pressed={value.toLowerCase() === c}
          onClick={() => onChange(c)}
          className={cx('h-10 w-10 rounded-full border-2 transition', value.toLowerCase() === c ? 'scale-110 border-accent' : 'border-white/10')}
          style={{ background: c }}
        />
      ))}
      <label
        className={cx('relative flex h-10 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 text-xs font-bold', custom ? 'scale-110 border-accent' : 'border-dashed border-line text-mute')}
        style={custom ? { background: value } : undefined}
        aria-label={`${label}: eigene Farbe`}
      >
        {!custom && '+'}
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      </label>
    </div>
  );
}

function Options<T extends string>({ value, labels, onChange }: { value: T; labels: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(labels) as T[]).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={cx('min-h-11 rounded-xl px-3.5 text-sm font-semibold transition', value === k ? 'bg-accent text-black' : 'bg-card2 text-mute')}
        >
          {labels[k]}
        </button>
      ))}
    </div>
  );
}

export function AvatarEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, update, today } = useStore();
  const game = useGame();
  const toast = useToast();
  const [look, setLook] = useState<AvatarLook>(() => getLook(state.settings));
  const [framing, setFraming] = useState<AvatarFraming>('face');
  const [hideGear, setHideGear] = useState(true);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const params = useMemo(() => avatarParams(state, today, game.level.level, game.streak.current), [state, today, game.level.level, game.streak.current]);
  const keyOk = hasKey(state.ai);

  useEffect(() => {
    if (open) setLook(getLook(state.settings));
    // nur beim Öffnen übernehmen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = <K extends keyof AvatarLook>(k: K, v: AvatarLook[K]) => setLook((l) => ({ ...l, [k]: v }));

  const save = () => {
    update((d) => void (d.settings.avatarLook = look));
    toast('Avatar gespeichert', 'success');
    onClose();
  };

  const fromPhoto = async (file?: File) => {
    if (!file) return;
    setLoading(true);
    try {
      const img = await prepareImage(file, 1024);
      const r = await analyzeAvatarPhoto(state.ai, img, {
        hairStyles: Object.keys(HAIR_LABEL),
        beards: Object.keys(BEARD_LABEL),
        glasses: Object.keys(GLASSES_LABEL),
        skinTones: SKIN_TONES,
        hairColors: HAIR_COLORS,
        eyeColors: EYE_COLORS,
      });
      setLook((l) => sanitizeLook({ ...l, ...r, shirtColor: l.shirtColor } as Partial<AvatarLook>));
      setFraming('face');
      toast('Aus Foto übernommen', 'success', r.summary || 'Prüfe das Ergebnis und passe an, was nicht stimmt.');
    } catch (e) {
      toast('Foto-Analyse fehlgeschlagen', 'error', (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Avatar anpassen"
      footer={
        <div className="flex gap-2">
          <Button onClick={() => setLook({ ...DEFAULT_LOOK })} icon={<RotateCcw size={16} />} aria-label="Zurücksetzen">
            Reset
          </Button>
          <Button variant="primary" size="lg" className="flex-1" onClick={save}>
            Speichern
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Vorschau */}
        <div className="sticky top-0 z-10 -mx-5 bg-card px-5 pb-2">
          <div className="relative overflow-hidden rounded-3xl border border-line/70 bg-[radial-gradient(ellipse_at_50%_35%,#1d2a12_0%,#121417_55%,#0e0f12_100%)]">
            <Suspense fallback={<div className="flex h-56 items-center justify-center text-sm text-faint">Avatar lädt …</div>}>
              <Avatar3D params={params} look={look} hideGear={hideGear} framing={framing} className="h-56 w-full" />
            </Suspense>
            <div className="absolute left-3 top-3">
              <Segmented
                size="sm"
                value={framing}
                onChange={setFraming}
                options={[
                  { value: 'face', label: <ScanFace size={16} aria-label="Gesicht" /> },
                  { value: 'body', label: <User size={16} aria-label="Ganzkörper" /> },
                ]}
              />
            </div>
          </div>
          <label className="mt-2 flex items-center justify-between gap-3 text-sm text-mute">
            <span className="flex items-center gap-2">
              <Shirt size={16} /> Freigeschaltete Ausrüstung zeigen
            </span>
            <Toggle checked={!hideGear} onChange={(v) => setHideGear(!v)} label="Ausrüstung zeigen" />
          </label>
        </div>

        {/* Selfie – nur mit API-Key */}
        {keyOk && (
        <div className="rounded-2xl border border-accent/25 bg-accent/5 p-4">
          <p className="font-semibold">Aus Foto übernehmen</p>
          <p className="mt-1 text-xs text-mute">
            Die KI erkennt Hautton, Haare, Bart, Brille & Statur aus einem Selfie. Das Foto wird nur an deinen KI-Anbieter gesendet und nicht gespeichert.
          </p>
          <input ref={fileRef} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => {
              fromPhoto(e.target.files?.[0] ?? undefined);
              e.target.value = '';
            }} />
          <Button className="mt-3 w-full" disabled={!keyOk || loading} onClick={() => fileRef.current?.click()} icon={loading ? <Loader2 size={18} className="animate-spin" /> : <Camera size={18} />}>
            {loading ? 'KI analysiert …' : 'Selfie aufnehmen oder wählen'}
          </Button>
        </div>
        )}

        <Section title="Hautton">
          <Swatches value={look.skin} colors={SKIN_TONES} onChange={(c) => set('skin', c)} label="Hautton" />
        </Section>
        <Section title="Frisur">
          <Options value={look.hairStyle} labels={HAIR_LABEL} onChange={(v) => set('hairStyle', v)} />
        </Section>
        <Section title="Haarfarbe">
          <Swatches value={look.hairColor} colors={HAIR_COLORS} onChange={(c) => set('hairColor', c)} label="Haarfarbe" />
        </Section>
        <Section title="Bart">
          <Options value={look.beard} labels={BEARD_LABEL} onChange={(v) => set('beard', v)} />
        </Section>
        <Section title="Brille">
          <Options value={look.glasses} labels={GLASSES_LABEL} onChange={(v) => set('glasses', v)} />
        </Section>
        <Section title="Augenfarbe">
          <Swatches value={look.eyeColor} colors={EYE_COLORS} onChange={(c) => set('eyeColor', c)} label="Augenfarbe" />
        </Section>
        <Section title="Statur">
          <Segmented
            value={look.build}
            onChange={(v) => set('build', v)}
            options={[
              { value: 'schmal', label: 'Schmal' },
              { value: 'mittel', label: 'Mittel' },
              { value: 'breit', label: 'Breit' },
            ]}
          />
        </Section>
        <Section title="Körperform">
          <Segmented
            value={look.figure}
            onChange={(v) => set('figure', v)}
            options={[
              { value: 'gerade', label: 'Gerade' },
              { value: 'kurvig', label: 'Kurvig' },
            ]}
          />
        </Section>
        <Section title="Lieblingsfarbe Shirt">
          <Swatches value={look.shirtColor} colors={SHIRT_COLORS} onChange={(c) => set('shirtColor', c)} label="Shirt-Farbe" />
        </Section>
        <p className="text-xs text-faint">Muskeln, Haltung, Aura und Ausrüstung kommen weiterhin von deinem Fortschritt.</p>
      </div>
    </Sheet>
  );
}
