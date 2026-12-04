/**
 * Detección de entrenos duplicados (el mismo entreno grabado con Fitbit y con Suunto).
 * Se considera duplicado si se solapan al menos el 50 % del más corto.
 */
export interface TimeRange {
  start: Date;
  end: Date;
}

export function overlapRatio(a: TimeRange, b: TimeRange): number {
  const overlap = Math.min(a.end.getTime(), b.end.getTime()) - Math.max(a.start.getTime(), b.start.getTime());
  if (overlap <= 0) return 0;
  const shorter = Math.min(a.end.getTime() - a.start.getTime(), b.end.getTime() - b.start.getTime());
  return shorter > 0 ? overlap / shorter : 0;
}

export function isDuplicate(a: TimeRange, others: TimeRange[], threshold = 0.5): boolean {
  return others.some((o) => overlapRatio(a, o) >= threshold);
}
