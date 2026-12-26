import { TransactionsScreen } from "@/features/transactions";
import { PerPlan } from "@/lib/plan/PerPlan";

export default function TransactionsTab() {
  return (
    <PerPlan>
      <TransactionsScreen />
    </PerPlan>
  );
}
