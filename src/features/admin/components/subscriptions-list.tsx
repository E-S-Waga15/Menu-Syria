"use client";

import { useQuery } from "@tanstack/react-query";

import { CalendarClock, CreditCard } from "lucide-react";

import { Pagination } from "@/components/shared/pagination";
import {
  AdminCard,
  AdminEmptyState,
  AdminIconTile,
  AdminInfoGrid,
  AdminInfoItem,
  AdminStatusBadge,
} from "@/features/admin/components/admin-ui";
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
        <AdminEmptyState icon={CreditCard} title={t.admin.noResults} />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const expired = row.status === "expired";
            const { payment } = row;
            return (
              <li key={row.id}>
                <AdminCard className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3.5">
                    <AdminIconTile icon={CreditCard} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-heading text-base font-bold">
                        {row.business.name}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                        <span>{row.plan.name}</span>
                        {row.plan.isFree && (
                          <AdminStatusBadge tone="neutral" className="h-5">
                            {t.admin.freePlan}
                          </AdminStatusBadge>
                        )}
                        {kind === "agent" && row.agent && (
                          <span>· {row.agent.name}</span>
                        )}
                      </p>
                    </div>
                    <AdminStatusBadge
                      tone={
                        expired
                          ? "danger"
                          : row.status === "active"
                            ? "success"
                            : "neutral"
                      }
                    >
                      {expired
                        ? t.admin.statusExpired
                        : row.status === "cancelled"
                          ? t.admin.subscriptionCancelled
                          : fmt(t.agent.daysLeft, { days: row.daysRemaining })}
                    </AdminStatusBadge>
                  </div>

                  <AdminInfoGrid className="lg:grid-cols-4">
                    <AdminInfoItem
                      icon={CalendarClock}
                      label={t.admin.subscriptionPeriod}
                    >
                      <span dir="ltr">
                        {dateFormat.format(new Date(row.startDate))}
                        {" – "}
                        {dateFormat.format(new Date(row.endDate))}
                      </span>
                    </AdminInfoItem>
                    <AdminInfoItem label={t.admin.subscriptionCycle}>
                      {row.billingCycle === "monthly"
                        ? t.admin.durationMonthly
                        : t.admin.durationYearly}
                    </AdminInfoItem>
                    {/* what the customer paid — read from `payment`, the one
                        source of truth; a free plan is paid with an amount of 0 */}
                    <AdminInfoItem label={t.admin.paymentPaid}>
                      {payment.status === "paid" ? (
                        payment.isFree ? (
                          t.admin.freePlan
                        ) : (
                          <Price
                            amount={payment.amount}
                            currency={payment.currency}
                            lang={lang}
                            className="text-sm font-semibold"
                          />
                        )
                      ) : payment.status === "cancelled" ? (
                        t.admin.subscriptionCancelled
                      ) : (
                        t.admin.paymentPending
                      )}
                    </AdminInfoItem>
                    {/* the agent's own dues to the platform are a separate
                        ledger from what the customer paid */}
                    {kind === "agent" && row.agentPaymentStatus && (
                      <AdminInfoItem label={t.admin.agentDues}>
                        <span
                          className={cn(
                            row.agentPaymentStatus === "paid" && "text-success",
                            row.agentPaymentStatus === "overdue" &&
                              "text-destructive",
                          )}
                        >
                          {row.agentPaymentStatus === "paid"
                            ? t.admin.paymentPaid
                            : row.agentPaymentStatus === "overdue"
                              ? t.admin.paymentOverdue
                              : t.admin.paymentPending}
                        </span>
                      </AdminInfoItem>
                    )}
                  </AdminInfoGrid>
                </AdminCard>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
    </section>
  );
}
