// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Makes a new plan for one flow: a cash account with ₦100,000, the default
 * categories, and nothing to review. Gives the flow its ids in `output`.
 *
 * Maestro runs this itself, not the app: `http`, `json` and `output` are its.
 */
/* global http, json, output, TO_REVIEW */
/* global MAESTRO_EMAIL, MAESTRO_PASSWORD, MAESTRO_API_URL, MAESTRO_CONSOLE_URL */

output.api =
  typeof MAESTRO_API_URL === "undefined"
    ? "http://localhost:8000"
    : MAESTRO_API_URL;
const CONSOLE =
  typeof MAESTRO_CONSOLE_URL === "undefined"
    ? "http://localhost:8001"
    : MAESTRO_CONSOLE_URL;

const PLAN = "Maestro test";
const NAIRA = 1000;

for (const url of [output.api, CONSOLE]) {
  if (!url.startsWith("http://")) {
    throw new Error(`These flows are for a local backend, not ${url}`);
  }
}

function call(method, url, body) {
  const headers = {
    "Content-Type": "application/json",
    "X-App-Platform": "android",
  };
  if (output.token) headers.Authorization = `Bearer ${output.token}`;
  const response = http.request(url, {
    method,
    headers,
    body: body && JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${method} ${url}: ${response.status} ${response.body}`);
  }
  return response.body ? json(response.body) : null;
}

output.token = call("POST", `${CONSOLE}/auth/login`, {
  email: MAESTRO_EMAIL,
  password: MAESTRO_PASSWORD,
}).access_token;

// Left behind by a run that was stopped.
for (const plan of call("GET", `${output.api}/plans`)) {
  if (plan.name === PLAN) call("DELETE", `${output.api}/plans/${plan.id}`);
}

const plan = `${output.api}/plans/${(output.planId = call(
  "POST",
  `${output.api}/plans`,
  { name: PLAN },
).id)}`;
output.accountId = call("POST", `${plan}/accounts`, {
  name: "Maestro cash",
  account_type: "cash",
  currency: "NGN",
  balance: 100000 * NAIRA,
}).id;

const now = new Date();
const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
const budget = call("GET", `${plan}/budget?month=${month}`);
const [first, second] = budget.groups.flatMap((group) => group.categories);
output.category = { id: first.id, name: first.name };
output.other = { id: second.id, name: second.name };

if (typeof TO_REVIEW !== "undefined") {
  output.toReview = call("POST", `${plan}/transactions/manual`, {
    account_id: output.accountId,
    date: now.toISOString(),
    amount: -1500 * NAIRA,
    narration: TO_REVIEW,
    type: "debit",
  }).id;
}
