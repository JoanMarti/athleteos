import { describe, expect, it } from "vitest";
import { Decoder, Stream } from "@garmin/fitsdk";
import { parseTcx } from "./tcx";
import { encodeActivityFit } from "./encode";

const TCX = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities>
    <Activity Sport="Running">
      <Id>2026-11-30T07:00:00.000Z</Id>
      <Lap StartTime="2026-11-30T07:00:00.000Z">
        <TotalTimeSeconds>120</TotalTimeSeconds>
        <DistanceMeters>400</DistanceMeters>
        <Calories>30</Calories>
        <Track>
          <Trackpoint><Time>2026-11-30T07:00:00.000Z</Time><Position><LatitudeDegrees>47.3769</LatitudeDegrees><LongitudeDegrees>8.5417</LongitudeDegrees></Position><AltitudeMeters>408</AltitudeMeters><DistanceMeters>0</DistanceMeters><HeartRateBpm><Value>120</Value></HeartRateBpm></Trackpoint>
          <Trackpoint><Time>2026-11-30T07:01:00.000Z</Time><Position><LatitudeDegrees>47.3780</LatitudeDegrees><LongitudeDegrees>8.5430</LongitudeDegrees></Position><AltitudeMeters>410</AltitudeMeters><DistanceMeters>200</DistanceMeters><HeartRateBpm><Value>150</Value></HeartRateBpm></Trackpoint>
          <Trackpoint><Time>2026-11-30T07:02:00.000Z</Time><Position><LatitudeDegrees>47.3791</LatitudeDegrees><LongitudeDegrees>8.5443</LongitudeDegrees></Position><AltitudeMeters>412</AltitudeMeters><DistanceMeters>400</DistanceMeters><HeartRateBpm><Value>160</Value></HeartRateBpm></Trackpoint>
        </Track>
      </Lap>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;

describe("TCX -> FIT", () => {
  it("lee las muestras y los totales del TCX", () => {
    const t = parseTcx(TCX);
    expect(t.tcxSport).toBe("Running");
    expect(t.points).toHaveLength(3);
    expect(t.totalTimeS).toBe(120);
    expect(t.distanceM).toBe(400);
    expect(t.maxHr).toBe(160);
    expect(t.avgHr).toBe(143);
    expect(t.start?.toISOString()).toBe("2026-11-30T07:00:00.000Z");
  });

  it("genera un FIT que el decodificador oficial valida y relee igual", () => {
    const t = parseTcx(TCX);
    const fit = encodeActivityFit({
      sport: "running",
      start: t.start!,
      elapsedS: t.totalTimeS,
      distanceM: t.distanceM,
      caloriesKcal: t.caloriesKcal,
      avgHr: t.avgHr,
      maxHr: t.maxHr,
      points: t.points,
    });

    const decoder = new Decoder(Stream.fromByteArray(Array.from(fit)));
    expect(decoder.isFIT()).toBe(true);
    expect(decoder.checkIntegrity()).toBe(true);
    const { messages, errors } = decoder.read();
    expect(errors).toHaveLength(0);

    const session = messages.sessionMesgs![0];
    expect(session.sport).toBe("running");
    expect(session.totalElapsedTime).toBe(120);
    expect(session.totalDistance).toBe(400);
    expect(session.avgHeartRate).toBe(143);
    expect(new Date(session.startTime as unknown as Date).toISOString()).toBe("2026-11-30T07:00:00.000Z");

    expect(messages.recordMesgs!).toHaveLength(3);
    const lat = (messages.recordMesgs![1].positionLat as number) * (180 / 2 ** 31);
    expect(lat).toBeCloseTo(47.378, 4);
    expect(messages.recordMesgs![2].heartRate).toBe(160);
    expect(messages.activityMesgs!).toHaveLength(1);
  });

  it("acepta entrenos sin muestras (solo resumen)", () => {
    const fit = encodeActivityFit({
      sport: "strength",
      start: new Date("2026-12-01T18:00:00Z"),
      elapsedS: 2700,
      caloriesKcal: 310,
      avgHr: 118,
      points: [],
    });
    const { messages, errors } = new Decoder(Stream.fromByteArray(Array.from(fit))).read();
    expect(errors).toHaveLength(0);
    expect(messages.sessionMesgs![0].sport).toBe("training");
    expect(messages.sessionMesgs![0].subSport).toBe("strengthTraining");
    expect(messages.sessionMesgs![0].totalCalories).toBe(310);
  });
});
