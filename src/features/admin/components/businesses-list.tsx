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
  ExternalLink,
  Eye,
  MapPin,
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
import { Badge } from "@/components/ui/badge";
import { Pagination } from "@/components/shared/pagination";
import { AdminFilterBar } from "@/features/admin/components/admin-filter-bar";
import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { RowActions, type RowAction } from "@/components/shared/row-actions";
import { AdminSelect } from "@/features/admin/components/admin-select";
import { AdminViewToggle } from "@/features/admin/components/admin-view-toggle";
import {
  deleteAdminBusiness,
  getAdminRestaurants,
  getAdminStores,
  updateAdminBusinessStatus,
  type AdminPaginatedResult,
} from "@/features/admin/services";
import { daysUntil } from "@/features/notifications/services";
import { fmt, useI18n } from "@/i18n/client";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/query-keys";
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
  };
  const queryKey =
    kind === "restaurant"
      ? queryKeys.admin.restaurants(listQuery)
      : queryKeys.admin.stores(listQuery);
  const isInitial = page === 1 && !listQuery.q && !listQuery.governorateId && !listQuery.regionId;
  const { data } = useQuery({
    queryKey,
    queryFn: () => fetchPage(listQuery),
    initialData: isInitial ? initialData : undefined,
  });

  const hasFilters =
    query.trim() !== "" || governorateId !== ALL || regionId !== ALL;

  const clear = () => {
    setQuery("");
    setGovernorateId(ALL);
    setRegionId(ALL);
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

  // regions narrow to the picked governorate
  const regionChoices = useMemo(
    () =>
      regions.filter(
        (r) => governorateId === ALL || r.governorateId === governorateId,
      ),
    [regions, governorateId],
  );

  // sorted by urgency within the current page only — the server doesn't take
  // a `sort` param yet, so this can't reach across pages the way the old
  // full-list client sort could
  const rows = (data?.items ?? [])
    .map((business) => ({ business, days: daysUntil(business.planExpiresAt) }))
    .sort((a, b) => a.days - b.days);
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
      render: (
        <Link
          href={`/${business.slug}/menu`}
          target="_blank"
        />
      ),
    },
    {
      label: t.admin.renewSubscription,
      icon: RefreshCw,
      onSelect: () => toast.success(t.admin.renewDone),
    },
    {
      label: t.admin.changePlan,
      icon: Wallet,
      render: <Link href={`${base}/${adminBusinessBase}/${business.id}`} />,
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

  const expiry = (days: number) => {
    const expired = days < 0;
    const soon = !expired && days <= 30;
    return (
      <span
        className={cn(
          "flex items-center gap-1.5 text-xs font-semibold",
          expired
            ? "text-destructive"
            : soon
              ? "text-zest-soft-foreground"
              : "text-muted-foreground",
        )}
      >
        <CalendarClock className="size-3.5 shrink-0" />
        {expired
          ? fmt(t.agent.daysOverdue, { days: Math.abs(days) })
          : fmt(t.agent.daysLeft, { days })}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title={kind === "restaurant" ? t.admin.restaurants : t.admin.stores}
        count={total}
        action={<AdminViewToggle view={view} onChange={setView} />}
      />

      <AdminFilterBar
        query={query}
        onQueryChange={onQueryChange}
        placeholder={t.admin.searchBusinesses}
        hasFilters={hasFilters}
        onClear={clear}
      >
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

      <p
        className="text-sm font-semibold text-muted-foreground"
        aria-live="polite"
      >
        {total}
      </p>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-14 text-center text-sm text-muted-foreground">
          {t.admin.noResults}
        </p>
      ) : view === "grid" ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {rows.map(({ business, days }) => (
            <li
              key={business.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card transition-colors duration-200 hover:border-primary/35"
            >
              {/* a fixed band rather than a 16/9 ratio: at four columns the
                  ratio grew the card with the viewport, and the console is a
                  directory to scan, not a gallery to browse */}
              <div className="relative h-28">
                <Link
                  href={`${base}/${adminBusinessBase}/${business.id}`}
                  className="absolute inset-0"
                  aria-label={business.name[lang]}
                >
                  <SafeImage
                    // only the logo fallback is exempt from compression —
                    // a real cover photo still goes through the optimizer
                    unoptimized={!business.coverImages[0]}
                    src={business.coverImages[0] ?? business.logoUrl}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 100vw, 25vw"
                    className="object-cover"
                  />
                </Link>

                {/* on the photo, not under it: the menu is a per-card control
                    and the corner is where a card's own affordances live. Glass
                    rather than solid so it sits on any cover without becoming a
                    second focal point. */}
                <div className="absolute end-2 top-2">
                  <RowActions
                    actions={actionsFor(business)}
                    triggerClassName="size-7 bg-white/80 text-foreground backdrop-blur hover:bg-white dark:bg-black/55 dark:text-white dark:hover:bg-black/75"
                  />
                </div>
              </div>

              {/* the mark sits in the content row rather than absolutely on the
                  cover, so the name can sit beside it instead of below — which
                  is what keeps the white half of the card short. -mt-1 lifts
                  just its top edge over the photo. */}
              <div className="flex flex-1 items-start gap-2 px-2.5 pt-1.5 pb-2.5">
                <SafeImage
                  unoptimized
                  src={business.logoUrl}
                  alt=""
                  width={40}
                  height={40}
                  className="relative -mt-5 size-10 shrink-0 rounded-lg border-2 border-card object-cover"
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`${base}/${adminBusinessBase}/${business.id}`}
                    className="block truncate text-sm font-bold group-hover:text-primary"
                  >
                    {business.name[lang]}
                  </Link>
                  {/* both halves carry an icon, so the pair reads as one line
                      of metadata rather than a label and a stray badge */}
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex min-w-0 items-center gap-1">
                      <MapPin className="size-3 shrink-0" />
                      <span className="truncate">
                        {governorateName(business.governorateId)}
                      </span>
                    </span>
                    <span aria-hidden className="text-border">
                      •
                    </span>
                    {expiry(days)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="space-y-2.5">
          {rows.map(({ business, days }) => (
            <li
              key={business.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/60 bg-card p-3.5"
            >
              <SafeImage
                unoptimized
                src={business.logoUrl}
                alt=""
                width={48}
                height={48}
                className="size-12 shrink-0 rounded-xl object-cover"
              />

              <div className="min-w-0 flex-1">
                <Link
                  href={`${base}/${adminBusinessBase}/${business.id}`}
                  className="block truncate text-sm font-bold hover:text-primary"
                >
                  {business.name[lang]}
                </Link>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {governorateName(business.governorateId)}
                </p>
              </div>

              <div className="shrink-0">{expiry(days)}</div>

              <Badge
                className={cn(
                  "shrink-0",
                  days < 0
                    ? "bg-destructive/10 text-destructive"
                    : "bg-success/10 text-success",
                )}
              >
                {days < 0 ? t.admin.statusExpired : t.admin.statusActive}
              </Badge>

              <RowActions actions={actionsFor(business)} />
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
