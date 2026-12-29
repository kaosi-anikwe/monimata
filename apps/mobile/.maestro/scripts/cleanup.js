// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Deletes the flow's plan, whether the flow passed or failed. */
/* global http, output */

if (output.planId) {
  const response = http.request(`${output.api}/plans/${output.planId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${output.token}` },
  });
  if (!response.ok) {
    throw new Error(`The test plan wasn't deleted: ${response.status}`);
  }
}
