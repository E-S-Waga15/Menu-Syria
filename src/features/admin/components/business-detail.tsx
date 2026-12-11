"use client";

import { formatDate } from "@/lib/date";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
  CalendarClock,
  CalendarDays,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  Power,
  RefreshCw,
  Trash2,
  Wallet,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { SafeImage } from "@/components/shared/safe-image";
import { Price } from "@/components/shared/price";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import {
  ADMIN_BUTTON,
  AdminCard,
  AdminCardActions,
  AdminCardHeader,
  AdminIconTile,
  AdminInfoGrid,
  AdminInfoItem,
  AdminStatusBadge,
  type AdminTone,
} from "@/features/admin/components/admin-ui";
import {
  subscriptionState,
  type SubscriptionState,
} from "@/features/admin/lib/business-subscription";
import { SubscriptionApprovalDialog } from "@/features/admin/components/subscription-approval-dialog";
import {
  deleteAdminBusiness,
  getBusinessSubscriptions,
  renewSubscription,
  updateAdminBusinessStatus,
} from "@/features/admin/services";
import {
  createSubscriptionRequest,
  updateSubscriptionRequestStatus,
} from "@/features/subscription-requests/services";
import { fmt, useI18n } from "@/i18n/client";
import { ApiError } from "@/lib/api/client";
import { toast } from "@/lib/toast";
import type { Business } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * One business, as the console needs it: who they are, what they pay for, and
 * the controls an admin actually has over them.
 *
 * Renew, change plan and disable raise requests rather than mutating billing
 * here — the console records intent, the billing system settles it.
 */
export function AdminBusinessDetail({
  business,
  governorateName,
  regionName,
  kind,
}: {
  business: Business;
  governorateName: string;
  regionName: string;
  kind: "restaurant" | "store";
}) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(business.status === "active");
  const [savingStatus, setSavingStatus] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState(false);
  const [confirmingRenew, setConfirmingRenew] = useState(false);
  const [renewing, setRenewing] = useState(false);
  // `?plan=1` (the "manage plan" shortcut on the businesses list) opens the
  // plan dialog straight away
  const searchParams = useSearchParams();
  const [changingPlan, setChangingPlan] = useState(
    () => searchParams.get("plan") === "1",
  );
  const [savingPlanChange, setSavingPlanChange] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const subscriptionsQueryKey = ["admin", "subscriptions", business.id];
  const { data: subscriptions = [] } = useQuery({
    queryKey: subscriptionsQueryKey,
    queryFn: () => getBusinessSubscriptions(business.id),
  });
  // the one subscription in force is the only `active` one — an admin's
  // latest change ends the rest — so fall back to the newest row only when
  // the business has none running (e.g. everything expired)
  const currentSubscription =
    subscriptions.find((subscription) => subscription.status === "active") ??
    subscriptions[0];

  // where the subscription stands comes from the backend's current
  // subscription, never from a date inferred on this side
  const summary = business.subscription ?? null;
  const { state, days } = subscriptionState(business);
  const STATE_TONE: Record<SubscriptionState, AdminTone> = {
    none: "neutral",
    active: "success",
    expiring: "warning",
    expired: "danger",
  };
  const storefront = `/${business.slug}/menu`;

  const toggleAccount = async () => {
    const next = !enabled;
    setSavingStatus(true);
    try {
      const result = await updateAdminBusinessStatus(
        business.id,
        next ? "active" : "inactive",
      );
      setEnabled(next);
      toast.success(
        result?.message ??
          (next ? t.admin.accountEnabled : t.admin.accountDisabled),
      );
      setConfirmToggle(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setSavingStatus(false);
    }
  };

  const confirmRenew = async () => {
    if (!currentSubscription) return;
    setRenewing(true);
    try {
      const result = await renewSubscription(currentSubscription.id);
      toast.success(result?.message ?? t.admin.renewDone);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: subscriptionsQueryKey }),
        queryClient.invalidateQueries({ queryKey: ["admin", "subscriptions"] }),
      ]);
      router.refresh();
      setConfirmingRenew(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setRenewing(false);
    }
  };

  const confirmChangePlan = async (input: {
    planId: string;
    durationType: "monthly" | "custom" | "yearly";
    durationMonths?: number;
    endDate?: string;
  }) => {
    setSavingPlanChange(true);
    try {
      const request = await createSubscriptionRequest({
        businessId: business.id,
        planId: input.planId,
      });
      const result = await updateSubscriptionRequestStatus(
        request.id,
        "approved",
        input,
      );
      toast.success(
        (result as { message?: string })?.message ?? t.admin.planChanged,
      );
      // the accepted change ends the business's other subscriptions, so
      // every subscription list (this business's and the admin-wide ones)
      // and the business record itself are stale now
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: subscriptionsQueryKey }),
        queryClient.invalidateQueries({ queryKey: ["admin", "subscriptions"] }),
      ]);
      router.refresh();
      setChangingPlan(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setSavingPlanChange(false);
    }
  };

  const confirmDeleteBusiness = async () => {
    setDeleting(true);
    try {
      const result = await deleteAdminBusiness(business.id);
      toast.success(result?.message ?? t.admin.accountDeleted);
      router.push(`/${lang}/admin/${kind === "restaurant" ? "restaurants" : "stores"}`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={t.admin.businessDetails}
        action={
          <Button
            variant="outline"
            className={ADMIN_BUTTON}
            render={<Link href={storefront} target="_blank" />}
          >
            <ExternalLink className="size-4" />
            {t.admin.openStorefront}
          </Button>
        }
      />

      <AdminCard padding="lg">
        <div className="flex flex-wrap items-center gap-4">
          <SafeImage
            unoptimized
            src={business.logoUrl}
            alt=""
            width={72}
            height={72}
            className="size-16 shrink-0 rounded-2xl border border-border/60 object-cover"
          />
          <div className="min-w-0 flex-1">
            <h2 className="font-heading text-xl font-bold">
              {business.name[lang]}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <MapPin className="size-4" />
                {governorateName}
                {lang === "ar" ? "، " : ", "}
                {regionName}
              </span>
              <span className="flex items-center gap-1.5">
                <Phone className="size-4" />
                <span dir="ltr">{business.phone}</span>
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AdminStatusBadge tone={enabled ? "success" : "danger"} icon={Power}>
              {enabled ? t.admin.statusActive : t.admin.statusBanned}
            </AdminStatusBadge>
            {business.agent && (
              <AdminStatusBadge tone="primary">
                {fmt(t.admin.activatedViaAgent, { name: business.agent.name })}
              </AdminStatusBadge>
            )}
          </div>
        </div>

        {business.description[lang] && (
          <p className="mt-4 border-t border-border/60 pt-4 text-sm leading-relaxed text-muted-foreground">
            {business.description[lang]}
          </p>
        )}
      </AdminCard>

      <AdminCard padding="lg" className="space-y-5">
        <AdminCardHeader
          icon={Wallet}
          title={t.admin.currentSubscription}
          action={
            <AdminStatusBadge tone={STATE_TONE[state]} icon={CalendarClock}>
              {state === "none"
                ? t.admin.noSubscription
                : state === "expired"
                  ? fmt(t.agent.daysOverdue, { days: Math.abs(days ?? 0) })
                  : fmt(t.agent.daysLeft, { days: days ?? 0 })}
            </AdminStatusBadge>
          }
        />

        {summary ? (
          <AdminInfoGrid>
            <AdminInfoItem icon={Wallet} label={t.admin.infoPlan}>
              {summary.planName || t.dashboard.defaultPlanName}
              <span className="ms-1.5 text-xs font-medium text-muted-foreground">
                {summary.billingCycle === "yearly"
                  ? t.admin.billingYearly
                  : t.admin.billingMonthly}
              </span>
            </AdminInfoItem>
            <AdminInfoItem icon={CalendarDays} label={t.admin.infoStart}>
              <span dir="ltr">{formatDate(summary.startDate)}</span>
            </AdminInfoItem>
            <AdminInfoItem icon={CalendarClock} label={t.admin.infoEnd}>
              <span dir="ltr">{formatDate(summary.endDate)}</span>
            </AdminInfoItem>
            <AdminInfoItem icon={Wallet} label={t.admin.infoPaid}>
              {summary.payment?.isFree || summary.amountPaid === 0 ? (
                t.admin.freePlan
              ) : (
                <Price
                  amount={summary.amountPaid}
                  currency={summary.currency}
                  lang={lang}
                />
              )}
            </AdminInfoItem>
          </AdminInfoGrid>
        ) : (
          <p className="rounded-xl bg-surface-container-low px-4 py-3 text-sm text-muted-foreground">
            {t.admin.noSubscription}
          </p>
        )}

        <AdminCardActions>
          <Button
            className={ADMIN_BUTTON}
            onClick={() => setChangingPlan(true)}
          >
            <Wallet className="size-4" />
            {t.admin.upgradePlan}
          </Button>
          <Button
            variant="outline"
            className={ADMIN_BUTTON}
            onClick={() => setConfirmingRenew(true)}
            disabled={state !== "expired" || !currentSubscription}
          >
            <RefreshCw className="size-4" />
            {t.admin.renewSubscription}
          </Button>
          {state !== "expired" && state !== "none" && (
            <p className="basis-full text-xs text-muted-foreground">
              {t.admin.renewNotAllowedHint}
            </p>
          )}
        </AdminCardActions>
      </AdminCard>

      {subscriptions.length > 0 && (
        <AdminCard padding="lg" className="space-y-4">
          <AdminCardHeader
            icon={CalendarDays}
            title={t.admin.subscriptionHistory}
          />
          <ul className="space-y-2.5">
            {subscriptions.map((subscription) => {
              const tone: AdminTone =
                subscription.status === "active"
                  ? "success"
                  : subscription.status === "expired"
                    ? "danger"
                    : "neutral";
              const label =
                subscription.status === "active"
                  ? t.admin.statusActive
                  : subscription.status === "expired"
                    ? t.admin.statusExpired
                    : subscription.status === "pending"
                      ? t.admin.statusPending
                      : t.admin.subscriptionCancelled;
              const payment = subscription.payment;
              return (
                <li
                  key={subscription.id}
                  className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-surface-container-low px-4 py-3 text-sm"
                >
                  <span className="min-w-0 flex-1 font-semibold">
                    {subscription.plan?.name ?? t.dashboard.defaultPlanName}
                  </span>
                  <span
                    dir="ltr"
                    className="flex items-center gap-1.5 text-muted-foreground"
                  >
                    {formatDate(subscription.startDate)}
                    <span aria-hidden>→</span>
                    {formatDate(subscription.endDate)}
                  </span>
                  {payment && (
                    <span className="font-semibold">
                      {payment.isFree ? (
                        t.admin.freePlan
                      ) : (
                        <Price
                          amount={payment.amount}
                          currency={payment.currency}
                          lang={lang}
                        />
                      )}
                    </span>
                  )}
                  <AdminStatusBadge tone={tone}>{label}</AdminStatusBadge>
                </li>
              );
            })}
          </ul>
        </AdminCard>
      )}

      <AdminCard padding="lg" className="space-y-4">
        <AdminCardHeader
          icon={MessageCircle}
          title={t.dashboard.whatsappOrders}
        />
        <p className="flex items-baseline gap-2">
          <span className="text-3xl font-bold text-primary">
            {(business.whatsappOrdersCount ?? 0).toLocaleString("en-US")}
          </span>
          <span className="text-sm text-muted-foreground">
            {t.admin.whatsappOrdersCountLabel}
          </span>
        </p>
      </AdminCard>

      <AdminCard padding="lg" className="space-y-4">
        <AdminCardHeader icon={Power} title={t.admin.accountSection} />
        <a
          href={`tel:${business.phone.replace(/\s/g, "")}`}
          className="flex w-fit items-center gap-2.5 text-base font-semibold transition-colors hover:text-primary"
        >
          <AdminIconTile icon={Phone} size="sm" />
          <span dir="ltr">{business.phone}</span>
        </a>
        <AdminCardActions>
          <Button
            variant={enabled ? "outline" : "default"}
            className={cn(
              ADMIN_BUTTON,
              enabled &&
                "border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive",
            )}
            onClick={() => setConfirmToggle(true)}
            disabled={savingStatus}
          >
            {savingStatus ? (
              <Spinner size="xs" tone="current" />
            ) : (
              <Power className="size-4" />
            )}
            {enabled ? t.admin.disableAccount : t.admin.enableAccount}
          </Button>
          <Button
            variant="outline"
            className={cn(
              ADMIN_BUTTON,
              "border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive",
            )}
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash2 className="size-4" />
            {t.admin.deleteAccount}
          </Button>
        </AdminCardActions>
      </AdminCard>

      <AlertDialog
        open={confirmToggle}
        onOpenChange={(open) => !open && !savingStatus && setConfirmToggle(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {fmt(enabled ? t.admin.confirmDisable : t.admin.confirmEnable, {
                name: business.name[lang],
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {enabled ? t.admin.confirmDisableBody : t.admin.confirmEnableBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={savingStatus}
              onClick={() => setConfirmToggle(false)}
            >
              {t.common.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant={enabled ? "destructive" : "default"}
              loading={savingStatus}
              onClick={() => void toggleAccount()}
            >
              {enabled ? t.admin.disableAccount : t.admin.enableAccount}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmingDelete}
        onOpenChange={(open) => !open && !deleting && setConfirmingDelete(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {fmt(t.admin.confirmDeleteTitle, { name: business.name[lang] })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {fmt(t.admin.confirmDeleteBody, { name: business.name[lang] })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={deleting}
              onClick={() => setConfirmingDelete(false)}
            >
              {t.common.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              loading={deleting}
              onClick={() => void confirmDeleteBusiness()}
            >
              {t.admin.deleteAccount}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmingRenew}
        onOpenChange={(open) => !open && !renewing && setConfirmingRenew(open)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {fmt(t.admin.confirmRenewTitle, { name: business.name[lang] })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {fmt(t.admin.confirmRenewBody, { name: business.name[lang] })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={renewing}
              onClick={() => setConfirmingRenew(false)}
            >
              {t.common.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              loading={renewing}
              onClick={() => void confirmRenew()}
            >
              {t.admin.renewSubscription}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SubscriptionApprovalDialog
        open={changingPlan}
        onOpenChange={setChangingPlan}
        subjectName={business.name[lang]}
        dialogTitle={fmt(t.admin.upgradePlanDialogTitle, { name: business.name[lang] })}
        confirmTitle={t.admin.confirmUpgradePlanTitle}
        confirmBody={`${t.admin.confirmUpgradePlanBody} ${t.admin.changePlanSupersedes}`}
        initialPlanId={currentSubscription?.planId}
        loading={savingPlanChange}
        onConfirm={(input) => void confirmChangePlan(input)}
      />
    </div>
  );
}
