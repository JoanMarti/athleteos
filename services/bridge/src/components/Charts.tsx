/** Gráficos SVG sencillos, sin librerías: tendencia de HRV y noches de sueño. */

const fmtDay = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;

export function TrendLine({
  points,
  unit,
  color = "var(--color-night)",
  label,
}: {
  points: { day: string; value: number | undefined }[];
  unit: string;
  color?: string;
  label: string;
}) {
  const W = 560;
  const H = 160;
  const pad = { l: 36, r: 12, t: 12, b: 24 };
  const vals = points.map((p) => p.value).filter((v): v is number => v !== undefined);
  if (vals.length < 2) return <EmptyChart text={`Aún no hay suficientes días de ${label.toLowerCase()}.`} />;
  const lo = Math.floor(Math.min(...vals) * 0.95);
  const hi = Math.ceil(Math.max(...vals) * 1.05);
  const x = (i: number) => pad.l + (i / (points.length - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - pad.t - pad.b);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;

  let d = "";
  points.forEach((p, i) => {
    if (p.value === undefined) return;
    d += `${d && points[i - 1]?.value !== undefined ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)} `;
  });
  const last = [...points].reverse().find((p) => p.value !== undefined)!;
  const lastI = points.lastIndexOf(last);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`${label}: último valor ${Math.round(last.value!)} ${unit}, media ${Math.round(avg)} ${unit}`}>
      <line x1={pad.l} x2={W - pad.r} y1={y(avg)} y2={y(avg)} stroke="var(--color-line)" strokeDasharray="4 4" />
      <text x={pad.l + 4} y={y(avg) + 14} className="fill-muted text-[11px]">
        media {Math.round(avg)} {unit}
      </text>
      <text x={pad.l - 6} y={y(hi) + 4} textAnchor="end" className="fill-muted text-[11px] tabular">{hi}</text>
      <text x={pad.l - 6} y={y(lo) + 4} textAnchor="end" className="fill-muted text-[11px] tabular">{lo}</text>
      <path d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(lastI)} cy={y(last.value!)} r="4.5" fill={color} />
      <text x={pad.l} y={H - 6} className="fill-muted text-[11px] tabular">{fmtDay(points[0].day)}</text>
      <text x={W - pad.r} y={H - 6} textAnchor="end" className="fill-muted text-[11px] tabular">{fmtDay(points.at(-1)!.day)}</text>
    </svg>
  );
}

export function SleepBars({ nights }: { nights: { day: string; deep?: number; rem?: number; light?: number; total?: number }[] }) {
  const W = 560;
  const H = 170;
  const pad = { l: 36, r: 12, t: 12, b: 24 };
  if (!nights.some((n) => n.total)) return <EmptyChart text="Aún no hay noches registradas." />;
  const maxMin = 600;
  const slot = (W - pad.l - pad.r) / nights.length;
  const bw = Math.max(6, slot * 0.62);
  const y = (min: number) => pad.t + (1 - min / maxMin) * (H - pad.t - pad.b);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Horas de sueño de las últimas 14 noches por fases">
      {[6, 8].map((h) => (
        <g key={h}>
          <line x1={pad.l} x2={W - pad.r} y1={y(h * 60)} y2={y(h * 60)} stroke="var(--color-line)" strokeDasharray="2 5" />
          <text x={pad.l - 6} y={y(h * 60) + 4} textAnchor="end" className="fill-muted text-[11px] tabular">{h} h</text>
        </g>
      ))}
      {nights.map((n, i) => {
        const cx = pad.l + slot * i + (slot - bw) / 2;
        const deep = n.deep ?? 0;
        const rem = n.rem ?? 0;
        const light = n.light ?? Math.max(0, (n.total ?? 0) - deep - rem);
        let top = y(0);
        const segs: [number, string][] = [
          [deep, "var(--color-night)"],
          [rem, "#7d89c4"],
          [light, "var(--color-night-soft)"],
        ];
        return (
          <g key={n.day}>
            {segs.map(([m, c], j) => {
              if (!m) return null;
              const h = y(0) - y(m);
              top -= h;
              return <rect key={j} x={cx} y={top} width={bw} height={h} fill={c} rx={j === 2 ? 2 : 0} />;
            })}
            {(i === 0 || i === nights.length - 1) && (
              <text x={cx + bw / 2} y={H - 6} textAnchor="middle" className="fill-muted text-[11px] tabular">{fmtDay(n.day)}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function EmptyChart({ text }: { text: string }) {
  return <p className="flex h-40 items-center rounded-2xl border border-dashed border-line px-5 text-muted">{text}</p>;
}
