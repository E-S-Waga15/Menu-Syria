import type { Business } from "@/lib/types";

/** a subscription ending within this many days is flagged "expiring" */
export const EXPIRING_DAYS = 30;

export type SubscriptionState = "none" | "active" | "expiring" | "expired";

/**
 * Where a business stands, read from its real current subscription (the
 * backend picks the active one) — never inferred from `planExpiresAt`, which
 * is only a placeholder for a business that has no subscription at all.
 */
export function subscriptionState(
  business: Pick<Business, "subscription">,
): { state: SubscriptionState; days: number | null } {
  const subscription = business.subscription;
  if (!subscription) return { state: "none", days: null };
  const days = subscription.daysRemaining;
  if (subscription.status !== "active" || days < 0) {
    return { state: "expired", days };
  }
  return { state: days <= EXPIRING_DAYS ? "expiring" : "active", days };
}
