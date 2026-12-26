// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { TransactionsScreen } from "@/features/transactions";
import { PerPlan } from "@/lib/plan/PerPlan";

export default function TransactionsTab() {
  return (
    <PerPlan>
      <TransactionsScreen />
    </PerPlan>
  );
}
