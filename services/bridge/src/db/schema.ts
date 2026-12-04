import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  doublePrecision,
  date,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastManualSyncAt: timestamp("last_manual_sync_at", { withTimezone: true }),
});

/** Una fila por usuario y proveedor. Los tokens se guardan cifrados (AES-256-GCM). */
export const connections = pgTable(
  "connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: ["google", "suunto"] }).notNull(),
    /** Google: healthUserId. Suunto: username (claim `user` del JWT). */
    externalUserId: text("external_user_id").notNull(),
    accessTokenEnc: text("access_token_enc").notNull(),
    refreshTokenEnc: text("refresh_token_enc"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    scopes: text("scopes"),
    status: text("status", { enum: ["active", "revoked", "error"] }).notNull().default("active"),
    lastError: text("last_error"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("connections_user_provider").on(t.userId, t.provider),
    uniqueIndex("connections_provider_external").on(t.provider, t.externalUserId),
  ],
);

/** Entrenamientos normalizados de ambas fuentes (para panel, carga y deduplicado). */
export const workouts = pgTable(
  "workouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["google", "suunto"] }).notNull(),
    sourceId: text("source_id").notNull(),
    sport: text("sport").notNull(),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
    durationS: integer("duration_s").notNull(),
    distanceM: doublePrecision("distance_m"),
    avgHr: integer("avg_hr"),
    maxHr: integer("max_hr"),
    caloriesKcal: doublePrecision("calories_kcal"),
    /** true si este entreno lo creó Unísono en esta plataforma (copia, no original). */
    mirrored: integer("mirrored").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("workouts_source_id").on(t.source, t.sourceId),
    index("workouts_user_start").on(t.userId, t.startTime),
  ],
);

/**
 * Registro de cada copia entre plataformas. Es también la regla anti-bucle:
 * si un entreno de destino figura aquí como `targetId`, nunca se reenvía.
 */
export const syncLinks = pgTable(
  "sync_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    source: text("source", { enum: ["google", "suunto"] }).notNull(),
    sourceId: text("source_id").notNull(),
    target: text("target", { enum: ["google", "suunto"] }).notNull(),
    targetId: text("target_id"),
    /** Suunto: id de la subida; Google: nombre de la operación. */
    pendingRef: text("pending_ref"),
    status: text("status", {
      enum: ["pending", "uploading", "done", "skipped_duplicate", "error"],
    }).notNull(),
    detail: text("detail"),
    attempts: integer("attempts").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("sync_links_source_target").on(t.source, t.sourceId, t.target),
    index("sync_links_target_id").on(t.target, t.targetId),
    index("sync_links_user").on(t.userId, t.createdAt),
  ],
);

export const METRICS = [
  "sleep_min",
  "deep_sleep_min",
  "rem_sleep_min",
  "light_sleep_min",
  "awake_min",
  "sleep_score",
  "hrv_ms",
  "resting_hr",
  "spo2_pct",
  "steps",
  "weight_kg",
] as const;
export type Metric = (typeof METRICS)[number];

/** Biomarcadores diarios normalizados, una fila por usuario/día/fuente/métrica. */
export const dailyMetrics = pgTable(
  "daily_metrics",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    source: text("source", { enum: ["google", "suunto"] }).notNull(),
    metric: text("metric", { enum: METRICS }).notNull(),
    value: doublePrecision("value").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("daily_metrics_key").on(t.userId, t.day, t.source, t.metric),
    index("daily_metrics_user_day").on(t.userId, t.day),
  ],
);

/** Cola de webhooks: se guardan al recibirlos y se procesan en segundo plano. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider", { enum: ["google", "suunto"] }).notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    payload: jsonb("payload").notNull(),
    status: text("status", { enum: ["pending", "done", "error", "ignored"] })
      .notNull()
      .default("pending"),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("webhook_events_dedupe").on(t.provider, t.dedupeKey),
    index("webhook_events_status").on(t.status, t.createdAt),
  ],
);
