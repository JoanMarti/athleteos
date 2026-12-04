/**
 * Ilustración del hero: una noche de sueño (hipnograma de Fitbit) que desemboca en
 * la puntuación de la mañana y en un entreno (pulso de Suunto). Datos de ejemplo fijos.
 */
const STAGES: Array<[number, "awake" | "rem" | "light" | "deep"]> = [
  [18, "awake"], [35, "light"], [55, "deep"], [30, "light"], [22, "rem"], [40, "light"], [45, "deep"],
  [25, "light"], [8, "awake"], [30, "rem"], [50, "light"], [20, "deep"], [35, "light"], [38, "rem"],
  [15, "light"], [6, "awake"], [28, "rem"], [20, "light"],
];
const LEVEL = { awake: 46, rem: 88, light: 130, deep: 172 } as const;

const NIGHT_W = 500;
const totalMin = STAGES.reduce((a, [m]) => a + m, 0);

function hypnogram() {
  let x = 0;
  let d = "";
  for (const [min, stage] of STAGES) {
    const w = (min / totalMin) * NIGHT_W;
    const y = LEVEL[stage];
    d += d ? ` V${y} H${(x + w).toFixed(1)}` : `M0 ${y} H${w.toFixed(1)}`;
    x += w;
  }
  return d;
}

function heartRate() {
  const x0 = 640;
  const x1 = 1100;
  const pts: string[] = [];
  for (let i = 0; i <= 140; i++) {
    const t = i / 140;
    const warm = Math.min(1, t / 0.18);
    const interval = t > 0.3 && t < 0.82 ? (Math.sin((t - 0.3) * Math.PI * 10) > 0 ? 1 : 0.55) : 0.5;
    const cool = t > 0.88 ? (1 - t) / 0.12 : 1;
    const jitter = Math.sin(i * 2.3) * 2.2 + Math.sin(i * 0.7) * 1.4;
    const hr = 96 + warm * cool * (48 + interval * 32) + jitter;
    const y = 190 - ((hr - 90) / 95) * 150;
    pts.push(`${i ? "L" : "M"}${(x0 + t * (x1 - x0)).toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

const SLEEP = hypnogram();
const HR = heartRate();

export function NightToDay({ score = 78 }: { score?: number }) {
  return (
    <figure className="w-full">
      <svg
        viewBox="0 0 1100 250"
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Una noche de sueño medida por Fitbit y un entreno medido por Suunto se combinan en una puntuación de preparación de 78 sobre 100"
      >
        {/* rejilla de fases del sueño */}
        {Object.entries(LEVEL).map(([k, y]) => (
          <line key={k} x1="0" x2={NIGHT_W} y1={y} y2={y} stroke="var(--color-line)" strokeDasharray="2 6" />
        ))}
        <text x="-8" y={LEVEL.awake + 4} textAnchor="end" className="fill-muted text-[13px] max-sm:hidden">Despierto</text>
        <text x="-8" y={LEVEL.rem + 4} textAnchor="end" className="fill-muted text-[13px] max-sm:hidden">REM</text>
        <text x="-8" y={LEVEL.light + 4} textAnchor="end" className="fill-muted text-[13px] max-sm:hidden">Ligero</text>
        <text x="-8" y={LEVEL.deep + 4} textAnchor="end" className="fill-muted text-[13px] max-sm:hidden">Profundo</text>

        <path d={SLEEP} pathLength={1} fill="none" stroke="var(--color-night)" strokeWidth="5" strokeLinejoin="round" className="trace-draw" />
        <path d={HR} pathLength={1} fill="none" stroke="var(--color-effort)" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" className="trace-draw-late" />

        {/* la mañana: donde se juntan las dos señales */}
        <line x1="570" x2="570" y1="10" y2="214" stroke="var(--color-ink)" strokeWidth="1.5" />
        <g className="fade-late">
          <circle cx="570" cy="112" r="44" fill="var(--color-ink)" />
          <text x="570" y="126" textAnchor="middle" className="fill-fog text-[40px] font-extrabold tabular">
            {score}
          </text>
        </g>

        <text x="0" y="238" className="fill-muted text-[13px] tabular max-sm:hidden">23:00</text>
        <text x={NIGHT_W} y="238" textAnchor="end" className="fill-muted text-[13px] tabular max-sm:hidden">07:00</text>
        <text x="570" y="238" textAnchor="middle" className="fill-ink text-[13px] font-semibold max-sm:hidden">Hoy</text>
        <text x="640" y="238" className="fill-muted text-[13px] tabular max-sm:hidden">08:15</text>
        <text x="1100" y="238" textAnchor="end" className="fill-muted text-[13px] tabular max-sm:hidden">09:20</text>
      </svg>
      <figcaption className="mt-4 grid gap-2 text-sm text-muted sm:grid-cols-3">
        <span>
          <span className="mr-2 inline-block h-1.5 w-6 rounded-full bg-night align-middle" />
          Tu noche, desde Fitbit
        </span>
        <span className="sm:text-center">
          <span className="mr-2 inline-block h-3 w-3 rounded-full bg-ink align-middle" />
          Tu preparación de hoy
        </span>
        <span className="sm:text-right">
          <span className="mr-2 inline-block h-1.5 w-6 rounded-full bg-effort align-middle" />
          Tu entreno, desde Suunto
        </span>
      </figcaption>
    </figure>
  );
}
