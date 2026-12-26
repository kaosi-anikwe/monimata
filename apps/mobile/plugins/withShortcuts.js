// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Config plugin for the menu that holding the app's icon opens: Add
 * transaction, Upload receipt and Review. Each is a link into the app, so
 * nothing in the app has to know about it.
 *
 * Android reads them from `res/xml/shortcuts.xml`, and iOS from Info.plist,
 * where `modules/ios-shortcuts` follows the link.
 */
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withInfoPlist,
  withStringsXml,
} = require("expo/config-plugins");

// `path` is the Untitled UI icon's own, on its 24 by 24 grid: Plus, Receipt
// and CheckCircle. Inside a system menu, iOS has its own symbols.
const SHORTCUTS = [
  {
    id: "add_transaction",
    label: "Add transaction",
    link: "add-transaction",
    path: "M12 5v14m-7-7h14",
    symbol: "plus",
  },
  {
    id: "upload_receipt",
    label: "Upload receipt",
    link: "add-transaction?receipt=1",
    path: "M4 7.8c0-1.68 0-2.52.327-3.162a3 3 0 0 1 1.311-1.311C6.28 3 7.12 3 8.8 3h6.4c1.68 0 2.52 0 3.162.327a3 3 0 0 1 1.311 1.311C20 5.28 20 6.12 20 7.8V21l-2.75-2-2.5 2L12 19l-2.75 2-2.5-2L4 21V7.8Z",
    symbol: "doc.text",
  },
  {
    id: "review",
    label: "Review",
    link: "review",
    path: "m7.5 12 3 3 6-6m5.5 3c0 5.523-4.477 10-10 10S2 17.523 2 12 6.477 2 12 2s10 4.477 10 10Z",
    symbol: "checkmark.circle",
  },
];

// The brand's lime, and the ink that goes on it.
const LIME = "#A8E063";
const INK = "#0D1F0D";
const ANDROID = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const XML = '<?xml version="1.0" encoding="utf-8"?>\n';

const url = (config, { link }) => `${config.scheme}://${link}`;

/** A third of the 108 dp an adaptive icon is drawn on, in its middle. */
const glyph = ({ path }) => `${XML}<vector ${ANDROID}
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
  <group android:scaleX="1.5" android:scaleY="1.5"
      android:translateX="36" android:translateY="36">
    <path android:pathData="${path}" android:strokeColor="${INK}"
        android:strokeWidth="2" android:strokeLineCap="round"
        android:strokeLineJoin="round" />
  </group>
</vector>
`;

const adaptiveIcon = ({ id }) => `${XML}<adaptive-icon ${ANDROID}>
  <background><color android:color="${LIME}" /></background>
  <foreground android:drawable="@drawable/shortcut_${id}_glyph" />
</adaptive-icon>
`;

/** Android 7, before adaptive icons: the same on a circle. */
const plainIcon = ({ id }) => `${XML}<layer-list ${ANDROID}>
  <item>
    <shape android:shape="oval">
      <solid android:color="${LIME}" />
      <size android:width="48dp" android:height="48dp" />
    </shape>
  </item>
  <item android:drawable="@drawable/shortcut_${id}_glyph" />
</layer-list>
`;

const shortcutsXml = (config) => `${XML}<shortcuts ${ANDROID}>
${SHORTCUTS.map(
  (shortcut) => `  <shortcut
      android:shortcutId="${shortcut.id}"
      android:enabled="true"
      android:icon="@drawable/shortcut_${shortcut.id}"
      android:shortcutShortLabel="@string/shortcut_${shortcut.id}">
    <intent
        android:action="android.intent.action.VIEW"
        android:targetPackage="${config.android.package}"
        android:targetClass="${config.android.package}.MainActivity"
        android:data="${url(config, shortcut)}" />
  </shortcut>`,
).join("\n")}
</shortcuts>
`;

const withFiles = (config) =>
  withDangerousMod(config, [
    "android",
    (mod) => {
      const res = join(mod.modRequest.platformProjectRoot, "app/src/main/res");
      const write = (folder, file, contents) => {
        mkdirSync(join(res, folder), { recursive: true });
        writeFileSync(join(res, folder, file), contents);
      };
      write("xml", "shortcuts.xml", shortcutsXml(mod));
      for (const shortcut of SHORTCUTS) {
        const name = `shortcut_${shortcut.id}`;
        write("drawable", `${name}_glyph.xml`, glyph(shortcut));
        write("drawable", `${name}.xml`, plainIcon(shortcut));
        write("drawable-anydpi-v26", `${name}.xml`, adaptiveIcon(shortcut));
      }
      return mod;
    },
  ]);

const withLabels = (config) =>
  withStringsXml(config, (mod) => {
    mod.modResults = AndroidConfig.Strings.setStringItem(
      SHORTCUTS.map(({ id, label }) => ({
        $: { name: `shortcut_${id}` },
        _: label,
      })),
      mod.modResults,
    );
    return mod;
  });

const withMetaData = (config) =>
  withAndroidManifest(config, (mod) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(
      mod.modResults,
    );
    const name = "android.app.shortcuts";
    activity["meta-data"] = [
      ...(activity["meta-data"] ?? []).filter(
        (item) => item.$["android:name"] !== name,
      ),
      { $: { "android:name": name, "android:resource": "@xml/shortcuts" } },
    ];
    return mod;
  });

const withItems = (config) =>
  withInfoPlist(config, (mod) => {
    mod.modResults.UIApplicationShortcutItems = SHORTCUTS.map((shortcut) => ({
      UIApplicationShortcutItemType: shortcut.id,
      UIApplicationShortcutItemTitle: shortcut.label,
      UIApplicationShortcutItemIconSymbolName: shortcut.symbol,
      UIApplicationShortcutItemUserInfo: { url: url(mod, shortcut) },
    }));
    return mod;
  });

module.exports = (config) =>
  withItems(withMetaData(withLabels(withFiles(config))));
