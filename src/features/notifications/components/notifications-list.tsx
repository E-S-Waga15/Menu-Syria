"use client";

import Link from "next/link";
import { useState } from "react";

import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  ChefHat,
  FileText,
  HandCoins,
  RefreshCw,
  ShieldBan,
  UserCheck,
  UserPlus,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/shared/loading-spinner";
import { RelativeTime } from "@/features/notifications/components/relative-time";
import { notificationHref } from "@/features/notifications/lib/href";
import { enablePushNotifications } from "@/features/notifications/lib/push";
import type { useNotificationsFeed } from "@/features/notifications/lib/use-notifications-feed";
import { useI18n } from "@/i18n/client";
import { fmt } from "@/i18n/fmt";
import { ApiError } from "@/lib/api/client";
import { toast } from "@/lib/toast";
import type { NotificationType } from "@/lib/types";
import { cn } from "@/lib/utils";

const TYPE_ICON: Record<NotificationType, typeof Bell> = {
  new_user_registered: UserPlus,
  new_registration_request: FileText,
  new_subscription_request: Wallet,
  agent_referral_used: UserCheck,
  agent_dues_settled: HandCoins,
  subscription_activated: CheckCheck,
  subscription_renewed: RefreshCw,
  subscription_expiring: CalendarClock,
  subscription_expired: AlertTriangle,
  account_disabled: ShieldBan,
  new_order: UtensilsCrossed,
  order_status_changed: ChefHat,
};

const URGENT_TYPES: NotificationType[] = [
  "subscription_expired",
  "account_disabled",
  "new_order",
];

export type NotificationsFeed = ReturnType<typeof useNotificationsFeed>;

/**
 * The notice list, shared by every dashboard and by customers. State (pages,
 * filter, mutations) comes from `useNotificationsFeed`, so the four role
 * wrappers only supply a header.
 *
 * Unread is carried by a left edge and weight rather than a coloured row: the
 * list is read top to bottom, and tinting whole rows made the urgent ones
 * compete with the merely unread.
 */
export function NotificationsList({ feed }: { feed: NotificationsFeed }) {
  const { t, lang } = useI18n();
  const {
    notifications,
    total,
    unreadOnly,
    setUnreadOnly,
    isPending,
    isError,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    isLoadMoreError,
    fetchNextPage,
    setRead,
    markAllRead,
    isMarkingAll,
  } = feed;

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    () =>
      typeof window === "undefined" || !("Notification" in window)
        ? "unsupported"
        : Notification.permission,
  );
  const [enabling, setEnabling] = useState(false);

  const hasUnread = notifications.some((n) => !n.isRead);

  const enableBrowserNotifications = async () => {
    setEnabling(true);
    try {
      const granted = await enablePushNotifications();
      setPermission(granted ? "granted" : Notification.permission);
      toast[granted ? "success" : "error"](
        granted ? t.notifications.pushEnabled : t.notifications.pushEnableFailed,
      );
    } finally {
      setEnabling(false);
    }
  };

  const failure = (error: unknown) =>
    toast.error(error instanceof ApiError ? error.message : t.common.saveFailed);

  const toggleRead = async (id: string, isRead: boolean) => {
    setPendingId(id);
    try {
      await setRead(id, isRead);
    } catch (error) {
      failure(error);
    } finally {
      setPendingId(null);
    }
  };

  const markEverythingRead = async () => {
    try {
      await markAllRead();
    } catch (error) {
      failure(error);
    }
  };

  const pushBanner = permission === "default" && (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <BellRing className="size-4 shrink-0 text-primary" />
        {t.notifications.pushPromptBody}
      </p>
      <Button
        size="sm"
        loading={enabling}
        onClick={() => void enableBrowserNotifications()}
      >
        {t.notifications.pushPromptAction}
      </Button>
    </div>
  );

  const filters = (
    <div className="flex items-center gap-1.5">
      {(
        [
          { value: false, label: t.notifications.filterAll },
          { value: true, label: t.notifications.filterUnread },
        ] as const
      ).map((filter) => (
        <button
          key={filter.label}
          type="button"
          onClick={() => setUnreadOnly(filter.value)}
          aria-pressed={unreadOnly === filter.value}
          className={cn(
            "cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors duration-200",
            unreadOnly === filter.value
              ? "bg-primary text-primary-foreground"
              : "bg-surface-container text-foreground/70 hover:bg-surface-container-high",
          )}
        >
          {filter.label}
        </button>
      ))}
    </div>
  );

  if (isPending) {
    return (
      <div className="space-y-4">
        {pushBanner}
        <LoadingSpinner />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-4">
        {pushBanner}
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="font-semibold">{t.notifications.loadFailed}</p>
          <Button className="mt-4" variant="outline" size="sm" onClick={() => void refetch()}>
            {t.notifications.retry}
          </Button>
        </div>
      </div>
    );
  }

  if (notifications.length === 0 && !unreadOnly) {
    return (
      <div className="space-y-4">
        {pushBanner}
        <div className="rounded-2xl border border-dashed border-border p-14 text-center">
          <Bell className="mx-auto size-10 text-muted-foreground/40" />
          <p className="mt-3 font-semibold">{t.notifications.empty}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t.notifications.emptyBody}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pushBanner}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {filters}
        {hasUnread && (
          <Button
            variant="ghost"
            size="sm"
            loading={isMarkingAll}
            onClick={() => void markEverythingRead()}
          >
            <CheckCheck className="size-4" />
            {t.notifications.markAllRead}
          </Button>
        )}
      </div>

      {notifications.length === 0 && (
        <p className="rounded-2xl border border-dashed border-border p-10 text-center text-sm font-semibold text-muted-foreground">
          {t.notifications.empty}
        </p>
      )}

      <ul className="space-y-2.5">
        {notifications.map((notification) => {
          const Icon = TYPE_ICON[notification.type] ?? Bell;
          const read = notification.isRead;
          const urgent = URGENT_TYPES.includes(notification.type);
          const href = notificationHref(notification, lang);
          const pending = pendingId === notification.id;

          const body = (
            <>
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl",
                  urgent
                    ? "bg-destructive/10 text-destructive"
                    : "bg-berry-soft text-berry-soft-foreground",
                )}
              >
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block text-sm",
                    read ? "font-medium text-muted-foreground" : "font-bold",
                  )}
                >
                  {notification.message}
                </span>
                <RelativeTime
                  date={notification.createdAt}
                  className="mt-1 block text-xs font-medium text-muted-foreground"
                />
              </span>
              {!read && (
                <span
                  aria-hidden
                  className="mt-2 size-2 shrink-0 rounded-full bg-primary"
                />
              )}
            </>
          );

          const className = cn(
            "flex w-full items-start gap-3 rounded-2xl border border-border/60 border-s-2 bg-card p-3.5 text-start transition-colors duration-200 hover:border-primary/35",
            pending && "opacity-60",
            read
              ? "border-s-border"
              : urgent
                ? "border-s-destructive"
                : "border-s-primary",
          );

          return (
            <li key={notification.id}>
              {href ? (
                <Link
                  href={href}
                  onClick={() => !read && void toggleRead(notification.id, true)}
                  className={className}
                >
                  {body}
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void toggleRead(notification.id, !read)}
                  className={cn(className, "cursor-pointer")}
                >
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {(hasNextPage || isLoadMoreError) && (
        <div className="flex flex-col items-center gap-2 pt-1">
          <p className="text-xs font-medium text-muted-foreground tabular-nums">
            {fmt(t.notifications.shownOfTotal, {
              shown: String(notifications.length),
              total: String(total),
            })}
          </p>
          {isLoadMoreError && (
            <p className="text-sm font-semibold text-destructive">
              {t.notifications.loadFailed}
            </p>
          )}
          <Button
            variant="outline"
            loading={isFetchingNextPage}
            onClick={fetchNextPage}
          >
            {isLoadMoreError
              ? t.notifications.retry
              : isFetchingNextPage
                ? t.notifications.loadingMore
                : t.notifications.loadMore}
          </Button>
        </div>
      )}
    </div>
  );
}
