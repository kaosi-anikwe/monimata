// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useMutation } from "@tanstack/react-query";

import { errorMessage } from "@/lib/api/errors";
import { appVersion } from "@/lib/config";
import { Button, ListGroup, ListRow, Sheet, Text } from "@/ui";

import { say } from "../notice";
import { sendReport, useReport, type Report } from "../report";

const close = () => useReport.setState({ report: null });

/** Reporting a misread alert: everything that would be sent, then Send. */
export function ReportSheet() {
  const report = useReport((state) => state.report);
  const send = useMutation({
    mutationFn: sendReport,
    onSuccess: () => {
      close();
      say("Report sent. Thank you.");
    },
  });
  return (
    <Sheet
      isPresented={report !== null}
      onDismiss={() => {
        send.reset();
        close();
      }}
      title="Report a misread alert"
      subtitle="This is everything we'd get. It leaves out the amount, the description, your account and who you are."
      footer={
        <>
          {send.isError ? (
            <Text tone="danger" accessibilityLiveRegion="polite">
              {errorMessage(send.error)}
            </Text>
          ) : null}
          <Button
            label="Send report"
            loading={send.isPending}
            disabled={!report}
            onPress={() => report && send.mutate(report)}
            testID="report-send"
          />
        </>
      }
      testID="report-sheet"
    >
      {report ? (
        <ListGroup>
          <ListRow title={report.bankName} subtitle="Bank" />
          <ListRow title={inWords(report)} subtitle="What was wrong" />
          <ListRow title={appVersion} subtitle="App version" />
        </ListGroup>
      ) : null}
    </Sheet>
  );
}

/** "Amount and date". */
function inWords({ details }: Report): string {
  const last = details.at(-1) ?? "";
  const before = details.slice(0, -1).join(", ");
  const words = before ? `${before} and ${last}` : last;
  return words.charAt(0).toUpperCase() + words.slice(1);
}
