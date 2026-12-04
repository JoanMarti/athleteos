import Link from "next/link";
import { NightToDay } from "@/components/NightToDay";

const FLOWS = [
  {
    what: "Entrenos que grabas con Fitbit o Pixel Watch",
    where: "Aparecen en tu app Suunto",
    how: "Con pulso y recorrido GPS cuando el entreno los tiene.",
  },
  {
    what: "Entrenos que grabas con tu Suunto",
    where: "Aparecen en Google Health",
    how: "Con duración, distancia, calorías y pulso medio.",
  },
  {
    what: "Sueño, HRV, pulso en reposo y peso",
    where: "Se ven juntos en tu panel de Unísono",
    how: "Suunto no permite importar estos datos, así que los unimos aquí.",
  },
];

const FAQ = [
  {
    q: "¿Tengo que exportar archivos de Google o de Suunto?",
    a: "No. Conectas las dos cuentas una vez y Unísono recibe los datos nuevos en cuanto llegan a cada plataforma.",
  },
  {
    q: "¿Y si llevo los dos relojes en el mismo entreno?",
    a: "Si dos entrenos coinciden en más de la mitad de su duración, Unísono copia solo uno y marca el otro como duplicado.",
  },
  {
    q: "¿Por qué mi sueño de Fitbit no aparece dentro de la app Suunto?",
    a: "La API de Suunto solo acepta entrenos. El sueño, la HRV y el pulso en reposo se pueden ver juntos en tu panel de Unísono.",
  },
  {
    q: "¿Cómo se calcula la preparación de hoy?",
    a: "Compara tu HRV y tu pulso en reposo con tu propia media, suma cuánto dormiste y resta la fatiga de tus últimos entrenos. Es orientativa y no sirve para diagnosticar nada.",
  },
  {
    q: "¿Puedo borrarlo todo?",
    a: "Sí. Desde tu panel puedes desconectar Suunto o borrar la cuenta: revocamos los permisos en Google y Suunto y eliminamos tus datos.",
  },
];

export default function Home() {
  return (
    <main>
      <section className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 sm:pt-16">
        <h1 className="display max-w-[14ch] text-[clamp(2.75rem,8vw,6.5rem)]">Tu Fitbit y tu Suunto, por fin en el mismo sitio.</h1>
        <div className="mt-8 flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
          <p className="max-w-[52ch] text-lg leading-relaxed text-muted">
            Duermes con una pulsera y entrenas con un reloj. Unísono pasa tus entrenos de una plataforma a otra y junta tu
            recuperación con tu carga de entreno, sin descargar ni subir archivos.
          </p>
          <Link
            href="/conectar"
            className="shrink-0 rounded-full bg-effort px-7 py-4 text-lg font-bold text-ink shadow-[0_2px_0_var(--color-effort-deep)] hover:bg-[#f5b65f]"
          >
            Conectar mis cuentas
          </Link>
        </div>
        <div className="mt-16 sm:mt-20 sm:pl-20">
          <NightToDay />
        </div>
      </section>

      <section id="como-funciona" className="mx-auto mt-28 max-w-6xl px-5 sm:px-8">
        <h2 className="display text-4xl sm:text-5xl">Qué pasa con tus datos</h2>
        <div className="mt-10 divide-y divide-line border-y border-line">
          {FLOWS.map((f) => (
            <div key={f.what} className="grid gap-2 py-6 sm:grid-cols-[1fr_1fr_1.1fr] sm:gap-8">
              <p className="text-lg font-semibold">{f.what}</p>
              <p className="wide text-lg font-semibold text-night">{f.where}</p>
              <p className="text-muted">{f.how}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-28 grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_1.3fr]">
        <h2 className="display text-4xl sm:text-5xl">Empezar lleva dos minutos</h2>
        <ol className="space-y-8">
          {[
            ["Entra con tu cuenta de Google", "Es la misma que usas en la app de Fitbit o Google Health. Acepta los permisos de actividad, sueño y métricas de salud."],
            ["Conecta tu cuenta Suunto", "Inicia sesión en Suunto y autoriza a Unísono. Traemos tus últimos 14 días para empezar."],
            ["Entrena y duerme como siempre", "Cada entreno nuevo se copia solo. Tu panel se actualiza cada mañana con la preparación del día."],
          ].map(([t, d], i) => (
            <li key={t} className="grid grid-cols-[3rem_1fr] gap-4">
              <span className="display text-4xl text-night tabular">{i + 1}</span>
              <div>
                <p className="text-xl font-semibold">{t}</p>
                <p className="mt-1 max-w-[56ch] text-muted">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto mt-28 max-w-6xl px-5 sm:px-8">
        <div className="rounded-[28px] bg-night px-6 py-12 text-fog sm:px-12">
          <h2 className="display max-w-[18ch] text-4xl sm:text-5xl">Tus datos de salud siguen siendo tuyos</h2>
          <ul className="mt-8 grid gap-6 sm:grid-cols-3">
            <li>
              <p className="font-semibold">Solo lo necesario</p>
              <p className="mt-1 text-night-soft">Pedimos permisos de actividad, sueño y métricas de salud. Nada de contactos, correo ni ubicación fuera de tus entrenos.</p>
            </li>
            <li>
              <p className="font-semibold">Cifrado y en Europa</p>
              <p className="mt-1 text-night-soft">Las credenciales se guardan cifradas. Los datos se alojan en la Unión Europea.</p>
            </li>
            <li>
              <p className="font-semibold">Nunca para publicidad</p>
              <p className="mt-1 text-night-soft">No vendemos ni compartimos tus datos, y puedes borrarlos todos con un clic.</p>
            </li>
          </ul>
        </div>
      </section>

      <section className="mx-auto mt-28 max-w-3xl px-5 sm:px-8">
        <h2 className="display text-4xl sm:text-5xl">Preguntas</h2>
        <div className="mt-8 divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold">
                {f.q}
                <span aria-hidden className="text-2xl text-night transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 max-w-[62ch] text-muted">{f.a}</p>
            </details>
          ))}
        </div>
        <div className="mt-12">
          <Link href="/conectar" className="inline-block rounded-full bg-ink px-7 py-4 text-lg font-bold text-fog hover:bg-night">
            Conectar mis cuentas
          </Link>
        </div>
      </section>
    </main>
  );
}
