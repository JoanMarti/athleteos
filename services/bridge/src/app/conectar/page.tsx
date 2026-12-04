import Link from "next/link";
import { Notice } from "@/components/Notice";
import { pickMessage } from "@/lib/messages";
import { currentUser } from "@/lib/user";
import { suuntoEnabled } from "@/env";

export const dynamic = "force-dynamic";

function Step({
  n,
  title,
  done,
  detail,
  children,
}: {
  n: number;
  title: string;
  done: boolean;
  detail: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="grid grid-cols-[3rem_1fr] gap-4 border-t border-line py-8">
      <span
        className={`display flex h-11 w-11 items-center justify-center rounded-full text-xl tabular ${done ? "bg-good text-white" : "bg-ink text-fog"}`}
        aria-hidden
      >
        {done ? "✓" : n}
      </span>
      <div>
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="mt-1 max-w-[56ch] text-muted">{detail}</p>
        {children && <div className="mt-5 flex flex-wrap items-center gap-4">{children}</div>}
      </div>
    </li>
  );
}

export default async function Conectar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await currentUser();
  const msg = pickMessage(await searchParams);
  const googleOk = !!user?.google;
  const suuntoOk = !!user?.suunto;
  const suuntoReady = suuntoEnabled();

  return (
    <main className="mx-auto max-w-3xl px-5 pt-8 sm:px-8">
      <h1 className="display text-5xl sm:text-6xl">Conecta tus cuentas</h1>
      <p className="mt-4 max-w-[56ch] text-lg text-muted">
        Necesitamos permiso en las dos plataformas para copiar tus entrenos. Puedes revocarlo cuando quieras.
      </p>
      <div className="mt-10">
        <Notice msg={msg} />
      </div>
      <ol>
        <Step
          n={1}
          title="Google (Fitbit, Pixel Watch)"
          done={googleOk}
          detail={
            googleOk
              ? `Conectada como ${user!.email}.`
              : "Entra con la cuenta de Google que usas en Fitbit. Pediremos leer actividad, sueño y métricas de salud, y escribir entrenos."
          }
        >
          {!googleOk && (
            <a href="/api/auth/google" className="rounded-full bg-ink px-6 py-3 font-bold text-fog hover:bg-night">
              Conectar Google
            </a>
          )}
        </Step>
        <Step
          n={2}
          title="Suunto"
          done={suuntoOk}
          detail={
            suuntoOk
              ? `Conectada como ${user!.suunto!.externalUserId}.`
              : "Inicia sesión en Suunto y autoriza a Unísono a leer tus entrenos y sueño y a subir entrenos nuevos."
          }
        >
          {!suuntoOk && !suuntoReady && (
            <span className="text-sm text-muted">Próximamente: estamos esperando el acceso a la API de Suunto.</span>
          )}
          {!suuntoOk && suuntoReady &&
            (googleOk ? (
              <a href="/api/auth/suunto" className="rounded-full bg-effort px-6 py-3 font-bold text-ink hover:bg-[#f5b65f]">
                Conectar Suunto
              </a>
            ) : (
              <span className="text-sm text-muted">Disponible cuando conectes Google.</span>
            ))}
        </Step>
      </ol>
      {googleOk && suuntoOk && (
        <div className="border-t border-line pt-8">
          <Link href="/panel" className="inline-block rounded-full bg-ink px-6 py-3 font-bold text-fog hover:bg-night">
            Ir a mi panel
          </Link>
        </div>
      )}
    </main>
  );
}
