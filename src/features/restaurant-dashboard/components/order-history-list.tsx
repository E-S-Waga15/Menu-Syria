"use client";

import { resolveCurrency } from "@/lib/currency";
import { useQuery } from "@tanstack/react-query";
import { Ban, CircleCheck, Printer, RotateCcw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { Price } from "@/components/shared/price";
import { AdminFilterBar } from "@/features/admin/components/admin-filter-bar";
import { AdminSelect } from "@/features/admin/components/admin-select";
import { openOrderPrint } from "@/features/restaurant-dashboard/lib/print-order";
import { getMyOrders, getMyRestaurant } from "@/features/restaurant-dashboard/services";
import { fmt, useI18n } from "@/i18n/client";
import { queryKeys } from "@/lib/api/query-keys";
import { toast } from "@/lib/toast";
import type { OrderStatus } from "@/lib/types";
import { useFilterParam, useSearchParam } from "@/lib/url-state";
import { cn } from "@/lib/utils";

const ALL = "all";
type HistoryStatus = "delivered" | "cancelled" | "refunded";
/** the live board's own 4 columns — everything past them lands here */
const HISTORY_STATUSES: HistoryStatus[] = ["delivered", "cancelled", "refunded"];

const STATUS_ICON: Record<HistoryStatus, typeof CircleCheck> = {
  delivered: CircleCheck,
  cancelled: Ban,
  refunded: RotateCcw,
};

const STATUS_ICON_STYLE: Record<HistoryStatus, string> = {
  delivered: "bg-success/10 text-success",
  cancelled: "bg-destructive/10 text-destructive",
  refunded: "bg-zest-soft/60 text-zest-soft-foreground",
};

const STATUS_BADGE_STYLE: Record<HistoryStatus, string> = {
  delivered: "bg-success/10 text-success",
  cancelled: "bg-destructive/10 text-destructive",
  refunded: "bg-zest-soft/40 text-zest-soft-foreground",
};

/**
 * Everything the live board (`OrdersKanban`) drops once it leaves the 4
 * active columns — delivered/cancelled/refunded orders are still on record
 * via the same `GET /me/orders`, just never shown anywhere until now.
 * Filtered/searched client-side on the same already-fetched list; worth
 * moving to real server pagination once a business has enough order volume
 * for that to matter (see update-backend-orders.md). Same `AdminFilterBar`/
 * `AdminSelect` + status-icon card treatment as `InvoicesList`, not a
 * separate look of its own.
 */
export function OrderHistoryList() {
  const { t, lang } = useI18n();
  const [query, setQuery] = useSearchParam("historyQ");
  const [status, setStatus] = useFilterParam("historyStatus", ALL) as [
    OrderStatus | typeof ALL,
    (value: OrderStatus | typeof ALL) => void,
  ];

  const { data } = useQuery({
    queryKey: queryKeys.me.orders,
    queryFn: getMyOrders,
  });
  const { data: business } = useQuery({
    queryKey: queryKeys.me.business,
    queryFn: getMyRestaurant,
  });

  if (!data) return <LoadingSpinner />;

  const STATUS_LABEL: Record<OrderStatus, string> = {
    pending: t.dashboard.newOrders,
    confirmed: t.dashboard.confirmed,
    preparing: t.dashboard.preparing,
    ready: t.dashboard.ready,
    delivered: t.orderTracking.statusDelivered,
    cancelled: t.orderTracking.statusCancelled,
    refunded: t.orderTracking.statusRefunded,
  };

  const q = query.trim().toLowerCase();
  const hasFilters = query.trim() !== "" || status !== ALL;
  const clear = () => {
    setQuery("");
    setStatus(ALL);
  };

  const rows = data
    .filter((order): order is typeof order & { status: HistoryStatus } =>
      (HISTORY_STATUSES as OrderStatus[]).includes(order.status),
    )
    .filter((order) => status === ALL || order.status === status)
    .filter(
      (order) =>
        !q ||
        String(order.number).toLowerCase().includes(q) ||
        (order.customerName ?? "").toLowerCase().includes(q),
    )
    .sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );

  const dateFormat = new Intl.DateTimeFormat(lang === "ar" ? "ar-SY" : "en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="space-y-4">
      <AdminFilterBar
        query={query}
        onQueryChange={setQuery}
        placeholder={t.dashboard.searchOrderHistory}
        hasFilters={hasFilters}
        onClear={clear}
      >
        <AdminSelect
          value={status}
          onChange={(v) => setStatus(v as OrderStatus | typeof ALL)}
          label={t.dashboard.allStatuses}
          items={{
            [ALL]: t.dashboard.allStatuses,
            ...Object.fromEntries(HISTORY_STATUSES.map((s) => [s, STATUS_LABEL[s]])),
          }}
        />
      </AdminFilterBar>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-14 text-center">
          <p className="text-sm font-semibold">{t.dashboard.noOrderHistory}</p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((order) => {
            const StatusIcon = STATUS_ICON[order.status as HistoryStatus];
            return (
              <li
                key={order.id}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/60 bg-card p-3.5 transition-colors duration-200 hover:border-primary/35"
              >
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-full",
                    STATUS_ICON_STYLE[order.status as HistoryStatus],
                  )}
                >
                  <StatusIcon className="size-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">
                    {fmt(t.dashboard.orderNumber, { number: order.number })}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {order.customerName ?? "—"}
                    {" · "}
                    <span dir="ltr">{dateFormat.format(new Date(order.createdAt))}</span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Price
                    amount={order.total}
                    currency={resolveCurrency(order.currency)}
                    lang={lang}
                    className="text-sm font-semibold"
                  />
                  <Badge
                    className={STATUS_BADGE_STYLE[order.status as HistoryStatus]}
                  >
                    {STATUS_LABEL[order.status]}
                  </Badge>
                </div>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="shrink-0 text-muted-foreground hover:bg-surface-container-high"
                  aria-label={t.dashboard.printReceipt}
                  onClick={() =>
                    void openOrderPrint(order, business, lang, () =>
                      toast.error(t.dashboard.orderHasNoInvoiceYet),
                    )
                  }
                >
                  <Printer className="size-3.5" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
