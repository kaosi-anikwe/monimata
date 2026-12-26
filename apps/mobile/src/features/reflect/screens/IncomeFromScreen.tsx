// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import type { Month } from "@/features/plan/month";

import { useIncomeAndSpending, useTransactionsBehind } from "../api/reports";
import { BehindFigure } from "../components/BehindFigure";
import { shownOf, type Range } from "../periods";
import { subjectOf, type SubjectParams } from "../subject";

/** What one person or company paid the user. It opens where the report was. */
export function IncomeFromScreen() {
  const { name, scope, ...from } = subjectOf(
    useLocalSearchParams<SubjectParams>(),
  );
  const [range, setRange] = useState<Range>(from.range);
  const [chosen, setChosen] = useState<Month | null>(from.month);
  const query = useIncomeAndSpending(range, scope);
  const report = query.data;
  const shown = report ? shownOf(report, chosen) : null;
  const list = useTransactionsBehind("income", scope, shown);
  return (
    <BehindFigure
      name={name ?? "Income"}
      query={query}
      report={
        report && shown
          ? {
              months: report.months.map((m) => ({
                month: m.month,
                amount: m.income,
              })),
              average: report.average?.income ?? null,
              title: shown.title,
              amount: shown.period.income,
              month: shown.period.month,
            }
          : null
      }
      list={list}
      range={range}
      onRange={setRange}
      chosen={chosen}
      onChoose={setChosen}
      nothing="Nothing came in here"
    />
  );
}
