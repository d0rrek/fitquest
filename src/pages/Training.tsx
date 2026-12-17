import { useEffect, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, CalendarDays, ChevronLeft, ChevronRight, Dumbbell, History, Library, ListChecks, Moon, Pencil, Play, Plus, Trash2, Trophy, X } from 'lucide-react';
import type { DateKey, Exercise, Shift } from '../types';
import { useStore } from '../lib/store';
import { useNav } from '../App';
import { useToast } from '../components/Toast';
import { Button, Card, Chip, EmptyState, IconButton, PageHeader, Sheet, inputClass } from '../components/ui';
import { ActiveWorkout } from '../components/training/ActiveWorkout';
import { ExerciseEditor, KIND_LABEL, blankExercise } from '../components/training/ExerciseEditor';
import { ExerciseLibrary } from '../components/training/ExerciseLibrary';
import { WorkoutBuilder } from '../components/training/WorkoutBuilder';
import { EXERCISE_LIBRARY } from '../data/exerciseLibrary';
import { addDays, formatDate, isoWeekKey, weekDays, weekdayShort, WEEKDAY_LONG, formatDayLabel } from '../lib/date';
import { createSession, computePRs, exerciseHistory, fmtKg, sessionVolume, suggestNext, templateForDate, cardioMinutes } from '../lib/training';
import { shiftFor, SHIFT_LABEL, workoutsOn } from '../lib/metrics';
import { cx, fmt } from '../lib/util';

const SHIFT_COLOR: Record<Shift, string> = { frueh: 'var(--color-carbs)', spaet: 'var(--color-kcal)', nacht: 'var(--color-sleep)', frei: 'var(--color-accent)' };

export default function Training() {
  const { state, update, today } = useStore();
  const { intent, consumeIntent } = useNav();
  const toast = useToast();
  const [weekRef, setWeekRef] = useState<DateKey>(today);
  const [pickOpen, setPickOpen] = useState(false);
  const [editEx, setEditEx] = useState<{ ex: Exercise; templateId?: string } | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [openTpl, setOpenTpl] = useState<string | null>(null);
  const [historyDetail, setHistoryDetail] = useState<string | null>(null);
  const [builder, setBuilder] = useState<{ id: string | null } | null>(null);
  const [libFor, setLibFor] = useState<string | null>(null);

  const startWorkout = (templateId: string, date: DateKey = today) => {
    const t = state.templates.find((x) => x.id === templateId);
    if (!t) return;
    const session = createSession(state, t, date);
    update((d) => {
      d.activeWorkout = session;
    });
    setPickOpen(false);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (intent === 'start-workout') {
      consumeIntent();
      if (!state.activeWorkout) {
        const t = templateForDate(state, today);
        if (t) startWorkout(t.id);
        else setPickOpen(true);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intent]);

  if (state.activeWorkout) return <ActiveWorkout />;

  const days = weekDays(weekRef);
  const planned = templateForDate(state, today);
  const doneToday = workoutsOn(state, today);
  const prs = computePRs(state);
  const history = state.workouts.filter((w) => w.finishedAt).slice().sort((a, b) => (b.date + b.startedAt).localeCompare(a.date + a.startedAt));

  const setPlanFor = (date: DateKey, templateId: string | null) =>
    update((d) => {
      d.planOverrides[date] = templateId;
    });
  const setShiftFor = (date: DateKey, s: Shift) =>
    update((d) => {
      d.shifts[date] = s;
    });

  /** Workout auf den nächsten passenden Tag schieben (kein Training, keine Nachtschicht). */
  const moveWorkout = (date: DateKey) => {
    const t = templateForDate(state, date);
    if (!t) return;
    for (let i = 1; i <= 6; i++) {
      const cand = addDays(date, i);
      if (!templateForDate(state, cand) && shiftFor(state, cand) !== 'nacht') {
        update((d) => {
          d.planOverrides[date] = null;
          d.planOverrides[cand] = t.id;
        });
        toast(`${t.name} verschoben`, 'info', `→ ${formatDayLabel(cand, today)}`);
        return;
      }
    }
    toast('Kein freier Tag in den nächsten 6 Tagen gefunden', 'error');
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Training" subtitle={`${history.length} Workouts · ${prs.length} PBs`} />

      {/* Heute */}
      <Card title="Heute" icon={<Dumbbell size={18} />}>
        {doneToday.length > 0 && <p className="mb-3 rounded-xl bg-accent/10 px-3 py-2 text-sm text-accent">✓ {doneToday.map((w) => w.name).join(' + ')} erledigt – stark!</p>}
        {planned && !doneToday.length ? (
          <>
            <p className="text-2xl font-extrabold">{planned.name}</p>
            <ul className="mt-2 space-y-1">
              {planned.exerciseIds.map((id) => {
                const ex = state.exercises.find((e) => e.id === id);
                if (!ex) return null;
                const s = suggestNext(state, ex);
                return (
                  <li key={id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-mute">{ex.name}</span>
                    <span className="tabular shrink-0 text-xs text-ink">{ex.type === 'cardio' ? `${ex.cardioMinutes} Min.` : `${s.sets}×${s.reps} @ ${fmtKg(s.weight)}${ex.bodyweight ? ' +kg' : ' kg'}`}</span>
                  </li>
                );
              })}
            </ul>
            <Button variant="primary" size="lg" className="mt-4 w-full" icon={<Play size={20} />} onClick={() => startWorkout(planned.id)}>
              {planned.name} starten
            </Button>
          </>
        ) : (
          !doneToday.length && <p className="text-sm text-mute">Heute ist laut Plan Ruhetag.</p>
        )}
        <Button variant="outline" className="mt-2 w-full" onClick={() => setPickOpen(true)}>
          Anderes Training starten
        </Button>
      </Card>

      {/* Wochenplan mit Schichten */}
      <Card
        title="Wochenplan & Schichten"
        icon={<CalendarDays size={18} />}
        action={
          <div className="flex items-center">
            <IconButton label="Vorherige Woche" className="h-8 w-8" onClick={() => setWeekRef(addDays(weekRef, -7))}>
              <ChevronLeft size={18} />
            </IconButton>
            <span className="text-xs text-mute">KW {Number(isoWeekKey(days[0]).split('-W')[1])}</span>
            <IconButton label="Nächste Woche" className="h-8 w-8" onClick={() => setWeekRef(addDays(weekRef, 7))}>
              <ChevronRight size={18} />
            </IconButton>
          </div>
        }
      >
        <div className="space-y-2">
          {days.map((d) => {
            const t = templateForDate(state, d);
            const shift = shiftFor(state, d);
            const done = workoutsOn(state, d);
            const conflict = t && shift === 'nacht' && !done.length && d >= today;
            return (
              <div key={d} className={cx('rounded-2xl border p-2.5', d === today ? 'border-accent/50 bg-accent/5' : 'border-line/70 bg-card2/50')}>
                <div className="flex items-center gap-2">
                  <div className="w-11 shrink-0 text-center">
                    <p className={cx('text-sm font-bold', d === today && 'text-accent')}>{weekdayShort(d)}</p>
                    <p className="text-[11px] text-faint">{formatDate(d)}</p>
                  </div>
                  <select
                    aria-label={`Schicht ${formatDate(d)}`}
                    value={shift}
                    onChange={(e) => setShiftFor(d, e.target.value as Shift)}
                    className="min-h-11 w-[5.5rem] shrink-0 rounded-xl border border-line bg-card2 px-2 text-sm font-semibold"
                    style={{ color: SHIFT_COLOR[shift] }}
                  >
                    {(['frueh', 'spaet', 'nacht', 'frei'] as Shift[]).map((s) => (
                      <option key={s} value={s}>
                        {SHIFT_LABEL[s]}
                      </option>
                    ))}
                  </select>
                  {done.length ? (
                    <span className="flex min-h-11 flex-1 items-center gap-1.5 rounded-xl bg-accent/10 px-3 text-sm font-semibold text-accent">✓ {done.map((w) => w.name).join(' + ')}</span>
                  ) : (
                    <select
                      aria-label={`Training ${formatDate(d)}`}
                      value={t?.id ?? ''}
                      onChange={(e) => setPlanFor(d, e.target.value || null)}
                      className={cx('min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-card2 px-2 text-sm', t ? 'font-semibold text-ink' : 'text-faint')}
                    >
                      <option value="">Ruhetag</option>
                      {state.templates.map((tp) => (
                        <option key={tp.id} value={tp.id}>
                          {tp.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {conflict && (
                  <button onClick={() => moveWorkout(d)} className="mt-2 flex w-full items-center gap-2 rounded-xl bg-sleep/10 px-3 py-2 text-left text-xs text-sleep">
                    <Moon size={14} /> Nachtschicht + {t!.name}: auf nächsten freien Tag verschieben <ArrowRight size={14} className="ml-auto" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setPlanOpen(true)}>
          Standard-Wochenplan bearbeiten
        </Button>
      </Card>

      {/* Vorlagen & Übungen */}
      <Card title="Workouts & Übungen" icon={<ListChecks size={18} />}>
        <button
          onClick={() => setBuilder({ id: null })}
          className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 p-3 text-left active:scale-[0.99]"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-black">
            <Plus size={20} />
          </span>
          <span>
            <span className="block font-semibold text-accent">Eigenes Workout erstellen</span>
            <span className="block text-xs text-mute">Aus {EXERCISE_LIBRARY.length} Übungen der Bibliothek zusammenstellen</span>
          </span>
        </button>
        <div className="space-y-2">
          {state.templates.map((tpl) => {
            const isOpen = openTpl === tpl.id;
            return (
              <div key={tpl.id} className="rounded-2xl border border-line/70 bg-card2/50">
                <button className="flex w-full items-center justify-between gap-2 p-3 text-left" onClick={() => setOpenTpl(isOpen ? null : tpl.id)} aria-expanded={isOpen}>
                  <span>
                    <span className="block font-semibold">
                      {tpl.name}
                      {tpl.custom && <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 align-middle text-[10px] font-bold text-accent">EIGENES</span>}
                    </span>
                    <span className="block text-xs text-mute">
                      {KIND_LABEL[tpl.kind]} · {tpl.exerciseIds.length} Übungen · ~{tpl.durationMin} Min.
                    </span>
                  </span>
                  <ChevronRight size={18} className={cx('text-faint transition', isOpen && 'rotate-90')} />
                </button>
                {isOpen && (
                  <div className="space-y-1.5 px-3 pb-3">
                    {tpl.exerciseIds.map((id, idx) => {
                      const ex = state.exercises.find((e) => e.id === id);
                      if (!ex) return null;
                      const hist = exerciseHistory(state, id);
                      const best = Math.max(0, ...hist.map((h) => h.e1rm));
                      return (
                        <div key={id} className="flex items-center gap-1 rounded-xl bg-card p-2 pl-3">
                          <button className="min-w-0 flex-1 text-left" onClick={() => setEditEx({ ex })}>
                            <span className="block truncate text-sm font-semibold">{ex.name}</span>
                            <span className="block text-[11px] text-mute">
                              {ex.type === 'cardio' ? `${ex.cardioMinutes} Min. · RPE ${ex.targetRpe}` : `${ex.sets}×${ex.repMin}–${ex.repMax} @ RPE ${String(ex.targetRpe).replace('.', ',')} · +${fmtKg(ex.increment)} kg`}
                              {best > 0 && ` · e1RM ${fmtKg(Math.round(best))} kg`}
                            </span>
                          </button>
                          <IconButton
                            label="Nach oben"
                            className="h-8 w-8"
                            disabled={idx === 0}
                            onClick={() =>
                              update((d) => {
                                const ids = d.templates.find((t) => t.id === tpl.id)!.exerciseIds;
                                [ids[idx - 1], ids[idx]] = [ids[idx], ids[idx - 1]];
                              })
                            }
                          >
                            <ArrowUp size={16} />
                          </IconButton>
                          <IconButton
                            label="Nach unten"
                            className="h-8 w-8"
                            disabled={idx === tpl.exerciseIds.length - 1}
                            onClick={() =>
                              update((d) => {
                                const ids = d.templates.find((t) => t.id === tpl.id)!.exerciseIds;
                                [ids[idx + 1], ids[idx]] = [ids[idx], ids[idx + 1]];
                              })
                            }
                          >
                            <ArrowDown size={16} />
                          </IconButton>
                          <IconButton
                            label="Aus Workout entfernen"
                            className="h-8 w-8"
                            onClick={() =>
                              update((d) => {
                                const t = d.templates.find((x) => x.id === tpl.id)!;
                                t.exerciseIds.splice(idx, 1);
                              })
                            }
                          >
                            <X size={16} />
                          </IconButton>
                        </div>
                      );
                    })}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <Button size="sm" variant="outline" onClick={() => setLibFor(tpl.id)} icon={<Library size={16} />}>
                        Bibliothek
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setEditEx({ ex: blankExercise(tpl.kind === 'ganzkoerper' ? 'push' : tpl.kind), templateId: tpl.id })} icon={<Plus size={16} />}>
                        Eigene
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setBuilder({ id: tpl.id })} icon={<Pencil size={16} />}>
                        Bearbeiten
                      </Button>
                    </div>
                    <Button size="sm" variant="secondary" className="w-full" onClick={() => startWorkout(tpl.id)} icon={<Play size={16} />}>
                      Jetzt starten
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Hall of Fame */}
      {prs.length > 0 && (
        <Card title="Personal Bests" icon={<Trophy size={18} />}>
          <ul className="space-y-1.5">
            {Object.values(
              prs.reduce<Record<string, (typeof prs)[number]>>((acc, p) => {
                if (!acc[p.exerciseId] || acc[p.exerciseId].e1rm < p.e1rm) acc[p.exerciseId] = p;
                return acc;
              }, {}),
            ).map((p) => {
              const ex = state.exercises.find((e) => e.id === p.exerciseId);
              return (
                <li key={p.exerciseId} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">{ex?.name ?? 'Übung'}</span>
                  <span className="tabular shrink-0 text-xs text-mute">
                    <b className="text-carbs">{fmtKg(Math.round(p.e1rm * 10) / 10)} kg</b> e1RM · {fmtKg(p.weight)}
                    {ex?.bodyweight ? ' +kg' : ' kg'} × {p.reps} · {formatDate(p.date)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* Verlauf */}
      <Card title="Verlauf" icon={<History size={18} />}>
        {history.length === 0 ? (
          <EmptyState icon={<Dumbbell size={22} />} title="Noch keine Workouts" text="Starte dein erstes Training – die App merkt sich alles und schlägt dir beim nächsten Mal Steigerungen vor." />
        ) : (
          <ul className="divide-y divide-line/60">
            {history.slice(0, 20).map((w) => {
              const wPrs = prs.filter((p) => p.sessionId === w.id).length;
              const mins = w.finishedAt ? Math.round((new Date(w.finishedAt).getTime() - new Date(w.startedAt).getTime()) / 60000) : 0;
              return (
                <li key={w.id}>
                  <button className="flex w-full items-center justify-between gap-2 py-2.5 text-left" onClick={() => setHistoryDetail(w.id)}>
                    <span>
                      <span className="block font-semibold">{w.name}</span>
                      <span className="tabular block text-xs text-mute">
                        {formatDayLabel(w.date, today)} · {mins > 0 && mins < 600 ? `${mins} Min. · ` : ''}
                        {w.kind === 'cardio' ? `${cardioMinutes(w)} Min. Cardio` : `${fmt(sessionVolume(w, state.exercises))} kg Volumen`}
                      </span>
                    </span>
                    {wPrs > 0 && (
                      <Chip color="var(--color-carbs)">
                        <Trophy size={11} /> {wPrs}
                      </Chip>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {/* Sheets */}
      <Sheet open={pickOpen} onClose={() => setPickOpen(false)} title="Training wählen">
        <div className="space-y-2">
          {state.templates.map((t) => (
            <button key={t.id} onClick={() => startWorkout(t.id)} className="flex w-full items-center justify-between rounded-2xl bg-card2 p-4 text-left active:scale-[0.99]">
              <span>
                <span className="block font-semibold">{t.name}</span>
                <span className="block text-xs text-mute">
                  {t.exerciseIds.length} Übungen · ~{t.durationMin} Min.
                </span>
              </span>
              <Play size={20} className="text-accent" />
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={planOpen} onClose={() => setPlanOpen(false)} title="Standard-Wochenplan">
        <p className="mb-3 text-sm text-mute">Gilt für jede Woche. Einzelne Tage kannst du im Wochenplan oben überschreiben oder verschieben.</p>
        <div className="space-y-2">
          {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
            <label key={wd} className="flex items-center gap-3">
              <span className="w-24 text-sm font-semibold">{WEEKDAY_LONG[wd]}</span>
              <select
                className={cx(inputClass, 'flex-1')}
                value={state.weekPlan[wd] ?? ''}
                onChange={(e) =>
                  update((d) => {
                    d.weekPlan[wd] = e.target.value || null;
                  })
                }
              >
                <option value="">Ruhetag</option>
                {state.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p className="mt-4 text-xs text-faint">Empfehlung bei Schichtdienst: 2–3 feste Einheiten (Push, Pull, Cardio) – bei Nachtschicht einfach verschieben statt ausfallen lassen.</p>
      </Sheet>

      <ExerciseEditor open={editEx !== null} exercise={editEx?.ex ?? null} addToTemplateId={editEx?.templateId} onClose={() => setEditEx(null)} />

      <HistorySheet id={historyDetail} onClose={() => setHistoryDetail(null)} />

      <WorkoutBuilder open={builder !== null} templateId={builder?.id ?? null} onClose={() => setBuilder(null)} onSaved={(id) => setOpenTpl(id)} />
      <ExerciseLibrary
        open={libFor !== null}
        onClose={() => setLibFor(null)}
        exclude={state.templates.find((t) => t.id === libFor)?.exerciseIds ?? []}
        onPick={(ids) => {
          const tid = libFor;
          update((d) => {
            const t = d.templates.find((x) => x.id === tid);
            if (t) for (const id of ids) if (!t.exerciseIds.includes(id)) t.exerciseIds.push(id);
          });
          toast(`${ids.length} ${ids.length === 1 ? 'Übung' : 'Übungen'} hinzugefügt`);
        }}
      />
    </div>
  );
}

function HistorySheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { state, update, today } = useStore();
  const toast = useToast();
  const w = state.workouts.find((x) => x.id === id);
  const prs = computePRs(state).filter((p) => p.sessionId === id);
  return (
    <Sheet
      open={!!w}
      onClose={onClose}
      title={w ? `${w.name} · ${formatDayLabel(w.date, today)}` : ''}
      footer={
        <Button
          variant="danger"
          className="w-full"
          icon={<Trash2 size={18} />}
          onClick={() => {
            update((d) => {
              d.workouts = d.workouts.filter((x) => x.id !== id);
            });
            toast('Workout gelöscht', 'info');
            onClose();
          }}
        >
          Workout löschen
        </Button>
      }
    >
      {w && (
        <div className="space-y-3">
          {w.exercises.map((l, i) => {
            const ex = state.exercises.find((e) => e.id === l.exerciseId);
            const isPr = prs.some((p) => p.exerciseId === l.exerciseId);
            return (
              <div key={i} className="rounded-2xl bg-card2 p-3">
                <p className="flex items-center gap-2 font-semibold">
                  {ex?.name ?? 'Gelöschte Übung'} {isPr && <Trophy size={14} className="text-carbs" />}
                </p>
                {l.cardio ? (
                  <p className="text-sm text-mute">
                    {l.cardio.minutes} Min.{l.cardio.distanceKm ? ` · ${fmtKg(l.cardio.distanceKm)} km` : ''}
                    {l.cardio.avgHr ? ` · Ø ${l.cardio.avgHr} bpm` : ''}
                  </p>
                ) : (
                  <p className="tabular text-sm text-mute">
                    {l.sets.map((s) => `${fmtKg(s.weight)}${ex?.bodyweight ? '+' : ''}×${s.reps}${s.rpe ? ` @${String(s.rpe).replace('.', ',')}` : ''}`).join('  ·  ') || '–'}
                  </p>
                )}
              </div>
            );
          })}
          <p className="text-xs text-faint">Körpergewicht zum Zeitpunkt: {fmtKg(w.bodyweight)} kg</p>
        </div>
      )}
    </Sheet>
  );
}
