// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ReflectScreen } from "@/features/reflect";
import { PerPlan } from "@/lib/plan/PerPlan";

export default function ReflectTab() {
  return (
    <PerPlan>
      <ReflectScreen />
    </PerPlan>
  );
}
