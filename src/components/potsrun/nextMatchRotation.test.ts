import moment from "moment-timezone";
import {
  BERLIN_TIMEZONE,
  ROTATION_ORDER,
  buildSchedule,
  isDefaultRunTime,
  findLocationByRotationIndex,
  getRotationIndex,
  normalizeLocationName,
} from "./nextMatchRotation";

describe("normalizeLocationName", () => {
  it("lowercases and strips whitespace and punctuation", () => {
    expect(normalizeLocationName("Bio Company!")).toBe("biocompany");
    expect(normalizeLocationName("  Weber Platz  ")).toBe("weberplatz");
  });

  it("returns an empty string for undefined", () => {
    expect(normalizeLocationName(undefined)).toBe("");
  });
});

describe("getRotationIndex", () => {
  it("maps the base week to index 0", () => {
    expect(getRotationIndex(12, 2025)).toBe(0);
  });

  it("advances one step per week and wraps after four weeks", () => {
    expect(getRotationIndex(13, 2025)).toBe(1);
    expect(getRotationIndex(14, 2025)).toBe(2);
    expect(getRotationIndex(15, 2025)).toBe(3);
    expect(getRotationIndex(16, 2025)).toBe(0);
  });

  it("handles weeks before the base week without going negative", () => {
    expect(getRotationIndex(11, 2025)).toBe(3);
    expect(getRotationIndex(8, 2025)).toBe(0);
  });

  it("accounts for year differences", () => {
    const thisYear = getRotationIndex(12, 2026);
    expect(thisYear).toBe(getRotationIndex(12 + 52, 2025));
    expect(thisYear).toBeGreaterThanOrEqual(0);
    expect(thisYear).toBeLessThan(ROTATION_ORDER.length);
  });
});

describe("getRotationIndex across year boundaries", () => {
  it("continues the cycle through ISO week 53 into the new year", () => {
    // 2026 has 53 ISO weeks
    expect(getRotationIndex(52, 2026)).toBe(0);
    expect(getRotationIndex(53, 2026)).toBe(1);
    expect(getRotationIndex(1, 2027)).toBe(2);
    expect(getRotationIndex(2, 2027)).toBe(3);
  });

  it("advances exactly one step for every consecutive week over several years", () => {
    const weeksInYear = (year: number) =>
      [2026, 2032].includes(year) ? 53 : 52;
    let previous = getRotationIndex(12, 2025);

    for (let year = 2025; year <= 2033; year++) {
      for (let week = year === 2025 ? 13 : 1; week <= weeksInYear(year); week++) {
        const current = getRotationIndex(week, year);
        expect([year, week, current]).toEqual([year, week, (previous + 1) % 4]);
        previous = current;
      }
    }
  });
});

describe("findLocationByRotationIndex", () => {
  const locations = [
    { place: "BioCompany", lat: 52.4, lng: 13.0 },
    { place: "Meilenweit", lat: 52.39, lng: 13.06 },
    { place: "Weberplatz", lat: 52.4, lng: 13.05 },
    { place: "Dampfmaschinenhaus", lat: 52.41, lng: 13.06 },
  ];

  it("matches an exact location name", () => {
    expect(findLocationByRotationIndex(locations, 1)?.place).toBe("Meilenweit");
  });

  it("matches a normalized name", () => {
    const normalized = [{ place: "Weber Platz" }, { place: "Meilenweit" }];
    expect(findLocationByRotationIndex(normalized, 2)?.place).toBe(
      "Weber Platz"
    );
  });

  it("falls back to a partial match", () => {
    const partial = [{ place: "Weberplatz Treffpunkt" }];
    expect(findLocationByRotationIndex(partial, 2)?.place).toBe(
      "Weberplatz Treffpunkt"
    );
  });

  it("falls back to positional lookup then null", () => {
    const unknown = [{ place: "Alpha" }, { place: "Beta" }];
    expect(findLocationByRotationIndex(unknown, 0)?.place).toBe("Alpha");
    expect(findLocationByRotationIndex([], 0)).toBeNull();
  });
});

describe("buildSchedule", () => {
  const locations = [
    { place: "BioCompany", lat: 1, lng: 1 },
    { place: "Meilenweit", lat: 2, lng: 2 },
    { place: "Weberplatz", lat: 3, lng: 3 },
    { place: "Dampfmaschinenhaus", lat: 4, lng: 4 },
  ];
  // Thursday 04.06.2026 is ISO week 23 -> rotation index 3
  const firstThursday = moment.tz("2026-06-04 19:00", BERLIN_TIMEZONE);
  const berlinDay = (date: string) =>
    moment(date).tz(BERLIN_TIMEZONE).format("YYYY-MM-DD");

  it("follows the rotation when there are no events", () => {
    const runs = buildSchedule(firstThursday, 4, [], locations);

    expect(runs.map((r) => r.place)).toEqual([
      "Dampfmaschinenhaus",
      "BioCompany",
      "Meilenweit",
      "Weberplatz",
    ]);
    expect(runs.map((r) => berlinDay(r.date))).toEqual([
      "2026-06-04",
      "2026-06-11",
      "2026-06-18",
      "2026-06-25",
    ]);
    expect(runs.every((r) => !r.skipped)).toBe(true);
  });

  it("skips a rotation week from a date-only entry and keeps its place", () => {
    // Midnight Berlin time is the previous day in UTC
    const runs = buildSchedule(
      firstThursday,
      4,
      [
        {
          date: "2026-06-10T22:00:00Z",
          skipEvent: true,
          skipReason: "  Stadtlauf ",
        },
      ],
      locations,
    );

    expect(runs[1]).toMatchObject({
      place: "BioCompany",
      skipped: true,
      reason: "Stadtlauf",
    });
    expect(runs.filter((r) => r.skipped)).toHaveLength(1);
    expect(runs[2].place).toBe("Meilenweit");
  });

  it("handles consecutive skips and skips beyond next week", () => {
    const runs = buildSchedule(
      firstThursday,
      4,
      [
        { date: "2026-06-04T17:00:00Z", skipEvent: true },
        { date: "2026-06-11T17:00:00Z", skipEvent: true },
        { date: "2026-06-25T17:00:00Z", skipEvent: true },
      ],
      locations,
    );

    expect(runs.map((r) => r.skipped)).toEqual([true, true, false, true]);
    expect(runs[0].reason).toBeUndefined();
  });

  it("uses an explicit event on the same day instead of the rotation", () => {
    const runs = buildSchedule(
      firstThursday,
      2,
      [{ date: "2026-06-11T16:30:00Z", place: "Sanssouci", lat: 9, lng: 9 }],
      locations,
    );

    expect(runs[1]).toMatchObject({
      date: "2026-06-11T16:30:00Z",
      place: "Sanssouci",
      lat: 9,
      skipped: false,
    });
  });

  it("ignores events on other weekdays", () => {
    const runs = buildSchedule(
      firstThursday,
      2,
      [{ date: "2026-06-08T17:00:00Z", place: "Montag", skipEvent: true }],
      locations,
    );

    expect(runs.map((r) => r.place)).toEqual([
      "Dampfmaschinenhaus",
      "BioCompany",
    ]);
    expect(runs.some((r) => r.skipped)).toBe(false);
  });

  it("still reports skips when no locations are known", () => {
    const runs = buildSchedule(
      firstThursday,
      2,
      [{ date: "2026-06-04T17:00:00Z", skipEvent: true }],
      [],
    );

    expect(runs).toEqual([
      expect.objectContaining({ skipped: true, place: undefined }),
    ]);
  });
});

describe("isDefaultRunTime", () => {
  it("accepts 19:00 Berlin time in winter and summer", () => {
    expect(isDefaultRunTime("2026-12-24T18:00:00Z")).toBe(true);
    expect(isDefaultRunTime("2026-06-04T17:00:00Z")).toBe(true);
  });

  it("rejects any other start time", () => {
    expect(isDefaultRunTime("2026-12-24T17:30:00Z")).toBe(false);
    expect(isDefaultRunTime("2026-12-24T19:00:00Z")).toBe(false);
    expect(isDefaultRunTime("2026-12-23T23:00:00Z")).toBe(false);
  });
});
