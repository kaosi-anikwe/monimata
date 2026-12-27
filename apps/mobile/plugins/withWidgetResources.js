// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Config plugin for what the home-screen widgets need on Android besides
 * expo-widgets: their icons, which a widget can only take from the app's
 * resources; the picture of each in the phone's list of widgets; and drawing them
 * again every hour. Android has no timelines, so that's how they notice a new
 * day or month with the app closed.
 *
 * It goes before expo-widgets in app.json: of two plugins that write files, the
 * later one runs first, and this one changes a file of the other's.
 */
const {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} = require("node:fs");
const { basename, join } = require("node:path");

const { withDangerousMod } = require("expo/config-plugins");

const HOUR = 60 * 60 * 1000;

// Untitled UI's Plus and Receipt, on their 24 by 24 grid, and the Streak's
// flame, on 64 by 64. The widget gives each its colour.
const ICONS = {
  plus: { path: "M12 5v14m-7-7h14", grid: 24 },
  receipt: {
    path: "M4 7.8c0-1.68 0-2.52.327-3.162a3 3 0 0 1 1.311-1.311C6.28 3 7.12 3 8.8 3h6.4c1.68 0 2.52 0 3.162.327a3 3 0 0 1 1.311 1.311C20 5.28 20 6.12 20 7.8V21l-2.75-2-2.5 2L12 19l-2.75 2-2.5-2L4 21V7.8Z",
    grid: 24,
  },
  flame: {
    path: "M33 3C35 15 51 21 53 38C54 51 44.5 61 32 61C19.5 61 10 51.5 11 39.5C11.7 31.5 16.5 27 18.5 19.5C22 21.5 24.3 24.5 25.3 28C30.5 22 33.5 13.5 33 3Z",
    grid: 64,
    filled: true,
  },
};

const vector = ({
  path,
  grid,
  filled,
}) => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp"
    android:viewportWidth="${grid}" android:viewportHeight="${grid}">
  <path android:pathData="${path}" ${
    filled
      ? 'android:fillColor="#FF000000"'
      : `android:strokeColor="#FF000000" android:strokeWidth="2"
      android:strokeLineCap="round" android:strokeLineJoin="round"`
  } />
</vector>
`;

module.exports = (config) =>
  withDangerousMod(config, [
    "android",
    (mod) => {
      const res = join(mod.modRequest.platformProjectRoot, "app/src/main/res");
      mkdirSync(join(res, "drawable"), { recursive: true });
      for (const [name, icon] of Object.entries(ICONS)) {
        writeFileSync(
          join(res, "drawable", `widget_${name}.xml`),
          vector(icon),
        );
      }
      const pictures = join(mod.modRequest.projectRoot, "assets/widgets");
      mkdirSync(join(res, "drawable-xxhdpi"), { recursive: true });
      const never = 'android:updatePeriodMillis="0"';
      const infos = readdirSync(join(res, "xml")).filter((file) =>
        readFileSync(join(res, "xml", file), "utf8").includes(never),
      );
      if (infos.length === 0) {
        throw new Error("withWidgetResources must come before expo-widgets.");
      }
      for (const file of infos) {
        // "to_review" of "to_review_info.xml". Each needs its picture.
        const name = basename(file, "_info.xml");
        copyFileSync(
          join(pictures, `${name}.png`),
          join(res, "drawable-xxhdpi", `widget_preview_${name}.png`),
        );
        const info = readFileSync(join(res, "xml", file), "utf8");
        writeFileSync(
          join(res, "xml", file),
          info.replace(
            never,
            `android:updatePeriodMillis="${HOUR}"
  android:previewImage="@drawable/widget_preview_${name}"`,
          ),
        );
      }
      return mod;
    },
  ]);
