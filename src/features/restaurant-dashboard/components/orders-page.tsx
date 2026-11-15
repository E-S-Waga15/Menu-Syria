"use client";

import Link from "next/link";
import { useState } from "react";

import { ChefHat, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuthStore } from "@/features/auth/store";
import { OrderHistoryList } from "@/features/restaurant-dashboard/components/order-history-list";
import { OrdersKanban } from "@/features/restaurant-dashboard/components/orders-kanban";
import { useI18n } from "@/i18n/client";

/**
 * The orders page's own shell: the live board and the history list as two
 * tabs of the same page (not two sidebar entries — the dashboard already
 * has enough top-level pages), plus a link to the full cashier page
 * (`/dashboard/orders/new`, see `CashierPage`) for a phone-in/walk-in order.
 * The kitchen-screen shortcut is restaurant-only — a store has no food prep
 * to track — same reasoning `RestaurantDashboardShell` already applies to
 * the sidebar's own Kitchen/Tables entries.
 */
export function OrdersPage({ dashboardBase }: { dashboardBase: string }) {
  const { t } = useI18n();
  const [tab, setTab] = useState("board");
  const isStore = useAuthStore((s) => s.session?.businessType === "store");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {!isStore && (
          <Button variant="outline" size="sm" render={<Link href={`${dashboardBase}/kitchen`} />}>
            <ChefHat className="size-4" />
            {t.dashboard.kitchenScreen}
          </Button>
        )}
        <Button size="sm" render={<Link href={`${dashboardBase}/orders/new`} />}>
          <Plus className="size-4" />
          {t.dashboard.newOrder}
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="w-max rounded-xl p-2">
          <TabsTrigger value="board" className="rounded-lg px-6 py-2.5 font-semibold">
            {t.dashboard.liveBoardTab}
          </TabsTrigger>
          <TabsTrigger value="history" className="rounded-lg px-6 py-2.5 font-semibold">
            {t.dashboard.orderHistoryTab}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="board">
          <OrdersKanban />
        </TabsContent>
        <TabsContent value="history">
          <OrderHistoryList />
        </TabsContent>
      </Tabs>
    </div>
  );
}
