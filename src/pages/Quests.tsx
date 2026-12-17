import { useMemo, useState } from 'react';
import { BookOpen, Check, ChevronDown, Dumbbell, Footprints, Lock, Sparkles, UtensilsCrossed } from 'lucide-react';
import { useGame, useStore } from '../lib/store';
import { questsForLevel, questStatus, type QuestArea, type QuestStatus } from '../lib/questbook';
import { titleForLevel } from '../lib/gamification';
import { cx, fmt, vibrate } from '../lib/util';
import { formatDate } from '../lib/date';
import { Button, Chip, PageHeader, ProgressBar } from '../components/ui';

const AREA: Record<QuestArea, { icon: typeof Dumbbell; label: string; color: string }> = {
  ernaehrung: { icon: UtensilsCrossed, label: 'Ernährung', color: 'var(--color-protein)' },
  training: { icon: Dumbbell, label: 'Training', color: 'var(--color-accent)' },
  alltag: { icon: Footprints, label: 'Alltag', color: 'var(--color-steps)' },
};

function QuestCard({ s, locked, onClaim }: { s: QuestStatus; locked?: boolean; onClaim?: () => void }) {
  const a = AREA[s.quest.area];
  const Icon = a.icon;
  const claimable = s.done && !s.claimed && !locked;
  return (
    <li className={cx('rounded-2xl border p-3.5', claimable ? 'border-accent/60 bg-accent/10' : 'border-line/70 bg-card2', (locked || s.claimed) && 'opacity-60')}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-card3" style={{ color: a.color }} aria-label={a.label}>
          {locked ? <Lock size={16} className="text-faint" /> : s.claimed ? <Check size={18} className="text-good" /> : <Icon size={17} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className={cx('font-semibold', s.claimed && 'line-through decoration-1')}>{s.quest.title}</p>
            <Chip color="var(--color-accent)">+{fmt(s.quest.xp)} XP</Chip>
          </div>
          <p className="mt-0.5 text-sm text-mute">{s.quest.description}</p>
          {!locked && !s.claimed && (
            <div className="mt-2.5">
              <ProgressBar value={Math.min(s.value, s.quest.target)} max={s.quest.target} height={7} />
              <p className="tabular mt-1 text-xs text-faint">
                {fmt(Math.min(s.value, s.quest.target))} / {fmt(s.quest.target)} {s.quest.unit}
              </p>
            </div>
          )}
          {claimable && (
            <Button variant="primary" className="mt-3 w-full" onClick={onClaim} icon={<Sparkles size={18} />}>
              Belohnung abholen
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

export default function QuestbookPage() {
  const { state, update, today } = useStore();
  const game = useGame();
  const level = game.level.level;
  const [showDone, setShowDone] = useState(false);

  const chapters = useMemo(() => {
    const list = [];
    for (let l = level; l >= 1; l--) {
      const statuses = questsForLevel(l).map((qq) => questStatus(state, qq, today));
      list.push({ level: l, statuses, complete: statuses.every((x) => x.claimed) });
    }
    return list;
  }, [state, today, level]);

  const next = questsForLevel(level + 1).map((qq) => ({ quest: qq, value: 0, pct: 0, done: false, claimed: false }) as QuestStatus);
  const all = chapters.flatMap((c) => c.statuses);
  const claimedCount = all.filter((x) => x.claimed).length;
  const claimable = all.filter((x) => x.done && !x.claimed);
  const openChapters = chapters.filter((c) => !c.complete);
  const doneChapters = chapters.filter((c) => c.complete);

  const claim = (s: QuestStatus) => {
    vibrate([20, 40, 20]);
    update((d) => {
      d.questbook.claimed[s.quest.id] = { date: today, xp: s.quest.xp };
    });
  };

  const chapterHeader = (l: number, extra?: string) => (
    <div className="mb-2 flex items-baseline justify-between gap-2">
      <h3 className="font-bold">
        Kapitel {l} <span className="font-normal text-mute">· {titleForLevel(l)}</span>
      </h3>
      {extra && <span className="text-xs text-faint">{extra}</span>}
    </div>
  );

  return (
    <div className="space-y-6 pb-4">
      <PageHeader
        title="Questbuch"
        subtitle={`Kapitel ${level} · ${titleForLevel(level)}`}
        right={
          <span className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-card2 text-accent">
            <BookOpen size={24} />
          </span>
        }
      />
        <div className="rounded-2xl bg-card2 p-4">
          <div className="flex items-baseline justify-between">
            <p className="font-semibold">Level {level}</p>
            <p className="tabular text-sm text-mute">
              {claimedCount} / {all.length} Quests erledigt
            </p>
          </div>
          <ProgressBar value={claimedCount} max={Math.max(1, all.length)} height={8} className="mt-2" />
          <p className="mt-2 text-xs text-faint">
            Optionale Quests für extra XP. Jedes Level schaltet ein neues Kapitel frei. Gezählt wird ab dem Tag, an dem das Kapitel freigeschaltet wurde.
          </p>
        </div>

        {claimable.length > 0 && (
          <p className="rounded-2xl bg-accent/10 px-4 py-3 text-sm font-semibold text-accent">
            ✨ {claimable.length} {claimable.length === 1 ? 'Belohnung wartet' : 'Belohnungen warten'} auf dich!
          </p>
        )}

        {openChapters.map((c) => (
          <section key={c.level}>
            {chapterHeader(c.level, state.questbook.started[String(c.level)] ? `seit ${formatDate(state.questbook.started[String(c.level)], { day: 'numeric', month: 'short' })}` : undefined)}
            <ul className="space-y-2.5">
              {[...c.statuses]
                .sort((a, b) => Number(a.claimed) - Number(b.claimed) || Number(b.done) - Number(a.done))
                .map((s) => (
                  <QuestCard key={s.quest.id} s={s} onClaim={() => claim(s)} />
                ))}
            </ul>
          </section>
        ))}

        <section>
          {chapterHeader(level + 1, `ab Level ${level + 1}`)}
          <ul className="space-y-2.5">
            {next.map((s) => (
              <QuestCard key={s.quest.id} s={s} locked />
            ))}
          </ul>
          <p className="mt-2 text-xs text-faint">Noch gesperrt: Sammle {fmt(game.level.needed - game.level.current)} XP bis Level {level + 1}.</p>
        </section>

        {doneChapters.length > 0 && (
          <section>
            <button type="button" onClick={() => setShowDone((v) => !v)} className="flex min-h-11 w-full items-center justify-between rounded-2xl bg-card2 px-4 text-sm font-semibold">
              Abgeschlossene Kapitel ({doneChapters.length})
              <ChevronDown size={18} className={cx('transition', showDone && 'rotate-180')} />
            </button>
            {showDone && (
              <div className="mt-3 space-y-5">
                {doneChapters.map((c) => (
                  <div key={c.level}>
                    {chapterHeader(c.level, '✓ komplett')}
                    <ul className="space-y-2.5">
                      {c.statuses.map((s) => (
                        <QuestCard key={s.quest.id} s={s} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
    </div>
  );
}
