// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { AccountsScreen } from "@/features/accounts";
import { PerPlan } from "@/lib/plan/PerPlan";

export default function AccountsTab() {
  return (
    <PerPlan>
      <AccountsScreen />
    </PerPlan>
  );
}
