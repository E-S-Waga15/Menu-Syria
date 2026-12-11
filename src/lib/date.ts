type DateInput = string | number | Date | null | undefined;

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A bare `YYYY-MM-DD` string is a calendar date, not an instant: `new Date()`
 * would read it as UTC midnight and show the previous day west of UTC. Build
 * it from its parts so the same day is shown everywhere.
 */
function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * `DD/MM/YYYY` — day, month as a number, year. Latin digits and the same
 * order in Arabic and English: no month names anywhere in the dashboards.
 */
export function formatDate(value: DateInput): string {
  const date = toDate(value);
  if (!date) return "—";
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** `DD/MM/YYYY HH:mm` (24-hour). */
export function formatDateTime(value: DateInput): string {
  const date = toDate(value);
  if (!date) return "—";
  return `${formatDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
