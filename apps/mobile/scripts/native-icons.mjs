// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

// Draws Untitled UI icons as template PNGs at 1x, 2x and 3x, for the native
// controls that take image files, not SVG components: the tab bar, and the
// buttons in iOS's navigation bar. Each is rendered once and committed; the
// platform tints it. Needs ImageMagick with librsvg (`magick`).
//
//   node scripts/native-icons.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const SETS = [
  {
    out: "../assets/images/tabs/",
    size: 24, // points, the tab icon size on both platforms
    icons: {
      plan: "Wallet02",
      transactions: "List",
      accounts: "Bank",
      reflect: "BarChart10",
    },
  },
  {
    out: "../src/ui/assets/header/",
    size: 22, // points: beside Apple's own back chevron
    icons: {
      check: "Check",
      edit: "Edit02",
      eye: "Eye",
      "eye-off": "EyeOff",
      filter: "FilterLines",
      more: "DotsHorizontal",
      plus: "Plus",
      settings: "Settings01",
      share: "Share07",
      trash: "Trash01",
      undo: "FlipBackward",
    },
  },
];
const work = mkdtempSync(join(tmpdir(), "native-icons-"));

for (const { out, size, icons } of SETS) {
  const folder = new URL(out, import.meta.url).pathname;
  mkdirSync(folder, { recursive: true });
  for (const [file, name] of Object.entries(icons)) {
    const { [name]: Icon } = require(`@untitledui/icons/${name}`);
    const svg = join(work, `${file}.svg`);
    writeFileSync(
      svg,
      renderToStaticMarkup(
        createElement(Icon, {
          size,
          color: "#000",
          xmlns: "http://www.w3.org/2000/svg",
        }),
      ),
    );
    for (const scale of [1, 2, 3]) {
      const suffix = scale === 1 ? "" : `@${scale}x`;
      execFileSync("magick", [
        "-background",
        "none",
        // librsvg reads SVG pixels at 96 dpi.
        "-density",
        String(96 * scale),
        svg,
        join(folder, `${file}${suffix}.png`),
      ]);
    }
  }
}
