import type { SanityImageSource } from "@sanity/image-url";
import moment from "moment-timezone";

// Rotation logic for the Thursday club run locations.
//
// The 4-week cycle is defined by ROTATION_ORDER. This module is intentionally
// free of React and network dependencies so it can be unit-tested in isolation.

// Explicit rotation order - this defines the 4-week cycle, counted in
// consecutive weeks from ISO week 12 of 2025 (BioCompany) onwards.
export const ROTATION_ORDER = [
  "BioCompany",
  "Meilenweit",
  "Weberplatz",
  "Dampfmaschinenhaus",
];

// Base week that starts the rotation (CW12 should be index 0).
const ROTATION_BASE_WEEK = 12;

// Earliest year used as the rotation anchor.
const ROTATION_BASE_YEAR = 2025;

// Normalize a location name for comparison.
export function normalizeLocationName(name: string | undefined): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9]/g, "");
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// UTC timestamp of the Thursday in the given ISO week.
function isoWeekThursday(weekNumber: number, year: number): number {
  const jan4 = Date.UTC(year, 0, 4);
  const jan4Weekday = (new Date(jan4).getUTCDay() + 6) % 7;
  const week1Monday = jan4 - jan4Weekday * MS_PER_DAY;
  return week1Monday + ((weekNumber - 1) * 7 + 3) * MS_PER_DAY;
}

// Get the rotation index (0-3) for a given ISO week number. Weeks are counted
// continuously, so years with 53 ISO weeks do not repeat a location.
export function getRotationIndex(weekNumber: number, year?: number): number {
  const weeksDiff = Math.round(
    (isoWeekThursday(weekNumber, year ?? ROTATION_BASE_YEAR) -
      isoWeekThursday(ROTATION_BASE_WEEK, ROTATION_BASE_YEAR)) /
      (7 * MS_PER_DAY),
  );

  return ((weeksDiff % 4) + 4) % 4;
}

// Match a location name against the rotation order.
export function findLocationByRotationIndex<T extends { place?: string }>(
  locations: T[],
  rotationIndex: number
): T | null {
  const expectedName = ROTATION_ORDER[rotationIndex];
  const normalizedExpected = normalizeLocationName(expectedName);

  let match = locations.find((loc) => loc.place === expectedName);

  if (!match) {
    match = locations.find(
      (loc) => normalizeLocationName(loc.place) === normalizedExpected
    );
  }

  if (!match) {
    match = locations.find((loc) => {
      const normalizedLoc = normalizeLocationName(loc.place);
      return (
        normalizedLoc.includes(normalizedExpected) ||
        normalizedExpected.includes(normalizedLoc)
      );
    });
  }

  return match ?? locations[rotationIndex] ?? null;
}

export const BERLIN_TIMEZONE = "Europe/Berlin";

// Regular meeting time of the Thursday club run, Berlin time.
export const DEFAULT_RUN_TIME = { hour: 19, minute: 0 };

// Whether a run starts at the regular meeting time (Berlin time).
export function isDefaultRunTime(date: string): boolean {
  const start = moment(date).tz(BERLIN_TIMEZONE);
  return (
    start.hour() === DEFAULT_RUN_TIME.hour &&
    start.minute() === DEFAULT_RUN_TIME.minute
  );
}

export type ClubEvent = {
  date: string;
  place?: string;
  skipEvent?: boolean;
  skipReason?: string;
  image?: SanityImageSource;
  lat?: number;
  lng?: number;
};

export type ScheduledRun = {
  date: string;
  place?: string;
  image?: SanityImageSource;
  lat?: number;
  lng?: number;
  skipped: boolean;
  reason?: string;
};

function berlinDay(date: string | moment.Moment): string {
  return moment(date).tz(BERLIN_TIMEZONE).format("YYYY-MM-DD");
}

// Build the weekly Thursday schedule: a club event on the same Berlin
// calendar day overrides the rotation for that week (as a run or as a skip).
// Events on other weekdays are ignored. Skipped runs keep their rotation
// location so it can be shown struck through.
export function buildSchedule<
  L extends {
    place?: string;
    image?: SanityImageSource;
    lat?: number;
    lng?: number;
  },
>(
  firstThursday: moment.Moment,
  weeks: number,
  events: ClubEvent[],
  locations: L[],
): ScheduledRun[] {
  const runs: ScheduledRun[] = [];

  for (let i = 0; i < weeks; i++) {
    const thursday = firstThursday.clone().add(i * 7, "days");
    const event = events.find((e) => berlinDay(e.date) === berlinDay(thursday));
    const rotation =
      locations.length > 0
        ? findLocationByRotationIndex(
            locations,
            getRotationIndex(thursday.isoWeek(), thursday.year()),
          )
        : null;

    if (event?.skipEvent === true) {
      runs.push({
        date: thursday.toISOString(),
        place: rotation?.place,
        skipped: true,
        reason: event.skipReason?.trim() || undefined,
      });
    } else if (event) {
      runs.push({
        date: event.date,
        place: event.place,
        image: event.image,
        lat: event.lat,
        lng: event.lng,
        skipped: false,
      });
    } else if (rotation) {
      runs.push({
        date: thursday.toISOString(),
        place: rotation.place,
        image: rotation.image,
        lat: rotation.lat,
        lng: rotation.lng,
        skipped: false,
      });
    }
  }

  return runs;
}
