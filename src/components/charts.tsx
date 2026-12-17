import { useState, type ReactNode } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { Card, IconButton } from './ui';

// Diagramm-Farben: auf der dunklen Kartenfläche (#15171b) validierte Stufen (Helligkeit, CVD-Abstand, Kontrast ≥ 3:1)
export const CHART = {
  kcal: '#e76624',
  protein: '#338ced',
  steps: '#00a888',
  sleep: '#9887ef',
  strength: '#338ced',
  volume: '#00a888',
  weightAvg: '#338ced',
  weightRaw: '#7d8594',
  grid: '#262a31',
  axis: '#6b7280',
  goal: '#9aa1ad',
};

export const axisProps = {
  stroke: CHART.axis,
  tick: { fill: CHART.axis, fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

/** Karte mit Umschalter Diagramm ↔ Tabelle (Barrierefreiheit: Werte auch ohne Farbe lesbar). */
export function ChartCard({ title, icon, right, children, table, footer }: { title: string; icon: ReactNode; right?: ReactNode; children: ReactNode; table: { head: string[]; rows: (string | number)[][] }; footer?: ReactNode }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card
      title={title}
      icon={icon}
      action={
        <div className="flex items-center gap-1">
          {right}
          <IconButton label={asTable ? 'Als Diagramm anzeigen' : 'Als Tabelle anzeigen'} className="h-8 w-8" onClick={() => setAsTable(!asTable)}>
            {asTable ? <BarChart3 size={16} /> : <Table2 size={16} />}
          </IconButton>
        </div>
      }
    >
      {asTable ? (
        <div className="max-h-72 overflow-auto rounded-xl border border-line/60">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card2 text-left text-xs text-mute">
              <tr>
                {table.head.map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular">
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t border-line/40">
                  {r.map((c, j) => (
                    <td key={j} className="px-3 py-1.5">
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
              {table.rows.length === 0 && (
                <tr>
                  <td className="px-3 py-3 text-mute" colSpan={table.head.length}>
                    Keine Daten
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
      {footer}
    </Card>
  );
}

interface TipPayload {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

/** Dunkler Tooltip, Werte in Textfarbe, Farbpunkt nur als Identität. */
export function ChartTooltip({ active, payload, label, unit, labelFormatter }: { active?: boolean; payload?: TipPayload[]; label?: string | number; unit?: Record<string, string>; labelFormatter?: (l: string) => string }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => p.value != null && p.value !== '');
  if (!rows.length) return null;
  return (
    <div className="rounded-xl border border-line bg-card2/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <p className="mb-1 font-semibold text-ink">{labelFormatter ? labelFormatter(String(label)) : label}</p>
      {rows.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 text-mute">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name}: <span className="tabular font-semibold text-ink">{typeof p.value === 'number' ? p.value.toLocaleString('de-DE', { maximumFractionDigits: 1 }) : p.value}</span>
          {unit?.[String(p.dataKey)] ?? ''}
        </p>
      ))}
    </div>
  );
}

export function LegendDots({ items }: { items: { label: string; color: string; shape?: 'dot' | 'line' | 'dash' }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          {i.shape === 'line' ? (
            <span className="h-0.5 w-4 rounded" style={{ background: i.color }} />
          ) : i.shape === 'dash' ? (
            <span className="w-4 border-t-2 border-dashed" style={{ borderColor: i.color }} />
          ) : (
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  );
}

export function StatTile({ label, value, sub, color }: { label: string; value: ReactNode; sub?: ReactNode; color?: string }) {
  return (
    <div className="rounded-2xl bg-card2 p-3">
      <p className="text-[11px] text-mute">{label}</p>
      <p className="tabular text-xl font-extrabold" style={color ? { color } : undefined}>
        {value}
      </p>
      {sub && <p className="text-[11px] text-faint">{sub}</p>}
    </div>
  );
}
