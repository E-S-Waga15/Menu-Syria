"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";

import { useQuery } from "@tanstack/react-query";

import { useHydratedSession } from "@/features/auth/use-hydrated-session";
import { getMyRestaurant } from "@/features/restaurant-dashboard/services";
import { useI18n } from "@/i18n/client";
import { queryKeys } from "@/lib/api/query-keys";
import { toast } from "@/lib/toast";

/**
 * Whether the owner's plan has run out, and what to tell them when they try
 * something the expired plan no longer allows.
 *
 * Reads the same `queryKeys.me.business` query the dashboard shell already
 * warms, so it never adds a request. `locked` stays false while the business
 * is still loading — nothing flashes disabled before the answer is known.
 * The backend enforces the same rule (it answers 403 `SUBSCRIPTION_EXPIRED`
 * to menu writes), so this is the polite front door, not the only lock.
 */
export function usePlanLock() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const { session, hydrated } = useHydratedSession();

  const { data: restaurant } = useQuery({
    queryKey: queryKeys.me.business,
    queryFn: getMyRestaurant,
    enabled: hydrated && !!session,
  });

  const locked = restaurant?.status === "expired";

  /** The toast for a blocked add / edit / delete, with a way to renew. */
  const notifyLocked = useCallback(() => {
    toast.error(t.planExpired.lockedToast, {
      duration: 7000,
      action: {
        label: t.planExpired.renewPlan,
        onClick: () => router.push(`/${lang}/dashboard/support`),
      },
    });
  }, [lang, router, t]);

  /** Runs `action` unless the plan is expired, in which case it toasts instead. */
  const guard = useCallback(
    <Args extends unknown[]>(action: (...args: Args) => void) =>
      (...args: Args) => {
        if (locked) {
          notifyLocked();
          return;
        }
        action(...args);
      },
    [locked, notifyLocked],
  );

  return { locked, notifyLocked, guard };
}
