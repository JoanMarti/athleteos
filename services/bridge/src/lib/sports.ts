/**
 * Mapeo de deportes entre Google Health (exerciseType), FIT (sport/subSport)
 * y Suunto (activityId). Lo que no tiene equivalencia cae en "genérico".
 */
export type Sport =
  | "running"
  | "trail_running"
  | "treadmill"
  | "walking"
  | "hiking"
  | "cycling"
  | "indoor_cycling"
  | "mountain_biking"
  | "swimming_pool"
  | "swimming_open_water"
  | "strength"
  | "yoga"
  | "rowing"
  | "indoor_rowing"
  | "elliptical"
  | "cross_country_skiing"
  | "hiit"
  | "other";

const GOOGLE_TO_SPORT: Record<string, Sport> = {
  RUNNING: "running",
  TRAIL_RUNNING: "trail_running",
  TREADMILL: "treadmill",
  TREADMILL_RUN: "treadmill",
  WALKING: "walking",
  TREADMILL_WALK: "walking",
  HIKING: "hiking",
  BACKPACKING: "hiking",
  BIKING: "cycling",
  ROAD_BIKING: "cycling",
  ELECTRIC_BIKE: "cycling",
  STATIONARY_BIKE: "indoor_cycling",
  SPINNING: "indoor_cycling",
  ASSAULT_BIKE: "indoor_cycling",
  MOUNTAIN_BIKING: "mountain_biking",
  SWIMMING: "swimming_pool",
  SWIMMING_POOL: "swimming_pool",
  SWIMMING_OPEN_WATER: "swimming_open_water",
  WEIGHTLIFTING: "strength",
  WEIGHTS: "strength",
  WEIGHT_MACHINES: "strength",
  FREE_WEIGHTS: "strength",
  FUNCTIONAL_STRENGTH_TRAINING: "strength",
  CORE_TRAINING: "strength",
  CIRCUIT_TRAINING: "hiit",
  CROSSFIT: "hiit",
  HIIT: "hiit",
  BOOTCAMP: "hiit",
  YOGA: "yoga",
  YOGA_HATHA: "yoga",
  YOGA_VINYASA: "yoga",
  YOGA_POWER: "yoga",
  YOGA_BIKRAM: "yoga",
  ROWING: "rowing",
  ROWING_MACHINE: "indoor_rowing",
  ELLIPTICAL: "elliptical",
  CROSS_COUNTRY_SKI: "cross_country_skiing",
};

export function sportFromGoogle(exerciseType: string | undefined): Sport {
  return (exerciseType && GOOGLE_TO_SPORT[exerciseType]) || "other";
}

/** Tipo de ejercicio de Google para escribir un entreno de Suunto. */
const SPORT_TO_GOOGLE: Record<Sport, string> = {
  running: "RUNNING",
  trail_running: "RUNNING",
  treadmill: "TREADMILL",
  walking: "WALKING",
  hiking: "HIKING",
  cycling: "BIKING",
  indoor_cycling: "BIKING",
  mountain_biking: "BIKING",
  swimming_pool: "SWIMMING_POOL",
  swimming_open_water: "SWIMMING_OPEN_WATER",
  strength: "WEIGHTLIFTING",
  yoga: "YOGA",
  rowing: "ROWING",
  indoor_rowing: "ROWING_MACHINE",
  elliptical: "ELLIPTICAL",
  cross_country_skiing: "CROSS_COUNTRY_SKI",
  hiit: "CIRCUIT_TRAINING",
  other: "AEROBIC_WORKOUT",
};

export function sportToGoogle(sport: Sport): string {
  return SPORT_TO_GOOGLE[sport];
}

/**
 * activityId de Suunto (numeración heredada de Movescount) para los deportes habituales.
 * Revisa la tabla completa en API Zone si necesitas más.
 */
const SUUNTO_TO_SPORT: Record<number, Sport> = {
  0: "walking",
  1: "running",
  2: "cycling",
  3: "cross_country_skiing",
  10: "mountain_biking",
  11: "hiking",
  17: "indoor_rowing",
  20: "strength",
  21: "swimming_pool",
  22: "trail_running",
  23: "strength",
  24: "walking",
  27: "swimming_open_water",
  52: "indoor_cycling",
  54: "elliptical",
  60: "yoga",
  70: "treadmill",
  92: "hiit",
};

export function sportFromSuunto(activityId: number | undefined): Sport {
  return (activityId !== undefined && SUUNTO_TO_SPORT[activityId]) || "other";
}

/** sport / subSport del perfil FIT (valores numéricos del FIT SDK). */
export function sportToFit(sport: Sport): { sport: string; subSport: string } {
  switch (sport) {
    case "running":
      return { sport: "running", subSport: "generic" };
    case "trail_running":
      return { sport: "running", subSport: "trail" };
    case "treadmill":
      return { sport: "running", subSport: "treadmill" };
    case "walking":
      return { sport: "walking", subSport: "generic" };
    case "hiking":
      return { sport: "hiking", subSport: "generic" };
    case "cycling":
      return { sport: "cycling", subSport: "road" };
    case "indoor_cycling":
      return { sport: "cycling", subSport: "indoorCycling" };
    case "mountain_biking":
      return { sport: "cycling", subSport: "mountain" };
    case "swimming_pool":
      return { sport: "swimming", subSport: "lapSwimming" };
    case "swimming_open_water":
      return { sport: "swimming", subSport: "openWater" };
    case "strength":
      return { sport: "training", subSport: "strengthTraining" };
    case "yoga":
      return { sport: "training", subSport: "yoga" };
    case "rowing":
      return { sport: "rowing", subSport: "generic" };
    case "indoor_rowing":
      return { sport: "rowing", subSport: "indoorRowing" };
    case "elliptical":
      return { sport: "fitnessEquipment", subSport: "elliptical" };
    case "cross_country_skiing":
      return { sport: "crossCountrySkiing", subSport: "generic" };
    case "hiit":
      return { sport: "training", subSport: "cardioTraining" };
    default:
      return { sport: "generic", subSport: "generic" };
  }
}

export const SPORT_LABEL_ES: Record<Sport, string> = {
  running: "Carrera",
  trail_running: "Trail",
  treadmill: "Cinta",
  walking: "Caminata",
  hiking: "Senderismo",
  cycling: "Ciclismo",
  indoor_cycling: "Ciclismo indoor",
  mountain_biking: "BTT",
  swimming_pool: "Natación piscina",
  swimming_open_water: "Aguas abiertas",
  strength: "Fuerza",
  yoga: "Yoga",
  rowing: "Remo",
  indoor_rowing: "Remo indoor",
  elliptical: "Elíptica",
  cross_country_skiing: "Esquí de fondo",
  hiit: "HIIT",
  other: "Otro",
};
