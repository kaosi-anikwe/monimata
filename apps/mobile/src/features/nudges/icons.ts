// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Nudge } from "@monimata/shared-types";
import { AlertTriangle } from "@untitledui/icons/AlertTriangle";
import { Bell01 } from "@untitledui/icons/Bell01";
import { File02 } from "@untitledui/icons/File02";
import { FileCheck02 } from "@untitledui/icons/FileCheck02";
import { HelpCircle } from "@untitledui/icons/HelpCircle";
import { Key01 } from "@untitledui/icons/Key01";
import { Lightbulb02 } from "@untitledui/icons/Lightbulb02";
import { Lock01 } from "@untitledui/icons/Lock01";
import { Receipt } from "@untitledui/icons/Receipt";
import { ReceiptCheck } from "@untitledui/icons/ReceiptCheck";
import { Target04 } from "@untitledui/icons/Target04";
import { Users01 } from "@untitledui/icons/Users01";
import { Wallet02 } from "@untitledui/icons/Wallet02";

import type { UntitledIcon } from "@/ui";

/** The icon in a row's tile: what the nudge or update is about. */
export function nudgeIcon(nudge: Nudge): UntitledIcon {
  const context = nudge.context;
  switch (nudge.trigger_type) {
    case "nudge":
      if (context?.screen === "target") return Target04;
      if (context?.screen === "budget") return Wallet02;
      if (context?.screen === "review") return HelpCircle;
      return Lightbulb02;
    case "statement_received":
      return File02;
    case "statement_processed":
      return FileCheck02;
    case "receipt_received":
    case "receipt_duplicate":
      return Receipt;
    case "receipt_processed":
      return ReceiptCheck;
    case "receipt_failed":
    case "statement_failed":
      return AlertTriangle;
    case "ai_credential_invalid":
      return Key01;
    case "plan_lapsed":
      return Lock01;
    case "plan_invited":
    case "plan_joined":
    case "plan_left":
    case "plan_removed":
    case "plan_yours":
    case "plan_inherited":
    case "plan_owner":
      return Users01;
    default:
      return Bell01;
  }
}
