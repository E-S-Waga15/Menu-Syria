"use client";

import { useState } from "react";

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import {
  getNotificationsPage,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/features/notifications/services";
import { queryKeys } from "@/lib/api/query-keys";

/**
 * Shared state for every notifications page (admin, agent, business,
 * customer): the paginated feed for the active filter plus the mutations
 * that touch it. Wrappers only choose a header; the behaviour lives here.
 */
export function useNotificationsFeed() {
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const feed = useInfiniteQuery({
    queryKey: queryKeys.notifications.feed(unreadOnly),
    queryFn: ({ pageParam }) => getNotificationsPage({ page: pageParam, unreadOnly }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    refetchInterval: 60_000,
  });

  const notifications = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const total = feed.data?.pages[0]?.total ?? 0;

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });

  const setRead = useMutation({
    mutationFn: ({ id, isRead }: { id: string; isRead: boolean }) =>
      markNotificationRead(id, isRead),
    onSettled: invalidate,
  });

  const markAllRead = useMutation({
    mutationFn: markAllNotificationsRead,
    onSettled: invalidate,
  });

  return {
    notifications,
    total,
    unreadOnly,
    setUnreadOnly,
    isPending: feed.isPending,
    isError: feed.isError && !feed.data,
    refetch: feed.refetch,
    hasNextPage: Boolean(feed.hasNextPage),
    isFetchingNextPage: feed.isFetchingNextPage,
    isLoadMoreError: feed.isFetchNextPageError,
    fetchNextPage: () => void feed.fetchNextPage(),
    setRead: (id: string, isRead: boolean) => setRead.mutateAsync({ id, isRead }),
    markAllRead: () => markAllRead.mutateAsync(),
    isMarkingAll: markAllRead.isPending,
  };
}
