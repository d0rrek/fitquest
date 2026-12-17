import { useEffect, useState } from 'react';
import { ClipboardPaste, Footprints, Moon, Scale } from 'lucide-react';
import type { DateKey } from '../types';
import { useStore } from '../lib/store';
import { useToast } from './Toast';
import { Button, Field, NumberInput, Sheet, inputClass } from './ui';
import { applyHealthRecords, describeRecords, parseHealthInput } from '../lib/health';
import { getDay } from '../lib/metrics';
import { formatDayLabel } from '../lib/date';

/** Liest Health-Daten aus der Zwischenablage (vom iOS-Kurzbefehl kopiert). */
export async function importFromClipboard(today: DateKey) {
  if (!navigator.clipboard?.readText) throw new Error('Zwischenablage wird von diesem Browser nicht unterstützt.');
  const text = await navigator.clipboard.readText();
  const records = parseHealthInput(text, today);
  if (!records.length) throw new Error('In der Zwischenablage wurden keine Health-Daten gefunden.');
  return records;
}

export function HealthSheet({ open, onClose, date }: { open: boolean; onClose: () => void; date: DateKey }) {
  const { state, update, today } = useStore();
  const toast = useToast();
  const day = getDay(state, date);
  const [steps, setSteps] = useState<number | undefined>(day.steps);
  const [sleep, setSleep] = useState<number | undefined>(day.sleepHours);
  const [weight, setWeight] = useState<number | undefined>(day.weight);
  const [paste, setPaste] = useState('');

  useEffect(() => {
    if (open) {
      setSteps(day.steps);
      setSleep(day.sleepHours);
      setWeight(day.weight);
      setPaste('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, date]);

  const save = () => {
    update((d) => {
      const dl = (d.days[date] ??= { date, supplements: {} });
      dl.steps = steps != null ? Math.round(steps) : undefined;
      dl.sleepHours = sleep;
      dl.weight = weight;
      dl.healthSource = 'manuell';
    });
    toast('Gespeichert');
    onClose();
  };

  const applyText = (text: string, source: 'json' | 'shortcut') => {
    const records = parseHealthInput(text, date);
    if (!records.length) {
      toast('Keine gültigen Daten erkannt', 'error', 'Format z. B. {"steps": 6500, "sleep": 7.5}');
      return;
    }
    update((d) => applyHealthRecords(d, records, source));
    toast('Health-Daten übernommen', 'success', describeRecords(records));
    onClose();
  };

  const fromClipboard = async () => {
    try {
      const records = await importFromClipboard(date);
      update((d) => applyHealthRecords(d, records, 'shortcut'));
      toast('Aus Zwischenablage importiert', 'success', describeRecords(records));
      onClose();
    } catch (err) {
      toast('Import fehlgeschlagen', 'error', (err as Error).message);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Health-Daten · ${formatDayLabel(date, today)}`}
      footer={
        <Button variant="primary" size="lg" className="w-full" onClick={save}>
          Speichern
        </Button>
      }
    >
      <div className="space-y-4">
        <Button variant="outline" className="w-full" icon={<ClipboardPaste size={18} />} onClick={fromClipboard}>
          Aus Zwischenablage einfügen (Kurzbefehl)
        </Button>
        <div className="grid grid-cols-1 gap-3">
          <Field label="Schritte">
            <div className="flex items-center gap-2">
              <Footprints size={20} className="shrink-0 text-steps" />
              <NumberInput value={steps} onChange={setSteps} decimal={false} placeholder="z. B. 6500" className="flex-1" ariaLabel="Schritte" />
            </div>
          </Field>
          <Field label="Schlaf" hint="Stunden, z. B. 7,5 (= 7 Std. 30 Min.)">
            <div className="flex items-center gap-2">
              <Moon size={20} className="shrink-0 text-sleep" />
              <NumberInput value={sleep} onChange={setSleep} unit="h" placeholder="7,5" className="flex-1" ariaLabel="Schlaf in Stunden" />
            </div>
          </Field>
          <Field label="Körpergewicht (optional)">
            <div className="flex items-center gap-2">
              <Scale size={20} className="shrink-0 text-accent" />
              <NumberInput value={weight} onChange={setWeight} unit="kg" placeholder="z. B. 82,4" className="flex-1" ariaLabel="Körpergewicht" />
            </div>
          </Field>
        </div>
        <details className="rounded-2xl bg-card2 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-mute">JSON / Kurzbefehl-Text einfügen</summary>
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={4}
            placeholder={'{"steps": 6500, "sleep": 7.5, "date": "2026-12-17"}\noder: steps=6500&sleep=7.5'}
            className={`${inputClass} mt-3 py-3 font-mono text-sm`}
          />
          <Button className="mt-2 w-full" onClick={() => applyText(paste, 'json')} disabled={!paste.trim()}>
            Übernehmen
          </Button>
        </details>
      </div>
    </Sheet>
  );
}
