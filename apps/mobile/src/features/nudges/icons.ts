import type { Nudge } from "@monimata/shared-types";
import { AlertTriangle } from "@untitledui/icons/AlertTriangle";
import { ArrowDownLeft } from "@untitledui/icons/ArrowDownLeft";
import { ArrowUpRight } from "@untitledui/icons/ArrowUpRight";
import { Bell01 } from "@untitledui/icons/Bell01";
import { File02 } from "@untitledui/icons/File02";
import { FileCheck02 } from "@untitledui/icons/FileCheck02";
import { Key01 } from "@untitledui/icons/Key01";
import { Lightbulb02 } from "@untitledui/icons/Lightbulb02";
import { Receipt } from "@untitledui/icons/Receipt";
import { ReceiptCheck } from "@untitledui/icons/ReceiptCheck";
import { Stars02 } from "@untitledui/icons/Stars02";
import { Target04 } from "@untitledui/icons/Target04";
import { Wallet02 } from "@untitledui/icons/Wallet02";

import type { UntitledIcon } from "@/ui";

/** The icon in a row's tile: what the nudge or update is about. */
export function nudgeIcon(nudge: Nudge): UntitledIcon {
  const context = nudge.context;
  switch (nudge.trigger_type) {
    case "nudge":
      if (context?.screen === "target") return Target04;
      if (context?.screen === "budget") return Wallet02;
      return Lightbulb02;
    case "transaction_received":
      return context && "direction" in context && context.direction === "debit"
        ? ArrowUpRight
        : ArrowDownLeft;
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
    case "llm_categorization_failed":
      return AlertTriangle;
    case "ai_credential_invalid":
      return Key01;
    case "llm_categorization_complete":
      return Stars02;
    default:
      return Bell01;
  }
}
