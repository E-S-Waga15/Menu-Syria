"use client";

import { useSyncExternalStore } from "react";

import {
  describeRelativeTime,
  parseNotificationDate,
  type RelativeUnit,
} from "@/features/notifications/lib/relative-time";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/fmt";

type PluralForms = Partial<
  Record<"zero" | "one" | "two" | "few" | "many" | "other", string>
> & { other: string };

export interface RelativeTimeDictionary {
  now: string;
  minute: PluralForms;
  hour: PluralForms;
  day: PluralForms;
  week: PluralForms;
}

/** Localized text for one timestamp. `Intl.PluralRules` picks the right Arabic
 * form (دقيقة / دقيقتان / 3 دقائق / 11 دقيقة) from the dictionary. */
export function formatRelativeTime(
  value: string | number | Date,
  now: number,
  lang: string,
  dict: RelativeTimeDictionary,
): string {
  const d = describeRelativeTime(value, now);
  if (d.kind === "invalid") return "";
  if (d.kind === "now") return dict.now;
  if (d.kind === "date") return formatAbsoluteDate(value, lang, false);
  const forms: PluralForms = dict[d.unit satisfies RelativeUnit];
  const category = new Intl.PluralRules(lang).select(d.value);
  const template = forms[category] ?? forms.other;
  return fmt(template, { n: new Intl.NumberFormat(lang).format(d.value) });
}

export function formatAbsoluteDate(
  value: string | number | Date,
  lang: string,
  withTime = true,
): string {
  const date = parseNotificationDate(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
  }).format(date);
}

// One shared 30s ticker for every mounted <RelativeTime>, instead of a timer
// per row. It only runs while at least one row is mounted.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let snapshot = Date.now();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // refresh immediately so a row mounted after a long idle isn't stale
  snapshot = Date.now();
  queueMicrotask(listener);
  if (listeners.size === 1) {
    timer = setInterval(() => {
      snapshot = Date.now();
      listeners.forEach((l) => l());
    }, 30_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

const getSnapshot = () => snapshot;

export function RelativeTime({
  date,
  className,
}: {
  date: string;
  className?: string;
}) {
  const { t, lang } = useI18n();
  const now = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const parsed = parseNotificationDate(date);
  if (Number.isNaN(parsed.getTime())) return null;

  return (
    <time
      dateTime={parsed.toISOString()}
      title={formatAbsoluteDate(date, lang)}
      className={className}
      suppressHydrationWarning
    >
      {formatRelativeTime(date, now, lang, t.notifications.time as RelativeTimeDictionary)}
    </time>
  );
}
