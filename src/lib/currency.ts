import type { CurrencyCode } from "@/lib/types";

/**
 * Currency used only when the backend did not attach one to a figure.
 * Everything that DOES carry a currency (items, invoices, plans, dues,
 * subscriptions) must be rendered with that value, never with this.
 */
export const DEFAULT_CURRENCY: CurrencyCode = "SYP";

/** Narrows whatever the API sent to a supported currency code. */
export function resolveCurrency(value: unknown): CurrencyCode {
  return value === "USD" ? "USD" : DEFAULT_CURRENCY;
}
