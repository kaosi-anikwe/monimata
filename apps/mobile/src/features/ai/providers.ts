// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { AiProvider } from "@monimata/shared-types";

type Provider = {
  name: string;
  /** Under its name, for choosing between them. */
  about: string;
  /** What to know before adding a key. */
  note: string;
  /** Where its accounts are managed, as the link's label says it. */
  site: string;
  keysUrl: string;
  usageUrl: string;
  billingUrl: string;
};

/** In the order they're offered: the one with a free plan first. */
export const PROVIDER_IDS = [
  "gemini",
  "openai",
  "anthropic",
] as const satisfies readonly AiProvider[];

export const PROVIDERS: Record<AiProvider, Provider> = {
  gemini: {
    name: "Gemini",
    about: "By Google. Has a free plan.",
    note: "On the free plan, Google uses what it’s sent to improve its products, and people there may read it. With billing turned on, it doesn’t.",
    site: "Google AI Studio",
    keysUrl: "https://aistudio.google.com/api-keys",
    usageUrl: "https://aistudio.google.com/usage",
    billingUrl: "https://aistudio.google.com/billing",
  },
  openai: {
    name: "OpenAI",
    about: "The makers of ChatGPT. Needs credit.",
    note: "This needs its own credit, even if you pay for ChatGPT. Filing 100 transactions costs less than 5 US cents.",
    site: "OpenAI",
    keysUrl: "https://platform.openai.com/api-keys",
    usageUrl: "https://platform.openai.com/usage",
    billingUrl:
      "https://platform.openai.com/settings/organization/billing/overview",
  },
  anthropic: {
    name: "Claude",
    about: "By Anthropic. Needs credit.",
    note: "This needs its own credit, even if you pay for Claude. Filing 100 transactions costs less than 5 US cents.",
    site: "Claude Console",
    keysUrl: "https://platform.claude.com/keys/api-keys",
    usageUrl: "https://platform.claude.com/spending/api-usage",
    billingUrl: "https://platform.claude.com/spending/billing",
  },
};
