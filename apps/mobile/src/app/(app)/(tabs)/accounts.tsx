import { AccountsScreen } from "@/features/accounts";
import { PerPlan } from "@/lib/plan/PerPlan";

export default function AccountsTab() {
  return (
    <PerPlan>
      <AccountsScreen />
    </PerPlan>
  );
}
