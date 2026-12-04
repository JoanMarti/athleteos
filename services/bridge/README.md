# Unísono: conector Fitbit (Google Health) ↔ Suunto

Servicio independiente que une los datos de un Fitbit o Pixel Watch con los de un reloj Suunto, sin exportar archivos.

| Dato | Origen | Destino | Cómo |
| --- | --- | --- | --- |
| Entrenos de Fitbit / Pixel Watch | Google Health API (`exercise` + TCX) | App Suunto | Conversión a FIT con el FIT SDK oficial de Garmin y Suunto Workout Upload API |
| Entrenos de Suunto | Webhook `WORKOUT_CREATED` | Google Health | `dataPoints.create` en `exercise` |
| Sueño, HRV, FC en reposo, peso | Ambas plataformas | Panel de Unísono | La API de Suunto no admite escribir estos datos |
| Preparación diaria (0-100) | Cálculo propio | Panel | HRV y FC en reposo frente a tu media, sueño y carga TRIMP (ATL/CTL/TSB) |

Reglas de seguridad de datos:

- **Anti-bucle:** cada copia queda en `sync_links`. Los entrenos que escribimos en Google llevan `[suunto:<workoutKey>]` en las notas, y los que subimos a Suunto se emparejan por hora de inicio. Ninguno vuelve a su origen.
- **Duplicados:** si un entreno se solapa más del 50 % con otro de la otra plataforma (llevabas los dos relojes), no se copia.
- **Webhooks rápidos:** se validan (HMAC de Suunto, secreto `Authorization` de Google), se guardan en `webhook_events` y se procesan después de responder. Suunto exige responder en menos de 2 s.
- **Red de seguridad:** un cron diario (05:17 UTC; el plan Hobby de Vercel solo permite uno al día) reintenta la cola y repasa los últimos 2 días de cada usuario. El botón "Sincronizar ahora" del panel hace lo mismo para un usuario.

## Stack

Next.js 15 (App Router) + TypeScript, PostgreSQL con Drizzle ORM, Tailwind CSS 4, `@garmin/fitsdk`. Es un proyecto aparte del monorepo de AthleteOS: tiene su propio `package-lock.json` y se despliega por separado.

```
src/
  app/                 Web pública (/, /conectar, /panel, /privacidad) y rutas /api
  lib/google/          OAuth y cliente de Google Health API v4
  lib/suunto/          OAuth y cliente de Suunto Cloud API
  lib/fit/             TCX -> modelo intermedio -> FIT
  lib/sync/            Lógica de sincronización, cola y métricas
  lib/readiness.ts     Puntuación de preparación
  db/schema.ts         Esquema (migraciones en drizzle/)
```

## Puesta en marcha local

```bash
cd services/bridge
npm install
cp .env.example .env.local        # rellena los valores (ver abajo)
docker compose -f ../../infra/docker-compose.yml up -d postgres   # o cualquier PostgreSQL
DATABASE_URL=... npm run db:migrate   # en Vercel se aplica solo en cada build
npm run dev                       # http://localhost:3100
```

Los OAuth funcionan en local con `http://localhost:3100`. Los webhooks necesitan una URL pública: usa un túnel (`cloudflared`, `ngrok`) o prueba directamente en el despliegue.

## Configuración en Google Cloud

1. En tu proyecto, activa **Google Health API**.
2. **Pantalla de consentimiento OAuth:** añade los scopes de `src/lib/google/oauth.ts`. Mientras la app esté en modo prueba, añade tu cuenta como usuario de prueba.
3. **Credenciales > ID de cliente OAuth (aplicación web)**, con este URI de redirección: `https://TU_DOMINIO/api/auth/google/callback`.
4. **Webhooks:** con el servicio ya desplegado, crea el subscriber (Google comprueba en ese momento que tu endpoint responde 201 con el secreto y 401 sin él):

```bash
curl -X POST "https://health.googleapis.com/v4/projects/PROJECT_NUMBER/subscribers?subscriberId=unisono" \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "Content-Type: application/json" \
  -d '{
    "endpointUri": "https://TU_DOMINIO/api/webhooks/google",
    "subscriberConfigs": [{
      "dataTypes": ["exercise", "sleep", "daily-heart-rate-variability", "daily-resting-heart-rate", "weight"],
      "subscriptionCreatePolicy": "AUTOMATIC"
    }],
    "endpointAuthorization": { "secret": "Bearer EL_MISMO_VALOR_QUE_GOOGLE_WEBHOOK_SECRET" }
  }'
```

5. Antes de abrir el servicio a otros usuarios, todos los scopes de Google Health son **Restricted** y requieren la verificación de la app y la evaluación de seguridad de Google.

## Configuración en Suunto API Zone

1. En tu aplicación de API Zone, registra el redirect URI `https://TU_DOMINIO/api/auth/suunto/callback`.
2. Copia el client id, el client secret y la clave de suscripción (`Ocp-Apim-Subscription-Key`).
3. En **Notifications**, pon `https://TU_DOMINIO/api/webhooks/suunto`, activa `WORKOUT_CREATED` y `SUUNTO_247_SLEEP_CREATED` y copia el notification secret.
4. Límite en desarrollo: 10 llamadas/min y 200/semana. Pide los límites de producción antes de la beta.

## Despliegue (Vercel)

- Crea un proyecto nuevo con **Root Directory = `services/bridge`**. El `vercel.json` de esta carpeta fija la región `fra1` (UE) y el cron diario `/api/cron/sync`.
- Añade todas las variables de `.env.example`. Vercel envía `Authorization: Bearer CRON_SECRET` al cron.
- Base de datos en la UE (Neon, Supabase o similar) y `npm run db:migrate` contra ella.

## Pruebas

```bash
npm test                                   # unitarias (FIT, firmas, cifrado, sueño, preparación...)
TEST_DATABASE_URL=postgres://... npm test  # + integración de punta a punta con PostgreSQL real
npm run type-check && npm run build
```

La prueba de integración simula las dos APIs y comprueba: Suunto→Google, Google→Suunto, que una copia no rebota, que un duplicado se omite, la cola idempotente y el seguimiento de subidas.

## Pendiente de confirmar con las cuentas reales

Las rutas y los campos vienen de la documentación pública de Google Health API y de Suunto API Zone, pero algunos detalles no están publicados con todo detalle. Revísalos con tus credenciales:

- **Suunto:** el formato exacto de `/v3/workouts` (si viene envuelto en `payload`), la ruta y las unidades de `/247samples/sleep` (se asumen segundos) y si `Authorization` en la subida necesita el prefijo `Bearer`.
- **Google:** si `dataPoints.create` devuelve el id del entreno en `response.name` (si no, la marca `[suunto:...]` de las notas evita el bucle igualmente) y el filtro del peso.
- **Tabla `activityId` de Suunto** en `src/lib/sports.ts`: incluye los deportes habituales. Amplíala con la tabla de API Zone.
- **Política de privacidad** (`/privacidad`): es un borrador. Complétala con los datos del responsable y revísala con un asesor legal antes de publicar.
