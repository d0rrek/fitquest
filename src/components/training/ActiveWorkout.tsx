import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Clock, Flag, Info, Minus, Plus, Timer, Trophy, X, HeartPulse } from 'lucide-react';
import type { Exercise, WorkoutSession } from '../../types';
import { useStore } from '../../lib/store';
import { useToast } from '../Toast';
import { Button, Card, Chip, IconButton, NumberInput, Sheet } from '../ui';
import { bestBefore, e1rm, effectiveLoad, fmtKg, isSessionComplete, sessionVolume, suggestNext } from '../../lib/training';
import { XP } from '../../lib/gamification';
import { cx, fmt, vibrate } from '../../lib/util';

const RPE_OPTIONS = ['', '6', '7', '7.5', '8', '8.5', '9', '9.5', '10'];

function useElapsed(startIso: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - new Date(startIso).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    o.start();
    o.stop(ctx.currentTime + 0.4);
    setTimeout(() => ctx.close(), 600);
  } catch {
    /* ignorieren */
  }
}

function RestTimer({ until, onDone, onAdd }: { until: number; onDone: () => void; onAdd: (s: number) => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (left === 0) {
      beep();
      vibrate([200, 100, 200]);
      const t = setTimeout(onDone, 1500);
      return () => clearTimeout(t);
    }
  }, [left, onDone]);
  return (
    <div className="fixed inset-x-0 z-30 mx-auto flex max-w-lg items-center gap-3 px-4" style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}>
      <div className={cx('flex flex-1 items-center gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl', left === 0 ? 'border-accent bg-accent/20' : 'border-line bg-card2/95')}>
        <Timer size={22} className="text-accent" />
        <div className="flex-1">
          <p className="text-xs text-mute">{left === 0 ? 'Pause vorbei – nächster Satz!' : 'Satzpause'}</p>
          <p className="tabular text-2xl font-extrabold">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </p>
        </div>
        <Button size="sm" onClick={() => onAdd(30)}>
          +30 s
        </Button>
        <IconButton label="Pause beenden" onClick={onDone}>
          <X size={20} />
        </IconButton>
      </div>
    </div>
  );
}

function ExerciseBlock({ session, index, ex }: { session: WorkoutSession; index: number; ex: Exercise }) {
  const { state, update } = useStore();
  const log = session.exercises[index];
  const [open, setOpen] = useState(true);
  const [showInfo, setShowInfo] = useState(false);
  const suggestion = useMemo(() => suggestNext(state, ex), [state.workouts, ex]); // eslint-disable-line react-hooks/exhaustive-deps
  const prevBest = useMemo(() => bestBefore(state, ex.id, session.id), [state.workouts, ex.id, session.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const doneCount = log.sets.filter((s) => s.done).length;
  const unit = ex.bodyweight ? '+kg' : 'kg';

  const setField = (si: number, patch: Partial<(typeof log.sets)[number]>) =>
    update((d) => {
      const l = d.activeWorkout?.exercises[index];
      if (l) Object.assign(l.sets[si], patch);
    });

  if (ex.type === 'cardio') {
    const c = log.cardio ?? { minutes: ex.cardioMinutes ?? 45 };
    const setC = (patch: Partial<typeof c>) =>
      update((d) => {
        const l = d.activeWorkout?.exercises[index];
        if (l) l.cardio = { ...(l.cardio ?? { minutes: 0 }), ...patch };
      });
    return (
      <Card title={ex.name} icon={<HeartPulse size={18} />}>
        <p className="mb-3 text-sm text-mute">{ex.notes}</p>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-xs text-mute">
            Minuten
            <NumberInput value={c.minutes} onChange={(v) => setC({ minutes: v ?? 0 })} decimal={false} center />
          </label>
          <label className="text-xs text-mute">
            km
            <NumberInput value={c.distanceKm} onChange={(v) => setC({ distanceKm: v })} center />
          </label>
          <label className="text-xs text-mute">
            Ø Puls
            <NumberInput value={c.avgHr} onChange={(v) => setC({ avgHr: v })} decimal={false} center />
          </label>
        </div>
        <p className="mt-3 text-xs text-faint">Ziel: {ex.cardioMinutes ?? 45} Min. · RPE {ex.targetRpe} · Zone 2 ≈ 60–70 % deiner max. Herzfrequenz.</p>
      </Card>
    );
  }

  return (
    <Card padded={false}>
      <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold', doneCount >= log.sets.length && log.sets.length ? 'bg-accent text-black' : 'bg-card2 text-mute')}>
          {doneCount >= log.sets.length && log.sets.length ? <Check size={18} strokeWidth={3} /> : `${doneCount}/${log.sets.length}`}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{ex.name}</span>
          <span className="block text-xs text-mute">
            Ziel {ex.sets}×{ex.repMin}–{ex.repMax} @ RPE {String(ex.targetRpe).replace('.', ',')} · Pause {Math.round(ex.restSec / 60 * 10) / 10} Min.
          </span>
        </span>
        {open ? <ChevronUp size={20} className="text-faint" /> : <ChevronDown size={20} className="text-faint" />}
      </button>
      {open && (
        <div className="px-4 pb-4">
          <div className={cx('mb-3 rounded-xl px-3 py-2 text-xs', suggestion.kind === 'increase' ? 'bg-accent/10 text-accent' : suggestion.kind === 'deload' ? 'bg-warn/10 text-warn' : 'bg-card2 text-mute')}>
            <p className="font-semibold">{suggestion.kind === 'increase' ? '📈 Progressive Overload' : suggestion.kind === 'deload' ? '🔄 Deload' : suggestion.kind === 'start' ? '🎯 Startwert' : '🎯 Ziel heute'}</p>
            <p>{suggestion.message}</p>
            {suggestion.lastSummary && <p className="mt-0.5 text-faint">Letztes Mal: {suggestion.lastSummary}</p>}
          </div>
          <div className="mb-1.5 grid grid-cols-[2rem_1fr_1fr_4.2rem_3rem] items-center gap-2 px-0.5 text-[11px] font-semibold uppercase tracking-wide text-faint">
            <span>Satz</span>
            <span className="text-center">{unit}</span>
            <span className="text-center">Wdh.</span>
            <span className="text-center">RPE</span>
            <span />
          </div>
          <div className="space-y-2">
            {log.sets.map((s, si) => {
              const load = effectiveLoad(ex, s, session.bodyweight);
              const isPB = s.done && prevBest > 0 && e1rm(load, s.reps) > prevBest + 0.05;
              return (
                <div key={si} className={cx('grid grid-cols-[2rem_1fr_1fr_4.2rem_3rem] items-center gap-2 rounded-xl transition', s.done && 'bg-accent/5')}>
                  <span className={cx('text-center text-sm font-bold', isPB ? 'text-carbs' : 'text-mute')}>{isPB ? <Trophy size={16} className="mx-auto" /> : si + 1}</span>
                  <NumberInput ariaLabel={`Satz ${si + 1} Gewicht`} value={s.weight} onChange={(v) => setField(si, { weight: v ?? 0 })} center />
                  <NumberInput ariaLabel={`Satz ${si + 1} Wiederholungen`} value={s.reps} onChange={(v) => setField(si, { reps: Math.round(v ?? 0) })} decimal={false} center />
                  <select
                    aria-label={`Satz ${si + 1} RPE`}
                    value={s.rpe != null ? String(s.rpe) : ''}
                    onChange={(e) => setField(si, { rpe: e.target.value ? Number(e.target.value) : undefined })}
                    className="min-h-12 w-full rounded-xl border border-line bg-card2 text-center text-ink"
                  >
                    {RPE_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o ? o.replace('.', ',') : '–'}
                      </option>
                    ))}
                  </select>
                  <button
                    aria-label={s.done ? `Satz ${si + 1} rückgängig` : `Satz ${si + 1} abhaken`}
                    onClick={() => {
                      const willBeDone = !s.done;
                      setField(si, { done: willBeDone });
                      if (willBeDone) {
                        vibrate(25);
                        window.dispatchEvent(new CustomEvent('fitquest:set-done', { detail: { rest: ex.restSec } }));
                      }
                    }}
                    className={cx('flex h-12 w-12 items-center justify-center rounded-xl transition active:scale-90', s.done ? 'bg-accent text-black' : 'bg-card3 text-faint')}
                  >
                    <Check size={22} strokeWidth={3} />
                  </button>
                </div>
              );
            })}
          </div>
          {log.sets.some((s) => s.done && prevBest > 0 && e1rm(effectiveLoad(ex, s, session.bodyweight), s.reps) > prevBest + 0.05) && (
            <p className="mt-2 rounded-xl bg-carbs/10 px-3 py-2 text-xs font-semibold text-carbs">🏆 Neuer Personal Best! (geschätztes 1RM &gt; {fmtKg(Math.round(prevBest * 10) / 10)} kg) · +{XP.pb} XP</p>
          )}
          <div className="mt-3 flex items-center gap-2">
            <Button
              size="sm"
              icon={<Plus size={16} />}
              onClick={() =>
                update((d) => {
                  const l = d.activeWorkout?.exercises[index];
                  if (!l) return;
                  const last = l.sets[l.sets.length - 1];
                  l.sets.push({ weight: last?.weight ?? suggestion.weight, reps: last?.reps ?? suggestion.reps, done: false });
                })
              }
            >
              Satz
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<Minus size={16} />}
              disabled={log.sets.length <= 1}
              onClick={() =>
                update((d) => {
                  d.activeWorkout?.exercises[index].sets.pop();
                })
              }
            >
              Satz
            </Button>
            {ex.notes && (
              <IconButton label="Technik-Hinweis" className="ml-auto" onClick={() => setShowInfo(!showInfo)}>
                <Info size={18} />
              </IconButton>
            )}
          </div>
          {showInfo && ex.notes && <p className="mt-2 text-xs text-mute">{ex.notes}</p>}
        </div>
      )}
    </Card>
  );
}

export function ActiveWorkout() {
  const { state, update } = useStore();
  const toast = useToast();
  const session = state.activeWorkout!;
  const elapsed = useElapsed(session.startedAt);
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [summary, setSummary] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    const onSet = (e: Event) => {
      const rest = (e as CustomEvent<{ rest: number }>).detail.rest;
      if (state.settings.restTimer && rest > 0) setRestUntil(Date.now() + rest * 1000);
    };
    window.addEventListener('fitquest:set-done', onSet);
    return () => window.removeEventListener('fitquest:set-done', onSet);
  }, [state.settings.restTimer]);

  const volume = sessionVolume(session, state.exercises);
  const livePRs = session.exercises.filter((log) => {
    const ex = state.exercises.find((e) => e.id === log.exerciseId);
    if (!ex || ex.type !== 'kraft') return false;
    const prev = bestBefore(state, ex.id, session.id);
    return prev > 0 && log.sets.some((s) => s.done && e1rm(effectiveLoad(ex, s, session.bodyweight), s.reps) > prev + 0.05);
  });
  const setsDone = session.exercises.reduce((n, l) => n + l.sets.filter((s) => s.done).length, 0);

  const finish = () => {
    if (!isSessionComplete(session)) {
      toast('Noch kein Satz abgehakt', 'error', 'Hake mindestens einen Satz ab oder trage Cardio-Minuten ein.');
      return;
    }
    update((d) => {
      if (!d.activeWorkout) return;
      const w = { ...d.activeWorkout, finishedAt: new Date().toISOString() };
      // nicht abgehakte Sätze entfernen
      w.exercises = w.exercises.map((l) => ({ ...l, sets: l.sets.filter((s) => s.done) }));
      d.workouts.push(w);
      d.activeWorkout = null;
    });
    setSummary(false);
    toast('Workout gespeichert! 💪', 'success', livePRs.length ? `${livePRs.length} neue PBs` : undefined);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="space-y-3">
      <header className="pt-safe sticky top-0 z-20 -mx-4 mb-1 border-b border-line/60 bg-bg/90 px-4 pb-3 backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-accent">
              <span className="h-2 w-2 animate-pulse rounded-full bg-accent" /> Live-Workout
            </p>
            <h1 className="font-display text-2xl font-extrabold">{session.name}</h1>
          </div>
          <div className="text-right">
            <p className="tabular flex items-center justify-end gap-1 text-xl font-bold">
              <Clock size={18} className="text-mute" /> {elapsed}
            </p>
            <p className="tabular text-xs text-mute">
              {setsDone} Sätze · {fmt(volume)} kg Vol.
            </p>
          </div>
        </div>
      </header>

      {session.exercises.map((log, i) => {
        const ex = state.exercises.find((e) => e.id === log.exerciseId);
        if (!ex) return null;
        return <ExerciseBlock key={`${log.exerciseId}-${i}`} session={session} index={i} ex={ex} />;
      })}

      <div className="flex gap-2 pt-2">
        <Button variant="danger" onClick={() => setConfirmCancel(true)} icon={<X size={18} />}>
          Abbrechen
        </Button>
        <Button variant="primary" size="lg" className="flex-1" onClick={() => setSummary(true)} icon={<Flag size={20} />}>
          Workout beenden
        </Button>
      </div>

      {restUntil && <RestTimer until={restUntil} onDone={() => setRestUntil(null)} onAdd={(s) => setRestUntil((u) => (u ?? Date.now()) + s * 1000)} />}

      <Sheet
        open={summary}
        onClose={() => setSummary(false)}
        title="Workout abschließen"
        footer={
          <Button variant="primary" size="lg" className="w-full" onClick={finish}>
            Speichern · +{XP.workout + livePRs.length * XP.pb} XP
          </Button>
        }
      >
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-card2 p-3">
            <p className="tabular text-xl font-extrabold">{elapsed}</p>
            <p className="text-[11px] text-mute">Dauer</p>
          </div>
          <div className="rounded-2xl bg-card2 p-3">
            <p className="tabular text-xl font-extrabold">{setsDone}</p>
            <p className="text-[11px] text-mute">Sätze</p>
          </div>
          <div className="rounded-2xl bg-card2 p-3">
            <p className="tabular text-xl font-extrabold">{fmt(volume)}</p>
            <p className="text-[11px] text-mute">kg Volumen</p>
          </div>
        </div>
        {livePRs.length > 0 && (
          <div className="mt-4 rounded-2xl bg-carbs/10 p-4">
            <p className="mb-1 flex items-center gap-2 font-semibold text-carbs">
              <Trophy size={18} /> Neue Personal Bests
            </p>
            {livePRs.map((l) => (
              <p key={l.exerciseId} className="text-sm">
                {state.exercises.find((e) => e.id === l.exerciseId)?.name}
              </p>
            ))}
          </div>
        )}
        <p className="mt-4 text-sm text-mute">Nicht abgehakte Sätze werden nicht gespeichert. Die nächsten Zielgewichte berechnet die App automatisch (Progressive Overload).</p>
        <div className="mt-3">
          <Chip color="var(--color-accent)">+{XP.workout} XP Workout</Chip> {livePRs.length > 0 && <Chip color="var(--color-carbs)">+{livePRs.length * XP.pb} XP PBs</Chip>}
        </div>
      </Sheet>

      <Sheet
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Workout abbrechen?"
        footer={
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => setConfirmCancel(false)}>
              Weiter trainieren
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              onClick={() => {
                update((d) => {
                  d.activeWorkout = null;
                });
                setConfirmCancel(false);
                toast('Workout verworfen', 'info');
              }}
            >
              Verwerfen
            </Button>
          </div>
        }
      >
        <p className="text-sm text-mute">Alle Eingaben dieses Workouts gehen verloren.</p>
      </Sheet>
    </div>
  );
}
