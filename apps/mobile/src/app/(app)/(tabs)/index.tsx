// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { PlanScreen } from "@/features/plan";
import { PerPlan } from "@/lib/plan/PerPlan";

export default function PlanTab() {
  return (
    <PerPlan>
      <PlanScreen />
    </PerPlan>
  );
}
