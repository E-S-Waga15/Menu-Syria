import { ApiError, apiFetch, IS_MOCK, mockDelay } from "@/lib/api/client";
import type { AppNotification } from "@/lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** whole days from today to `iso`; negative once the date has passed */
export function daysUntil(iso: string, now: Date = new Date()): number {
  const target = new Date(iso).getTime();
  const today = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  return Math.round((target - today) / DAY_MS);
}

/** The signed-in user's own notices, newest first — the backend scopes this
 * to the caller's token, so the same call serves every role's dashboard. */
export async function getNotifications(
  unreadOnly = false,
): Promise<AppNotification[]> {
  if (IS_MOCK) return mockDelay([]);
  return apiFetch(`/notifications${unreadOnly ? "?unread=true" : ""}`);
}

export const NOTIFICATIONS_PAGE_SIZE = 15;

export interface NotificationsPage {
  items: AppNotification[];
  page: number;
  /** total matching the current filter */
  total: number;
  hasMore: boolean;
}

interface ServerPage {
  items: AppNotification[];
  meta?: { page?: number; limit?: number; total?: number; totalPages?: number };
}

/**
 * One page of the signed-in user's notices.
 *
 * Works against both backend generations: today `GET /notifications` ignores
 * `page`/`limit` and returns every row as a plain array, so the page is sliced
 * here; once the backend paginates (see update-backend-notifications.md) it
 * returns `{ items, meta }` and the server's numbers are used as they are.
 */
export async function getNotificationsPage({
  page = 1,
  limit = NOTIFICATIONS_PAGE_SIZE,
  unreadOnly = false,
}: {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
} = {}): Promise<NotificationsPage> {
  if (IS_MOCK) return mockDelay({ items: [], page, total: 0, hasMore: false });

  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (unreadOnly) params.set("unread", "true");
  const raw = await apiFetch<AppNotification[] | ServerPage>(
    `/notifications?${params.toString()}`,
  );

  if (Array.isArray(raw)) {
    const start = (page - 1) * limit;
    return {
      items: raw.slice(start, start + limit),
      page,
      total: raw.length,
      hasMore: start + limit < raw.length,
    };
  }

  const items = raw.items ?? [];
  const total = raw.meta?.total ?? items.length;
  const totalPages = raw.meta?.totalPages ?? (items.length < limit ? page : page + 1);
  return { items, page: raw.meta?.page ?? page, total, hasMore: page < totalPages };
}

/** Unread count for the header bell: one tiny request instead of the list. */
export async function getUnreadNotificationsCount(): Promise<number> {
  const { total } = await getNotificationsPage({ page: 1, limit: 1, unreadOnly: true });
  return total;
}

const MARK_READ_CONCURRENCY = 5;

/**
 * Marks every unread notice read, across all pages. Uses
 * `PATCH /notifications/read-all` when the backend has it; on a 404/405 it
 * falls back to marking each unread notice individually.
 */
export async function markAllNotificationsRead(): Promise<void> {
  if (IS_MOCK) return mockDelay(undefined, 100);
  try {
    await apiFetch("/notifications/read-all", { method: "PATCH" });
    return;
  } catch (error) {
    if (!(error instanceof ApiError) || (error.status !== 404 && error.status !== 405)) {
      throw error;
    }
  }

  const ids: string[] = [];
  for (let page = 1; page <= 200; page += 1) {
    const result = await getNotificationsPage({ page, limit: 100, unreadOnly: true });
    ids.push(...result.items.map((n) => n.id));
    if (!result.hasMore) break;
  }
  for (let i = 0; i < ids.length; i += MARK_READ_CONCURRENCY) {
    await Promise.all(
      ids.slice(i, i + MARK_READ_CONCURRENCY).map((id) => markNotificationRead(id, true)),
    );
  }
}

export async function markNotificationRead(
  id: string,
  isRead: boolean,
): Promise<AppNotification | undefined> {
  if (IS_MOCK) return mockDelay(undefined, 100);
  return apiFetch(`/notifications/${id}/read`, {
    method: "PATCH",
    body: { isRead },
  });
}

/** Registers this browser/device for real push notifications — called once
 * the user has granted permission and an FCM token has been obtained. */
export async function registerPushToken(
  token: string,
  userAgent?: string,
): Promise<{ message?: string } | undefined> {
  if (IS_MOCK) return mockDelay(undefined, 100);
  return apiFetch("/push-tokens", {
    method: "POST",
    body: { token, userAgent },
  });
}

/** Unregisters this device's push token — called on logout so a signed-out
 * browser stops receiving another account's pushes. */
export async function unregisterPushToken(
  token: string,
): Promise<{ message?: string } | undefined> {
  if (IS_MOCK) return mockDelay(undefined, 100);
  return apiFetch("/push-tokens", {
    method: "DELETE",
    body: { token },
  });
}
