// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Receipts: a screenshot or PDF the user picks is read while they wait, to
 * fill in the add or edit form with. Nothing is added until they save.
 */
import type { ReceiptRead } from "@monimata/shared-types";
import { useMutation } from "@tanstack/react-query";
import { File } from "expo-file-system";
import {
  launchImageLibraryAsync,
  UIImagePickerPreferredAssetRepresentationMode,
} from "expo-image-picker";

import { apiRequest, patientFetch } from "@/lib/api/client";
import { useSession } from "@/lib/auth/session";
import { waitUntilOnline } from "@/lib/query/online";

export type ReceiptKind = "photo" | "pdf";

/** The phone's own picker. Null when the user picked nothing. */
export async function pickReceipt(kind: ReceiptKind): Promise<File | null> {
  if (kind === "pdf") {
    const picked = await File.pickFileAsync({ mimeTypes: ["application/pdf"] });
    return picked.canceled ? null : picked.result;
  }
  const picked = await launchImageLibraryAsync({
    mediaTypes: ["images"],
    // iPhones keep photos in a format the API doesn't read.
    preferredAssetRepresentationMode:
      UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  const image = picked.assets?.[0];
  return image ? new File(image.uri) : null;
}

/**
 * Reads a receipt: gives the transaction the plan already has for it, or what
 * it says. For a transaction being edited (`transactionId`), always the latter.
 */
export function useReadReceipt(transactionId?: string) {
  const planId = useSession((state) => state.planId) ?? "";
  return useMutation({
    mutationFn: async (file: File): Promise<ReceiptRead> => {
      const form = new FormData();
      // Expo's File can be sent as it is; the DOM's types don't know it.
      form.append("file", file as unknown as Blob);
      if (transactionId) form.append("transaction_id", transactionId);
      await waitUntilOnline();
      return apiRequest("post", "/plans/{plan_id}/uploads/receipt", {
        params: { path: { plan_id: planId } },
        body: { file: file.name, transaction_id: transactionId },
        bodySerializer: () => form,
        fetch: patientFetch,
      });
    },
  });
}
