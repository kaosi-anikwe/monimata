// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import type { Month } from "@/features/plan/month";

import { useSpending, useTransactionsBehind } from "../api/reports";
import { BehindFigure } from "../components/BehindFigure";
import { shownOf, type Range } from "../periods";
import { subjectOf, type SubjectParams } from "../subject";

/** One category's spending, or one merchant's. It opens where the report was. */
export function SpendingOnScreen() {
  const { name, scope, ...from } = subjectOf(
    useLocalSearchParams<SubjectParams>(),
  );
  const [range, setRange] = useState<Range>(from.range);
  const [chosen, setChosen] = useState<Month | null>(from.month);
  const query = useSpending(range, scope, "category");
  const report = query.data;
  const shown = report ? shownOf(report, chosen) : null;
  const list = useTransactionsBehind("spending", scope, shown);
  return (
    <BehindFigure
      name={name ?? "Spending"}
      query={query}
      report={
        report && shown
          ? {
              months: report.months.map((m) => ({
                month: m.month,
                amount: m.spent,
              })),
              average: report.average,
              title: shown.title,
              amount: shown.period.spent,
              month: shown.period.month,
            }
          : null
      }
      list={list}
      range={range}
      onRange={setRange}
      chosen={chosen}
      onChoose={setChosen}
      nothing="Nothing spent here"
    />
  );
}
