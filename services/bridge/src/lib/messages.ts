/** Mensajes que mostramos tras una redirección (?error= / ?ok= / ?aviso=). */
export const MESSAGES: Record<string, { tone: "ok" | "error" | "info"; text: string }> = {
  google: { tone: "ok", text: "Cuenta de Google conectada. Ahora conecta Suunto." },
  google_solo: { tone: "ok", text: "Cuenta de Google conectada. Estamos trayendo tus últimos 14 días de Fitbit; recarga en un minuto." },
  suunto: { tone: "ok", text: "Suunto conectado. Estamos trayendo tus últimos 14 días." },
  sync: { tone: "ok", text: "Sincronización completada." },
  suunto_desconectado: { tone: "ok", text: "Suunto desconectado. Ya no copiamos entrenos en ninguna dirección." },
  cuenta_borrada: { tone: "ok", text: "Cuenta borrada. Hemos revocado los permisos y eliminado tus datos." },
  espera: { tone: "info", text: "Acabas de sincronizar. Puedes volver a hacerlo dentro de 5 minutos." },
  parcial: { tone: "info", text: "Una de las cuentas no respondió. Lo volveremos a intentar en la próxima sincronización." },
  google_cancelado: { tone: "error", text: "No se conectó Google porque cancelaste el permiso. Vuelve a intentarlo cuando quieras." },
  google_permisos: { tone: "error", text: "Faltan permisos de Google Health. Vuelve a conectar y deja marcadas todas las casillas." },
  google_estado: { tone: "error", text: "La sesión de conexión caducó. Vuelve a pulsar Conectar Google." },
  google_fallo: { tone: "error", text: "Google no completó la conexión. Vuelve a intentarlo en unos minutos." },
  no_configurado: {
    tone: "error",
    text: "El servicio todavía no está configurado: faltan las claves de Google en el servidor (Vercel). Inténtalo más tarde.",
  },
  primero_google: { tone: "error", text: "Conecta primero tu cuenta de Google." },
  suunto_cancelado: { tone: "error", text: "No se conectó Suunto porque cancelaste el permiso." },
  suunto_estado: { tone: "error", text: "La sesión de conexión caducó. Vuelve a pulsar Conectar Suunto." },
  suunto_fallo: { tone: "error", text: "Suunto no completó la conexión. Vuelve a intentarlo en unos minutos." },
};

export function pickMessage(sp: Record<string, string | string[] | undefined>) {
  for (const k of ["error", "aviso", "ok"]) {
    const v = sp[k];
    if (typeof v === "string" && MESSAGES[v]) return MESSAGES[v];
  }
  return null;
}
