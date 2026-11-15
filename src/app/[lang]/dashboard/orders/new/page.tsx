import { CashierPage } from "@/features/restaurant-dashboard/components/cashier-page";
import { PlanFeatureGate } from "@/features/restaurant-dashboard/components/plan-feature-gate";

export default function DashboardNewOrderPage() {
  return (
    <PlanFeatureGate>
      <CashierPage />
    </PlanFeatureGate>
  );
}
