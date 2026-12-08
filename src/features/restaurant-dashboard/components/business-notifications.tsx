"use client";

import { NotificationsList } from "@/features/notifications/components/notifications-list";
import { useNotificationsFeed } from "@/features/notifications/lib/use-notifications-feed";
import { useI18n } from "@/i18n/client";

/** An owner's own notices — subscription activated/renewed/expiring/expired,
 * anything the backend routes to their account. */
export function BusinessNotifications() {
  const { t } = useI18n();
  const feed = useNotificationsFeed();

  return (
    <div className="space-y-5">
      <h1 className="font-heading text-xl font-bold">
        {t.notifications.title}
      </h1>
      <NotificationsList feed={feed} />
    </div>
  );
}
