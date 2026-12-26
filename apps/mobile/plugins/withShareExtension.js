// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Config plugin for MoniMata in an iPhone's share sheet. iOS runs it as a
 * program of its own, a share extension, so it needs its own target in the Xcode
 * project. Its files are in `modules/sharing/ios`, and it reads the app's upload
 * pass from the App Group they share.
 *
 * Android needs none of this: `modules/sharing/android` has it all.
 */
const { copyFileSync, mkdirSync } = require("node:fs");
const { basename, join } = require("node:path");

const {
  withDangerousMod,
  withEntitlementsPlist,
  withXcodeProject,
} = require("expo/config-plugins");

const TARGET = "ShareExtension";
const SOURCES = ["UploadPass.swift", "extension/ShareViewController.swift"];
const SETTINGS = [`extension/${TARGET}.entitlements`, "extension/Info.plist"];
// The name is also in UploadPass.swift and the extension's entitlements.
const APP_GROUP = {
  "com.apple.security.application-groups": ["group.ng.monimata"],
};

const bundleId = (config) => `${config.ios.bundleIdentifier}.share`;

const withFiles = (config) =>
  withDangerousMod(config, [
    "ios",
    (mod) => {
      const { projectRoot, platformProjectRoot } = mod.modRequest;
      const folder = join(platformProjectRoot, TARGET);
      mkdirSync(folder, { recursive: true });
      for (const file of [...SOURCES, ...SETTINGS]) {
        const from = join(projectRoot, "modules/sharing/ios", file);
        copyFileSync(from, join(folder, basename(file)));
      }
      return mod;
    },
  ]);

const withTarget = (config) =>
  withXcodeProject(config, (mod) => {
    const project = mod.modResults;
    if (project.pbxTargetByName(TARGET)) return mod;

    const sources = SOURCES.map((file) => basename(file));
    const settings = SETTINGS.map((file) => basename(file));
    const group = project.addPbxGroup(
      [...sources, ...settings],
      TARGET,
      TARGET,
    );
    const { mainGroup } = project.getFirstProject().firstProject;
    project.addToPbxGroup(group.uuid, mainGroup);

    // Without these sections, `addTarget` can't say that the app needs it.
    const { objects } = project.hash.project;
    objects.PBXTargetDependency ??= {};
    objects.PBXContainerItemProxy ??= {};
    const { uuid, pbxNativeTarget } = project.addTarget(
      TARGET,
      "app_extension",
      TARGET,
      bundleId(mod),
    );
    project.addBuildPhase(sources, "PBXSourcesBuildPhase", "Sources", uuid);
    project.addBuildPhase([], "PBXFrameworksBuildPhase", "Frameworks", uuid);
    project.addBuildPhase([], "PBXResourcesBuildPhase", "Resources", uuid);

    const lists = project.pbxXCConfigurationList();
    const list = lists[pbxNativeTarget.buildConfigurationList];
    const configurations = project.pbxXCBuildConfigurationSection();
    for (const { value } of list.buildConfigurations) {
      Object.assign(configurations[value].buildSettings, {
        APPLICATION_EXTENSION_API_ONLY: "YES",
        CODE_SIGN_ENTITLEMENTS: `${TARGET}/${TARGET}.entitlements`,
        CODE_SIGN_STYLE: "Automatic",
        CURRENT_PROJECT_VERSION: `"${mod.ios.buildNumber ?? "1"}"`,
        GENERATE_INFOPLIST_FILE: "NO",
        INFOPLIST_FILE: `${TARGET}/Info.plist`,
        IPHONEOS_DEPLOYMENT_TARGET: "16.4",
        MARKETING_VERSION: `"${mod.version}"`,
        SWIFT_VERSION: "5.0",
        TARGETED_DEVICE_FAMILY: '"1,2"',
      });
    }
    return mod;
  });

const withAppGroup = (config) =>
  withEntitlementsPlist(config, (mod) => {
    Object.assign(mod.modResults, APP_GROUP);
    return mod;
  });

/** Has EAS sign it along with the app. */
function withSigning(config) {
  const eas = { ...config.extra?.eas };
  const extension = {
    targetName: TARGET,
    bundleIdentifier: bundleId(config),
    entitlements: APP_GROUP,
  };
  eas.build = { experimental: { ios: { appExtensions: [extension] } } };
  config.extra = { ...config.extra, eas };
  return config;
}

module.exports = (config) =>
  withTarget(withFiles(withAppGroup(withSigning(config))));
