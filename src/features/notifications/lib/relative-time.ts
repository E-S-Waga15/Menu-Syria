/**
 * Pure relative-time logic for notifications.
 *
 * Kept free of React / i18n so it can be unit-tested with the Node test runner.
 * The UI layer maps the returned descriptor to localized text (see
 * `formatRelativeTime` in ../components/relative-time.tsx).
 */

export type RelativeUnit = "minute" | "hour" | "day" | "week";

export type RelativeTimeDescriptor =
  | { kind: "invalid" }
  | { kind: "now" }
  | { kind: "ago"; unit: RelativeUnit; value: number }
  /** Older than ~4 weeks: show an absolute date instead of "N weeks ago". */
  | { kind: "date" };

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

/** Below this the notification is simply "just now". */
export const JUST_NOW_THRESHOLD_MS = 45 * SECOND;
/** Beyond this many weeks we fall back to an absolute date. */
export const MAX_RELATIVE_WEEKS = 4;

/**
 * Timestamps without an explicit timezone (e.g. Postgres
 * `timestamp without time zone` serialized as "2026-12-08T10:00:00.000")
 * are produced by the server in UTC. `new Date()` would parse them as local
 * time and shift every notification by the user's UTC offset, so we force UTC.
 */
export function parseNotificationDate(value: string | number | Date): Date {
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  const trimmed = value.trim();
  const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const looksIso = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(trimmed);
  if (looksIso && !hasZone) {
    return new Date(trimmed.replace(" ", "T") + "Z");
  }
  return new Date(trimmed);
}

export function describeRelativeTime(
  value: string | number | Date,
  now: number = Date.now(),
): RelativeTimeDescriptor {
  const then = parseNotificationDate(value).getTime();
  if (!Number.isFinite(then)) return { kind: "invalid" };

  // Clamp to >= 0 so a device clock slightly behind the server never yields
  // "in the future" strings: such notifications read as "just now".
  const diff = Math.max(0, now - then);

  if (diff < JUST_NOW_THRESHOLD_MS) return { kind: "now" };
  if (diff < HOUR) {
    return { kind: "ago", unit: "minute", value: Math.max(1, Math.floor(diff / MINUTE)) };
  }
  if (diff < DAY) return { kind: "ago", unit: "hour", value: Math.floor(diff / HOUR) };
  if (diff < WEEK) return { kind: "ago", unit: "day", value: Math.floor(diff / DAY) };
  const weeks = Math.floor(diff / WEEK);
  if (weeks <= MAX_RELATIVE_WEEKS) return { kind: "ago", unit: "week", value: weeks };
  return { kind: "date" };
}

/**
 * Milliseconds until the label for `value` can change, so a ticker can
 * schedule the cheapest possible refresh (30s for fresh items, rarely for old).
 */
export function nextRefreshDelay(
  value: string | number | Date,
  now: number = Date.now(),
): number {
  const then = parseNotificationDate(value).getTime();
  if (!Number.isFinite(then)) return HOUR;
  const diff = Math.max(0, now - then);
  if (diff < HOUR) return 30 * SECOND;
  if (diff < DAY) return 5 * MINUTE;
  return HOUR;
}
