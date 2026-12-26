// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { ReceiptDraft } from "@monimata/shared-types";
import { File06 } from "@untitledui/icons/File06";
import { Image01 } from "@untitledui/icons/Image01";
import { Receipt } from "@untitledui/icons/Receipt";
import { ReceiptCheck } from "@untitledui/icons/ReceiptCheck";
import { useState } from "react";
import { ActivityIndicator, Keyboard } from "react-native";

import { errorMessage } from "@/lib/api/errors";
import {
  IconTile,
  ListGroup,
  ListRow,
  Sheet,
  Text,
  successFeedback,
  useTheme,
} from "@/ui";

import { pickReceipt, useReadReceipt, type ReceiptKind } from "../api/receipts";

type Props = {
  /** The transaction being edited; left out when adding one. */
  transactionId?: string;
  /** Opens with the choice of photo or PDF already showing. */
  choosing?: boolean;
  /** Fills the form in with what the receipt says. */
  onRead: (draft: ReceiptDraft) => void;
  /** The plan already has this receipt's transaction. */
  onKnown: (transactionId: string) => void;
};

/**
 * Filling in the form from a receipt: the user picks a screenshot or PDF, it's
 * read while they wait, and the row says how that went.
 */
export function ReceiptRow({
  transactionId,
  choosing: startChoosing = false,
  onRead,
  onKnown,
}: Props) {
  const { colors } = useTheme();
  const [choosing, setChoosing] = useState(startChoosing);
  const [pickProblem, setPickProblem] = useState<unknown>(null);
  const read = useReadReceipt(transactionId);

  // The sheet stays until something is picked: the phone's picker opens over
  // it, and backing out of that leaves the choice there.
  const pick = async (kind: ReceiptKind) => {
    setPickProblem(null);
    try {
      const file = await pickReceipt(kind);
      if (!file) return;
      setChoosing(false);
      // These aren't called once the form is closed.
      read.mutate(file, {
        onSuccess: ({ transaction_id: known, draft }) => {
          successFeedback();
          if (draft) onRead(draft);
          else if (known) onKnown(known);
        },
      });
    } catch (error) {
      setChoosing(false);
      setPickProblem(error);
    }
  };

  const problem = pickProblem ?? read.error;
  const filled = read.isSuccess && !problem;
  return (
    <>
      <ListGroup>
        <ListRow
          leading={<IconTile icon={filled ? ReceiptCheck : Receipt} />}
          title={
            read.isPending
              ? "Reading your receipt…"
              : filled
                ? "Filled in from your receipt"
                : "Fill in from a receipt"
          }
          subtitle={
            read.isPending ? (
              "It takes a moment"
            ) : problem ? (
              <Text
                variant="bodyMedium"
                tone="danger"
                accessibilityLiveRegion="polite"
              >
                {errorMessage(problem)}
              </Text>
            ) : filled ? (
              "Check it before you save"
            ) : (
              "A screenshot or PDF"
            )
          }
          accessibilityLabel={
            problem && !read.isPending
              ? `Fill in from a receipt, ${errorMessage(problem)}`
              : undefined
          }
          trailing={
            read.isPending ? (
              <ActivityIndicator size="small" color={colors.text.secondary} />
            ) : undefined
          }
          onPress={
            read.isPending
              ? undefined
              : () => {
                  Keyboard.dismiss();
                  setChoosing(true);
                }
          }
          testID="transaction-receipt"
        />
      </ListGroup>
      <Sheet
        isPresented={choosing}
        onDismiss={() => setChoosing(false)}
        title="Choose a receipt"
        testID="receipt-sheet"
      >
        <ListGroup>
          <ListRow
            leading={<IconTile icon={Image01} />}
            title="Photos"
            subtitle="A screenshot, or one someone sent you"
            onPress={() => void pick("photo")}
            testID="receipt-photo"
          />
          <ListRow
            leading={<IconTile icon={File06} />}
            title="Files"
            subtitle="A PDF"
            onPress={() => void pick("pdf")}
            testID="receipt-pdf"
          />
        </ListGroup>
      </Sheet>
    </>
  );
}
