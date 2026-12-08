"use client";

import { AdminPageHeader } from "@/features/admin/components/admin-page-header";
import { NotificationsList } from "@/features/notifications/components/notifications-list";
import { useNotificationsFeed } from "@/features/notifications/lib/use-notifications-feed";
import { useI18n } from "@/i18n/client";

/** Platform-wide notices — new signups, registration/subscription requests
 * waiting on review, anything else the backend routes to an admin account. */
export function AdminNotifications() {
  const { t } = useI18n();
  const feed = useNotificationsFeed();

  return (
    <div className="space-y-5">
      <AdminPageHeader title={t.notifications.title} count={feed.total} />
      <NotificationsList feed={feed} />
    </div>
  );
}
