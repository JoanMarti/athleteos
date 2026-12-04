export const metadata = { title: "Privacidad en Unísono" };

/**
 * Borrador de política de privacidad. Antes de publicar, revísalo con un asesor legal
 * y completa los datos del responsable del tratamiento.
 */
export default function Privacidad() {
  return (
    <main className="mx-auto max-w-3xl px-5 pt-8 sm:px-8">
      <h1 className="display text-5xl sm:text-6xl">Privacidad y datos</h1>
      <p className="mt-4 text-sm text-muted">Versión del 4 de diciembre de 2026.</p>

      <div className="mt-10 space-y-10 text-lg leading-relaxed [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-bold [&_p]:max-w-[64ch] [&_li]:max-w-[60ch]">
        <section>
          <h2>Quién trata tus datos</h2>
          <p>
            El responsable es [nombre o empresa], con domicilio en [dirección] y contacto en [email]. Unísono no está
            afiliado a Google ni a Suunto.
          </p>
        </section>
        <section>
          <h2>Qué datos usamos y para qué</h2>
          <ul className="list-disc space-y-2 pl-6">
            <li>Tu email y nombre de Google, para identificar tu cuenta.</li>
            <li>Entrenos de Google Health y de Suunto (hora, deporte, duración, distancia, pulso y GPS), para copiarlos de una plataforma a otra.</li>
            <li>Sueño, HRV, pulso en reposo y peso, para mostrarlos juntos y calcular tu preparación diaria.</li>
          </ul>
          <p className="mt-3">
            Son datos de salud. Los tratamos solo con tu consentimiento explícito, que das al conectar cada cuenta y puedes
            retirar en cualquier momento.
          </p>
        </section>
        <section>
          <h2>Qué no hacemos</h2>
          <p>
            No vendemos tus datos, no los usamos para publicidad y no los compartimos con nadie salvo los proveedores que
            alojan el servicio. Cumplimos la política de datos de usuario de las API de Google, incluidos sus requisitos de uso
            limitado.
          </p>
        </section>
        <section>
          <h2>Dónde y cuánto tiempo</h2>
          <p>
            Los datos se alojan en la Unión Europea. Las credenciales de acceso se guardan cifradas. Conservamos tus datos
            mientras tengas la cuenta; al borrarla los eliminamos y revocamos los permisos en Google y Suunto.
          </p>
        </section>
        <section>
          <h2>Tus derechos</h2>
          <p>
            Puedes acceder, rectificar, exportar o borrar tus datos, y oponerte a su tratamiento, escribiendo a [email] o
            desde tu panel. También puedes reclamar ante la autoridad de protección de datos de tu país.
          </p>
        </section>
      </div>
    </main>
  );
}
