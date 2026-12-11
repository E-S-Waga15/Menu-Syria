"use client";

import { SafeImage } from "@/components/shared/safe-image";
import Link from "next/link";
import { useMemo, useState } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import {
  useFilterParam,
  usePageParam,
  useSearchParam,
} from "@/lib/url-state";

import {
  CalendarClock,
  CalendarDays,
  ExternalLink,
  Eye,
  MapPin,
  Power,
  Store,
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
import { Pagination } from "@/components/shared/pagination";
import { Price } from "@/components/shared/price";
import { AdminFilterBar } from "@/features/admin/components/admin-filter-bar";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import {
  ADMIN_BUTTON,
  AdminCard,
  AdminCardActions,
  AdminEmptyState,
  AdminInfoGrid,
  AdminInfoItem,
  AdminStatusBadge,
  type AdminTone,
} from "@/features/admin/components/admin-ui";
import { RowActions, type RowAction } from "@/components/shared/row-actions";
import { AdminSelect } from "@/features/admin/components/admin-select";
import { AdminViewToggle } from "@/features/admin/components/admin-view-toggle";
import {
  subscriptionState,
  type SubscriptionState,
} from "@/features/admin/lib/business-subscription";
import {
  deleteAdminBusiness,
  getAdminRestaurants,
  getAdminStores,
  updateAdminBusinessStatus,
  type AdminPaginatedResult,
} from "@/features/admin/services";
import { fmt, useI18n } from "@/i18n/client";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
import { formatDate } from "@/lib/date";
import {
  governorateIdFromSlug,
  governorateSlugFromId,
  regionIdFromSlug,
  regionSlugFromId,
} from "@/lib/location-slug";
import { toast } from "@/lib/toast";
import type { Business, Governorate, Region } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui-store";

const ALL = "all";

/**
 * Restaurants and stores share this list: the console asks the same things of
 * both — where are they, is the subscription alive, open it — so the page is
 * parameterised by `kind` rather than forked into two near-identical files.
 *
 * Search/filters/page live in the URL and drive a real server-paginated
 * fetch (see `getAdminRestaurants`/`getAdminStores`) — the SSR page passes
 * the first page down as `initialData` so there's no loading flash on first
 * paint, and every filter change after that refetches from the server
 * instead of slicing a full client-held array.
 */
export function AdminBusinessesList({
  initialData,
  governorates,
  regions,
  kind,
}: {
  initialData: AdminPaginatedResult<Business>;
  governorates: Governorate[];
  regions: Region[];
  kind: "restaurant" | "store";
}) {
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const view = useUiStore((s) => s.adminListView);
  const setView = useUiStore((s) => s.setAdminListView);

  const [query, setQuery] = useSearchParam("q");
  // the URL carries a readable slug ("gov=rif-dimashq"), not the raw id —
  // every call below still uses the real id, resolved against the loaded list
  const [govSlug, setGovSlug] = useFilterParam("gov");
  const [regionSlug, setRegionSlug] = useFilterParam("region");
  const governorateId =
    govSlug === ALL ? ALL : governorateIdFromSlug(govSlug, governorates) || ALL;
  const regionId = regionSlug === ALL ? ALL : regionIdFromSlug(regionSlug, regions) || ALL;
  const setGovernorateId = (id: string) =>
    setGovSlug(id === ALL ? ALL : governorateSlugFromId(id, governorates, lang) || ALL);
  const setRegionId = (id: string) =>
    setRegionSlug(id === ALL ? ALL : regionSlugFromId(id, regions, lang) || ALL);
  const [statusParam, setStatusParam] = useFilterParam("status");
  const [subParam, setSubParam] = useFilterParam("sub");
  const accountStatus: "active" | "inactive" | typeof ALL =
    statusParam === "active"
      ? "active"
      : statusParam === "inactive"
        ? "inactive"
        : ALL;
  const subscriptionFilter: "active" | "expiring" | "expired" | typeof ALL =
    subParam === "active"
      ? "active"
      : subParam === "expiring"
        ? "expiring"
        : subParam === "expired"
          ? "expired"
          : ALL;
  const [pendingToggle, setPendingToggle] = useState<Business | null>(null);
  const [isTogglingAccount, setIsTogglingAccount] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Business | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [page, setPage] = usePageParam();

  const base = `/${lang}/admin`;
  const adminBusinessBase = kind === "restaurant" ? "restaurants" : "stores";
  const fetchPage = kind === "restaurant" ? getAdminRestaurants : getAdminStores;

  const listQuery = {
    page,
    q: query.trim() || undefined,
    governorateId: governorateId === ALL ? undefined : governorateId,
    regionId: regionId === ALL ? undefined : regionId,
    status: accountStatus === ALL ? undefined : accountStatus,
    subscription: subscriptionFilter === ALL ? undefined : subscriptionFilter,
  };
  const queryKey =
    kind === "restaurant"
      ? queryKeys.admin.restaurants(listQuery)
      : queryKeys.admin.stores(listQuery);
  const isInitial =
    page === 1 &&
    !listQuery.q &&
    !listQuery.governorateId &&
    !listQuery.regionId &&
    !listQuery.status &&
    !listQuery.subscription;
  const { data } = useQuery({
    queryKey,
    queryFn: () => fetchPage(listQuery),
    initialData: isInitial ? initialData : undefined,
  });

  const hasFilters =
    query.trim() !== "" ||
    governorateId !== ALL ||
    regionId !== ALL ||
    accountStatus !== ALL ||
    subscriptionFilter !== ALL;

  const clear = () => {
    setQuery("");
    setGovernorateId(ALL);
    setRegionId(ALL);
    setStatusParam(ALL);
    setSubParam(ALL);
    setPage(1);
  };

  /** any filter change starts back at page 1 — a narrowed result set that
   * keeps the old page number could land past the new last page */
  const onQueryChange = (value: string) => {
    setQuery(value);
    setPage(1);
  };
  const onGovernorateChange = (value: string) => {
    setGovernorateId(value);
    setRegionId(ALL);
    setPage(1);
  };
  const onRegionChange = (value: string) => {
    setRegionId(value);
    setPage(1);
  };
  const onStatusChange = (value: string) => {
    setStatusParam(value);
    setPage(1);
  };
  const onSubscriptionChange = (value: string) => {
    setSubParam(value);
    setPage(1);
  };

  // regions narrow to the picked governorate
  const regionChoices = useMemo(
    () =>
      regions.filter(
        (r) => governorateId === ALL || r.governorateId === governorateId,
      ),
    [regions, governorateId],
  );

  const rows = data?.items ?? [];
  const totalPages = data?.meta.totalPages ?? 1;
  const total = data?.meta.total ?? 0;

  const refetch = () =>
    void queryClient.invalidateQueries({ queryKey: ["admin", adminBusinessBase] });

  const governorateName = (id: string) =>
    governorates.find((g) => g.id === id)?.name[lang] ?? "";

  const confirmToggleAccount = async () => {
    if (!pendingToggle) return;
    const business = pendingToggle;
    const nextStatus = business.status === "active" ? "inactive" : "active";
    setIsTogglingAccount(true);
    try {
      const result = await updateAdminBusinessStatus(business.id, nextStatus);
      refetch();
      toast.success(
        result?.message ??
          (nextStatus === "active"
            ? t.admin.accountEnabled
            : t.admin.accountDisabled),
      );
      setPendingToggle(null);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setIsTogglingAccount(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const business = pendingDelete;
    setIsDeleting(true);
    try {
      const result = await deleteAdminBusiness(business.id);
      refetch();
      toast.success(result?.message ?? t.admin.accountDeleted);
      setPendingDelete(null);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);
    } finally {
      setIsDeleting(false);
    }
  };

  const actionsFor = (business: Business): RowAction[] => [
    {
      label: t.admin.viewProfile,
      icon: Eye,
      render: <Link href={`${base}/${adminBusinessBase}/${business.id}`} />,
    },
    {
      label: t.admin.openStorefront,
      icon: ExternalLink,
      render: <Link href={`/${business.slug}/menu`} target="_blank" />,
    },
    {
      label: t.admin.changePlan,
      icon: Wallet,
      render: (
        <Link href={`${base}/${adminBusinessBase}/${business.id}?plan=1`} />
      ),
    },
    {
      label:
        business.status === "active"
          ? t.admin.disableAccount
          : t.admin.enableAccount,
      icon: Power,
      onSelect: () => setPendingToggle(business),
      danger: business.status === "active",
    },
    {
      label: t.admin.deleteAccount,
      icon: Trash2,
      onSelect: () => setPendingDelete(business),
      danger: true,
    },
  ];

  const STATE_TONE: Record<SubscriptionState, AdminTone> = {
    none: "neutral",
    active: "success",
    expiring: "warning",
    expired: "danger",
  };

  /** the badges every business shows: where the subscription stands (with
   * the days left) and — only when it is switched off — the account state */
  const statusBadges = (business: Business) => {
    const { state, days } = subscriptionState(business);
    return (
      <>
        {business.status !== "active" && (
          <AdminStatusBadge tone="danger" icon={Power}>
            {t.admin.statusBanned}
          </AdminStatusBadge>
        )}
        <AdminStatusBadge tone={STATE_TONE[state]} icon={CalendarClock}>
          {state === "active" || state === "expiring"
            ? fmt(t.agent.daysLeft, { days: days ?? 0 })
            : state === "expired"
              ? fmt(t.agent.daysOverdue, { days: Math.abs(days ?? 0) })
              : t.admin.noSubscription}
        </AdminStatusBadge>
      </>
    );
  };

  const cycleLabel = (cycle: "monthly" | "yearly") =>
    cycle === "yearly" ? t.admin.billingYearly : t.admin.billingMonthly;

  const subscriptionItems = (business: Business) => {
    const subscription = business.subscription;
    if (!subscription) {
      return (
        <AdminInfoItem
          icon={Wallet}
          label={t.admin.infoPlan}
          className="sm:col-span-2 lg:col-span-4"
        >
          {t.admin.noSubscription}
        </AdminInfoItem>
      );
    }
    const free = subscription.payment?.isFree ?? subscription.amountPaid === 0;
    return (
      <>
        <AdminInfoItem icon={Wallet} label={t.admin.infoPlan}>
          {subscription.planName || "—"}
          <span className="ms-1.5 text-xs font-medium text-muted-foreground">
            {cycleLabel(subscription.billingCycle)}
          </span>
        </AdminInfoItem>
        <AdminInfoItem icon={CalendarDays} label={t.admin.infoStart}>
          <span dir="ltr">{formatDate(subscription.startDate)}</span>
        </AdminInfoItem>
        <AdminInfoItem icon={CalendarClock} label={t.admin.infoEnd}>
          <span dir="ltr">{formatDate(subscription.endDate)}</span>
        </AdminInfoItem>
        <AdminInfoItem icon={Wallet} label={t.admin.infoPaid}>
          {free ? (
            t.admin.freePlan
          ) : (
            <Price
              amount={subscription.amountPaid}
              currency={subscription.currency}
              lang={lang}
            />
          )}
        </AdminInfoItem>
      </>
    );
  };

  const segments: { value: string; label: string }[] = [
    { value: ALL, label: t.admin.subFilterAll },
    { value: "active", label: t.admin.subFilterActive },
    { value: "expiring", label: t.admin.subFilterExpiring },
    { value: "expired", label: t.admin.subFilterExpired },
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={kind === "restaurant" ? t.admin.restaurants : t.admin.stores}
        count={total}
        action={<AdminViewToggle view={view} onChange={setView} />}
      />

      <div
        role="tablist"
        aria-label={t.admin.subscriptionSection}
        className="flex flex-wrap gap-2"
      >
        {segments.map((segment) => {
          const selected = subscriptionFilter === segment.value;
          return (
            <button
              key={segment.value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onSubscriptionChange(segment.value)}
              className={cn(
                "h-9 rounded-full border px-4 text-sm font-semibold transition-colors",
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border/70 bg-card text-muted-foreground hover:bg-accent/40 hover:text-foreground",
              )}
            >
              {segment.label}
            </button>
          );
        })}
      </div>

      <AdminFilterBar
        query={query}
        onQueryChange={onQueryChange}
        placeholder={t.admin.searchBusinesses}
        hasFilters={hasFilters}
        onClear={clear}
      >
        <AdminSelect
          value={accountStatus}
          onChange={onStatusChange}
          label={t.admin.filterByStatus}
          items={{
            [ALL]: t.admin.allStatuses,
            active: t.admin.statusActive,
            inactive: t.admin.statusBanned,
          }}
        />
        <AdminSelect
          value={governorateId}
          onChange={onGovernorateChange}
          label={t.admin.filterByGovernorate}
          items={{
            [ALL]: t.agentsPage.allGovernorates,
            ...Object.fromEntries(
              governorates.map((g) => [g.id, g.name[lang]]),
            ),
          }}
        />
        <AdminSelect
          value={regionId}
          onChange={onRegionChange}
          label={t.admin.filterByRegion}
          items={{
            [ALL]: t.admin.allRegions,
            ...Object.fromEntries(
              regionChoices.map((r) => [r.id, r.name[lang]]),
            ),
          }}
        />
      </AdminFilterBar>

      {rows.length === 0 ? (
        <AdminEmptyState icon={Store} title={t.admin.noResults} />
      ) : view === "grid" ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((business) => (
            <li key={business.id}>
              <AdminCard padding="sm" className="flex h-full flex-col gap-3">
                <div className="flex items-start gap-3">
                  <SafeImage
                    unoptimized
                    src={business.logoUrl}
                    alt=""
                    width={48}
                    height={48}
                    className="size-12 shrink-0 rounded-xl border border-border/60 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`${base}/${adminBusinessBase}/${business.id}`}
                      className="block truncate text-sm font-bold hover:text-primary"
                    >
                      {business.name[lang]}
                    </Link>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                      <MapPin className="size-3 shrink-0" />
                      <span className="truncate">
                        {governorateName(business.governorateId)}
                      </span>
                    </p>
                  </div>
                  <RowActions actions={actionsFor(business)} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {statusBadges(business)}
                </div>
                <AdminInfoGrid className="sm:grid-cols-2 lg:grid-cols-2">
                  {subscriptionItems(business)}
                </AdminInfoGrid>
              </AdminCard>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="space-y-3">
          {rows.map((business) => (
            <li key={business.id}>
              <AdminCard className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <SafeImage
                    unoptimized
                    src={business.logoUrl}
                    alt=""
                    width={48}
                    height={48}
                    className="size-12 shrink-0 rounded-xl border border-border/60 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`${base}/${adminBusinessBase}/${business.id}`}
                      className="block truncate text-base font-bold hover:text-primary"
                    >
                      {business.name[lang]}
                    </Link>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="size-3 shrink-0" />
                      {governorateName(business.governorateId)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {statusBadges(business)}
                  </div>
                </div>

                <AdminInfoGrid>{subscriptionItems(business)}</AdminInfoGrid>

                <AdminCardActions>
                  <Button
                    variant="outline"
                    className={ADMIN_BUTTON}
                    render={
                      <Link href={`${base}/${adminBusinessBase}/${business.id}`} />
                    }
                  >
                    <Eye className="size-4" />
                    {t.admin.viewProfile}
                  </Button>
                  <Button
                    className={ADMIN_BUTTON}
                    render={
                      <Link
                        href={`${base}/${adminBusinessBase}/${business.id}?plan=1`}
                      />
                    }
                  >
                    <Wallet className="size-4" />
                    {t.admin.manageSubscription}
                  </Button>
                  <span className="ms-auto">
                    <RowActions actions={actionsFor(business)} />
                  </span>
                </AdminCardActions>
              </AdminCard>
            </li>
          ))}
        </ul>
      )}

      <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />

      <AlertDialog
        open={pendingToggle !== null}
        onOpenChange={(open) => !open && setPendingToggle(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {fmt(
                pendingToggle?.status === "active"
                  ? t.admin.confirmDisable
                  : t.admin.confirmEnable,
                { name: pendingToggle?.name[lang] ?? "" },
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingToggle?.status === "active"
                ? t.admin.confirmDisableBody
                : t.admin.confirmEnableBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingToggle(null)}>
              {t.common.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant={pendingToggle?.status === "active" ? "destructive" : "default"}
              loading={isTogglingAccount}
              onClick={() => void confirmToggleAccount()}
            >
              {pendingToggle?.status === "active"
                ? t.admin.disableAccount
                : t.admin.enableAccount}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && !isDeleting && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {fmt(t.admin.confirmDeleteTitle, {
                name: pendingDelete?.name[lang] ?? "",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {fmt(t.admin.confirmDeleteBody, {
                name: pendingDelete?.name[lang] ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isDeleting}
              onClick={() => setPendingDelete(null)}
            >
              {t.common.cancel}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              loading={isDeleting}
              onClick={() => void confirmDelete()}
            >
              {t.admin.deleteAccount}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
