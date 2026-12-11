"use client";

import { useQuery } from "@tanstack/react-query";

import { CheckCircle2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/shared/pagination";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { AdminSelect } from "@/features/admin/components/admin-select";
import {
  getAdminSubscriptionsList,
  type AdminSubscriptionStatus,
  type AdminSubscriptionsPage,
} from "@/features/admin/services";
import { Price } from "@/components/shared/price";
import { fmt, useI18n } from "@/i18n/client";
import { queryKeys } from "@/lib/api/query-keys";
import { useFilterParam, usePageParam } from "@/lib/url-state";
import { cn } from "@/lib/utils";

const ALL = "all";

/**
 * Every real subscription record — not a business re-read — split into the
 * two halves the backend itself tracks separately: sold through an agent
 * (their own commission/payment status) versus platform-direct. Each half is
 * its own paginated, server-filtered query.
 *
 * A subscription only exists once an admin accepted it, and accepting means
 * the customer already paid — so every row shows what was paid (or "free")
 * from `payment`; there is no "confirm payment" step any more.
 */
export function AdminSubscriptionsList({
  initialAgent,
  initialPlatform,
}: {
  initialAgent: AdminSubscriptionsPage;
  initialPlatform: AdminSubscriptionsPage;
}) {
  const { t } = useI18n();

  return (
    <div className="space-y-10">
      <AdminPageHeader title={t.admin.subscriptions} />
      <SubscriptionSection
        kind="agent"
        title={t.admin.subscriptionsViaAgent}
        initialData={initialAgent}
      />
      <SubscriptionSection
        kind="platform"
        title={t.admin.subscriptionsGeneral}
        initialData={initialPlatform}
      />
    </div>
  );
}

function SubscriptionSection({
  kind,
  title,
  initialData,
}: {
  kind: "agent" | "platform";
  title: string;
  initialData: AdminSubscriptionsPage;
}) {
  const { t, lang } = useI18n();
  // one section's filters don't collide with the other's — each key is
  // prefixed by `kind` so both halves keep independent state in the URL
  const [status, setStatus] = useFilterParam(`${kind}Status`, "active") as [
    AdminSubscriptionStatus | typeof ALL,
    (value: AdminSubscriptionStatus | typeof ALL) => void,
  ];
  const [page, setPage] = usePageParam(`${kind}Page`);

  const queryKey = queryKeys.admin.subscriptions(kind, status, page);
  const isInitial = status === "active" && page === 1;
  const { data } = useQuery({
    queryKey,
    queryFn: () =>
      getAdminSubscriptionsList({
        kind,
        status: status === ALL ? undefined : status,
        page,
      }),
    initialData: isInitial ? initialData : undefined,
  });

  const rows = data?.items ?? [];
  const totalPages = data?.meta.totalPages ?? 1;

  const dateFormat = new Intl.DateTimeFormat(
    lang === "ar" ? "ar-SY" : "en-GB",
    { day: "numeric", month: "short", year: "numeric" },
  );

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-sm font-bold text-muted-foreground">
          {fmt(title, { count: data?.meta.total ?? 0 })}
        </h2>
        <AdminSelect
          value={status}
          onChange={(v) => {
            setStatus(v as AdminSubscriptionStatus | typeof ALL);
            setPage(1);
          }}
          label={t.admin.allStatuses}
          items={{
            [ALL]: t.admin.allStatuses,
            active: t.admin.statusActive,
            expired: t.admin.statusExpired,
            cancelled: t.admin.subscriptionCancelled,
          }}
        />
      </div>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          {t.admin.noResults}
        </p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((row) => {
            const expired = row.status === "expired";
            const { payment } = row;
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/60 bg-card p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">
                    {row.business.name}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {row.plan.name}
                    {row.plan.isFree && (
                      <Badge variant="secondary" className="text-[10px]">
                        {t.admin.freePlan}
                      </Badge>
                    )}
                    {" · "}
                    {row.billingCycle === "monthly"
                      ? t.admin.durationMonthly
                      : t.admin.durationYearly}
                    {kind === "agent" && row.agent && (
                      <>
                        {" · "}
                        {row.agent.name}
                      </>
                    )}
                  </p>
                </div>

                <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                  {dateFormat.format(new Date(row.startDate))}
                  {" – "}
                  {dateFormat.format(new Date(row.endDate))}
                </span>

                <Badge
                  className={cn(
                    "shrink-0",
                    expired
                      ? "bg-destructive/10 text-destructive"
                      : row.status === "active"
                        ? "bg-success/10 text-success"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {expired
                    ? t.admin.statusExpired
                    : row.status === "cancelled"
                      ? t.admin.subscriptionCancelled
                      : fmt(t.agent.daysLeft, { days: row.daysRemaining })}
                </Badge>

                {/* what the customer paid — read from `payment`, the one
                    source of truth; a free plan is paid with an amount of 0 */}
                {payment.status === "paid" ? (
                  <Badge className="shrink-0 gap-1 bg-success/10 text-success">
                    <CheckCircle2 className="size-3.5" />
                    {t.admin.paymentPaid}
                    {payment.isFree ? (
                      <span>· {t.admin.freePlan}</span>
                    ) : (
                      <Price
                        amount={payment.amount}
                        currency={payment.currency}
                        lang={lang}
                        className="text-xs font-semibold"
                      />
                    )}
                  </Badge>
                ) : (
                  <Badge className="shrink-0 bg-muted text-muted-foreground">
                    {payment.status === "cancelled"
                      ? t.admin.subscriptionCancelled
                      : t.admin.paymentPending}
                  </Badge>
                )}

                {/* the agent's own dues to the platform are a separate
                    ledger from what the customer paid above */}
                {kind === "agent" && row.agentPaymentStatus && (
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0",
                      row.agentPaymentStatus === "paid"
                        ? "border-success/30 text-success"
                        : row.agentPaymentStatus === "overdue"
                          ? "border-destructive/30 text-destructive"
                          : "border-zest-soft/50 text-zest-soft-foreground",
                    )}
                  >
                    {t.admin.agentDues}:{" "}
                    {row.agentPaymentStatus === "paid"
                      ? t.admin.paymentPaid
                      : row.agentPaymentStatus === "overdue"
                        ? t.admin.paymentOverdue
                        : t.admin.paymentPending}
                  </Badge>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
    </section>
  );
}
