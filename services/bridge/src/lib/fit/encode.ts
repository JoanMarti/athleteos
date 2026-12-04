import { Encoder, Profile } from "@garmin/fitsdk";
import { sportToFit } from "@/lib/sports";
import type { ActivityData } from "./activity";

const SEMICIRCLES_PER_DEGREE = 2 ** 31 / 180;
const toSemicircles = (deg: number) => Math.round(deg * SEMICIRCLES_PER_DEGREE);

/**
 * Genera un FIT de actividad válido (file_id, eventos, records, lap, session, activity)
 * con el FIT SDK oficial de Garmin. Si no hay muestras, crea un FIT de solo resumen,
 * que Suunto acepta igualmente.
 */
export function encodeActivityFit(a: ActivityData): Uint8Array {
  const { sport, subSport } = sportToFit(a.sport);
  const start = a.start;
  const end = new Date(start.getTime() + a.elapsedS * 1000);
  const timerS = a.timerS ?? a.elapsedS;
  const enc = new Encoder();
  // Los tipos del SDK solo describen la cabecera común del mensaje; los campos se validan en tiempo de ejecución.
  const write = (mesgNum: number, mesg: Record<string, unknown>) =>
    enc.onMesg(mesgNum as Parameters<Encoder["onMesg"]>[0], mesg as Parameters<Encoder["onMesg"]>[1]);

  write(Profile.MesgNum.FILE_ID, {
    type: "activity",
    manufacturer: "development",
    product: 0,
    timeCreated: start,
    serialNumber: 1,
  });
  write(Profile.MesgNum.DEVICE_INFO, {
    timestamp: start,
    deviceIndex: "creator",
    manufacturer: "development",
    product: 0,
    productName: "Unisono (Fitbit)",
    softwareVersion: 1.0,
  });
  write(Profile.MesgNum.EVENT, { timestamp: start, event: "timer", eventType: "start" });

  let maxDistance = 0;
  for (const p of a.points) {
    const rec: Record<string, unknown> = { timestamp: p.time };
    if (p.lat !== undefined && p.lon !== undefined) {
      rec.positionLat = toSemicircles(p.lat);
      rec.positionLong = toSemicircles(p.lon);
    }
    if (p.altitudeM !== undefined) rec.enhancedAltitude = p.altitudeM;
    if (p.distanceM !== undefined) {
      rec.distance = p.distanceM;
      maxDistance = Math.max(maxDistance, p.distanceM);
    }
    if (p.heartRate !== undefined) rec.heartRate = Math.round(p.heartRate);
    if (p.cadence !== undefined) rec.cadence = Math.round(p.cadence);
    if (p.speedMs !== undefined) rec.enhancedSpeed = p.speedMs;
    write(Profile.MesgNum.RECORD, rec);
  }

  write(Profile.MesgNum.EVENT, { timestamp: end, event: "timer", eventType: "stopAll" });

  const totals: Record<string, unknown> = {
    startTime: start,
    totalElapsedTime: a.elapsedS,
    totalTimerTime: timerS,
    sport,
    subSport,
  };
  const distance = a.distanceM ?? (maxDistance || undefined);
  if (distance !== undefined) totals.totalDistance = distance;
  if (a.caloriesKcal !== undefined) totals.totalCalories = Math.round(a.caloriesKcal);
  if (a.avgHr !== undefined) totals.avgHeartRate = Math.round(a.avgHr);
  if (a.maxHr !== undefined) totals.maxHeartRate = Math.round(a.maxHr);
  if (a.ascentM !== undefined) totals.totalAscent = Math.round(a.ascentM);
  if (distance !== undefined && timerS > 0) totals.enhancedAvgSpeed = distance / timerS;

  write(Profile.MesgNum.LAP, { ...totals, timestamp: end, event: "lap", eventType: "stop" });
  write(Profile.MesgNum.SESSION, {
    ...totals,
    timestamp: end,
    event: "session",
    eventType: "stop",
    firstLapIndex: 0,
    numLaps: 1,
  });
  write(Profile.MesgNum.ACTIVITY, {
    timestamp: end,
    totalTimerTime: timerS,
    numSessions: 1,
    type: "manual",
    event: "activity",
    eventType: "stop",
  });

  return enc.close();
}
