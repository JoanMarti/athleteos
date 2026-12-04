import Link from "next/link";
import { redirect } from "next/navigation";
import { SleepBars, TrendLine } from "@/components/Charts";
import { Notice } from "@/components/Notice";
import { pickMessage } from "@/lib/messages";
import { panelData } from "@/lib/panel-data";
import { SPORT_LABEL_ES, type Sport } from "@/lib/sports";
import { currentUser } from "@/lib/user";
import { suuntoEnabled } from "@/env";

export const dynamic = "force-dynamic";

const SOURCE = { google: "Fitbit", suunto: "Suunto" } as const;
const OTHER = { google: "Suunto", suunto: "Google Health" } as const;

function copyStatus(source: "google" | "suunto", status: string | undefined, hasTarget: boolean) {
  if (!hasTarget) return { text: `Conecta ${OTHER[source]} para copiarlo`, cls: "text-muted" };
  switch (status) {
    case "done":
      return { text: `Copiado a ${OTHER[source]}`, cls: "text-good" };
    case "uploading":
      return { text: `Subiendo a ${OTHER[source]}`, cls: "text-night" };
    case "skipped_duplicate":
      return { text: `Ya estaba en ${OTHER[source]}`, cls: "text-muted" };
    case "error":
      return { text: "No se pudo copiar: lo reintentamos mañana o al pulsar Sincronizar ahora", cls: "text-bad" };
    default:
      return { text: "Pendiente", cls: "text-muted" };
  }
}

const fmtDur = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};

const dateFmt = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

export default async function Panel({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await currentUser();
  if (!user) redirect("/conectar");
  const msg = pickMessage(await searchParams);
  const { days, readiness, recent } = await panelData(user.id);
  const hrv = days.map((d) => ({ day: d.day, value: d.values.hrv_ms?.value }));
  const rhr = days.map((d) => ({ day: d.day, value: d.values.resting_hr?.value }));
  const nights = days.slice(-14).map((d) => ({
    day: d.day,
    deep: d.values.deep_sleep_min?.value,
    rem: d.values.rem_sleep_min?.value,
    light: d.values.light_sleep_min?.value,
    total: d.values.sleep_min?.value,
  }));
  const lastSync = [user.google?.lastSyncAt, user.suunto?.lastSyncAt].filter(Boolean).sort().at(-1) as Date | undefined;

  return (
    <main className="mx-auto max-w-6xl px-5 pt-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="display text-5xl sm:text-6xl">Hola{user.name ? `, ${user.name.split(" ")[0]}` : ""}</h1>
          <p className="mt-3 text-muted">
            {lastSync ? `Última sincronización: ${dateFmt.format(lastSync)}` : "Todavía no hemos sincronizado nada."}
          </p>
        </div>
        <form action="/api/sync" method="post">
          <button className="rounded-full bg-ink px-6 py-3 font-bold text-fog hover:bg-night">Sincronizar ahora</button>
        </form>
      </div>

      <div className="mt-8">
        <Notice msg={msg} />
        {!user.suunto && (
          <Notice
            msg={{
              tone: "info",
              text: suuntoEnabled()
                ? "Falta conectar Suunto: hasta entonces solo vemos tus datos de Fitbit."
                : "La conexión con Suunto llegará cuando tengamos acceso a su API. Mientras tanto ves aquí tus datos de Fitbit.",
            }}
          />
        )}
      </div>

      <section className="mt-4 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="rounded-[28px] bg-ink p-8 text-fog">
          <h2 className="text-lg font-semibold">Preparación de hoy</h2>
          {readiness ? (
            <>
              <p className="mt-4 flex items-baseline gap-4">
                <span className="display text-[7rem] leading-none tabular">{readiness.score}</span>
                <span className="text-2xl font-semibold text-effort">{readiness.label}</span>
              </p>
              <dl className="mt-8 space-y-4">
                {readiness.components.map((c) => (
                  <div key={c.name}>
                    <div className="flex justify-between gap-4 text-sm">
                      <dt className="font-semibold">{c.name}</dt>
                      <dd className="text-right text-night-soft">{c.detail}</dd>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-white/15" aria-hidden>
                      {c.score !== null && <div className="h-full rounded-full bg-effort" style={{ width: `${c.score}%` }} />}
                    </div>
                  </div>
                ))}
              </dl>
              <p className="mt-8 text-sm text-night-soft">Orientativa: compara tus datos con tu propia media. No es un consejo médico.</p>
            </>
          ) : (
            <p className="mt-4 max-w-[36ch] text-night-soft">
              Necesitamos al menos una noche de datos. Vuelve mañana o pulsa Sincronizar ahora.
            </p>
          )}
        </div>

        <div className="grid gap-10">
          <div>
            <h2 className="text-lg font-semibold">HRV de los últimos 30 días</h2>
            <TrendLine points={hrv} unit="ms" label="HRV" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Pulso en reposo</h2>
            <TrendLine points={rhr} unit="ppm" label="Pulso en reposo" color="var(--color-effort-deep)" />
          </div>
        </div>
      </section>

      <section className="mt-16">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="display text-3xl">Sueño, últimas 14 noches</h2>
          <p className="flex gap-5 text-sm text-muted">
            <span><span className="mr-1.5 inline-block h-3 w-3 rounded-sm bg-night align-middle" />Profundo</span>
            <span><span className="mr-1.5 inline-block h-3 w-3 rounded-sm bg-[#7d89c4] align-middle" />REM</span>
            <span><span className="mr-1.5 inline-block h-3 w-3 rounded-sm bg-night-soft align-middle" />Ligero</span>
          </p>
        </div>
        <div className="mt-4 max-w-3xl">
          <SleepBars nights={nights} />
        </div>
      </section>

      <section className="mt-16">
        <h2 className="display text-3xl">Entrenos recientes</h2>
        {recent.length ? (
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {recent.map((w) => {
              const st = copyStatus(w.source, w.link?.status, w.source === "google" ? !!user.suunto : !!user.google);
              return (
                <li key={w.id} className="grid gap-1 py-4 sm:grid-cols-[1.3fr_1fr_1fr_1.4fr] sm:items-center sm:gap-6">
                  <p className="font-semibold">
                    {SPORT_LABEL_ES[w.sport as Sport] ?? w.sport}
                    <span className="ml-2 text-sm font-normal text-muted">{dateFmt.format(w.startTime)}</span>
                  </p>
                  <p className="text-muted tabular">
                    {fmtDur(w.durationS)}
                    {w.distanceM ? `, ${(w.distanceM / 1000).toFixed(1)} km` : ""}
                    {w.avgHr ? `, ${w.avgHr} ppm` : ""}
                  </p>
                  <p className={w.source === "google" ? "text-night" : "text-effort-deep"}>Grabado con {SOURCE[w.source]}</p>
                  <p className={`text-sm font-medium ${st.cls}`}>{st.text}</p>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-6 max-w-[56ch] text-muted">
            Aún no hay entrenos. Cuando grabes uno con Fitbit o con Suunto aparecerá aquí y se copiará a la otra plataforma.
          </p>
        )}
      </section>

      <section className="mt-20 grid gap-8 border-t border-line pt-10 sm:grid-cols-3">
        <div>
          <h2 className="font-semibold">Cuentas</h2>
          <p className="mt-1 text-sm text-muted">
            Google: {user.google ? user.email : "sin conectar"}
            <br />
            Suunto: {user.suunto ? user.suunto.externalUserId : "sin conectar"}
          </p>
          {!user.suunto && suuntoEnabled() && (
            <Link href="/conectar" className="mt-3 inline-block text-sm font-semibold underline">
              Conectar Suunto
            </Link>
          )}
        </div>
        <div className="flex flex-col items-start gap-3">
          {user.suunto && (
            <form action="/api/account/disconnect" method="post">
              <button className="text-sm font-semibold underline">Desconectar Suunto</button>
            </form>
          )}
          <form action="/api/auth/logout" method="post">
            <button className="text-sm font-semibold underline">Cerrar sesión</button>
          </form>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-bad">Borrar mi cuenta</summary>
          <p className="mt-2 text-muted">
            Revocaremos los permisos en Google y Suunto y eliminaremos todos tus datos de Unísono. Los entrenos ya copiados se
            quedan en cada plataforma.
          </p>
          <form action="/api/account/delete" method="post" className="mt-3">
            <button className="rounded-full border-2 border-bad px-4 py-2 font-bold text-bad hover:bg-bad hover:text-white">
              Borrar cuenta y datos
            </button>
          </form>
        </details>
      </section>
    </main>
  );
}
