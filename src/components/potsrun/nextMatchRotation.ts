import type { SanityImageSource } from "@sanity/image-url";
import moment from "moment-timezone";

// Rotation logic for the Thursday club run locations.
//
// The 4-week cycle is defined by ROTATION_ORDER. This module is intentionally
// free of React and network dependencies so it can be unit-tested in isolation.

// Explicit rotation order - this defines the 4-week cycle.
// Index 0 = week 12, 16, 20... (BioCompany)
// Index 1 = week 13, 17, 21... (Meilenweit)
// Index 2 = week 14, 18, 22... (Weberplatz)
// Index 3 = week 15, 19, 23... (Dampfmaschinenhaus)
export const ROTATION_ORDER = [
  "BioCompany",
  "Meilenweit",
  "Weberplatz",
  "Dampfmaschinenhaus",
];

// Base week that starts the rotation (CW12 should be index 0).
export const ROTATION_BASE_WEEK = 12;

// Earliest year used as the rotation anchor.
export const ROTATION_BASE_YEAR = 2025;

// Normalize a location name for comparison.
export function normalizeLocationName(name: string | undefined): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Get the rotation index (0-3) for a given ISO week number.
export function getRotationIndex(weekNumber: number, year?: number): number {
  const baseYear = ROTATION_BASE_YEAR;
  const baseWeek = ROTATION_BASE_WEEK;

  let weeksDiff = 0;
  if (year !== undefined && year !== baseYear) {
    const yearsDiff = year - baseYear;
    weeksDiff += yearsDiff * 52;
  }
  weeksDiff += weekNumber - baseWeek;

  const offset = ((weeksDiff % 4) + 4) % 4;
  return offset;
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
