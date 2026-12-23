// Draws the tab bar's Untitled UI icons as template PNGs at 1x, 2x and 3x.
// Native tabs take image files, not SVG components, so the icons the design
// uses (wallet-02, list, bank, bar-chart-10) are rendered once and committed; the
// platform tints them. Needs ImageMagick with librsvg (`magick`).
//
//   node scripts/tab-icons.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const ICONS = {
  plan: "Wallet02",
  transactions: "List",
  accounts: "Bank",
  reflect: "BarChart10",
};
const SIZE = 24; // points, the tab icon size on both platforms
const out = new URL("../assets/images/tabs/", import.meta.url).pathname;
const work = mkdtempSync(join(tmpdir(), "tab-icons-"));

for (const [tab, name] of Object.entries(ICONS)) {
  const { [name]: Icon } = require(`@untitledui/icons/${name}`);
  const svg = renderToStaticMarkup(
    createElement(Icon, {
      size: SIZE,
      color: "#000",
      xmlns: "http://www.w3.org/2000/svg",
    }),
  );
  const file = join(work, `${tab}.svg`);
  writeFileSync(file, svg);
  for (const scale of [1, 2, 3]) {
    const suffix = scale === 1 ? "" : `@${scale}x`;
    execFileSync("magick", [
      "-background",
      "none",
      // librsvg reads SVG pixels at 96 dpi.
      "-density",
      String(96 * scale),
      file,
      join(out, `${tab}${suffix}.png`),
    ]);
  }
}
