"use client";

import { NotificationsList } from "@/features/notifications/components/notifications-list";
import { useNotificationsFeed } from "@/features/notifications/lib/use-notifications-feed";
import { useI18n } from "@/i18n/client";

/** A customer's own notices — account status changes, anything the backend
 * routes to a plain user account. */
export function CustomerNotifications() {
  const { t } = useI18n();
  const feed = useNotificationsFeed();

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <h1 className="text-display text-2xl md:text-3xl">
        {t.notifications.title}
      </h1>
      <NotificationsList feed={feed} />
    </div>
  );
}
