#!/usr/bin/env node
"use strict";

// Restore four AppStart wrappers from their exact recovered call-site contracts.
// These patches are intentionally narrow: each expected decompiler shape must
// match exactly once, otherwise the workflow stops instead of guessing.
const fs = require("fs");
const path = require("path");

const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-native-bridge-wrappers.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((item) => item.endsWith(".js"));

function findModule(moduleId) {
  const pattern = new RegExp("^// Module ID: " + moduleId + "\\s*$", "m");
  const matches = files.filter((name) => pattern.test(fs.readFileSync(path.join(root, name), "utf8")));
  if (matches.length !== 1) {
    throw new Error("Module " + moduleId + ": expected one source file, found " + matches.length);
  }
  return path.join(root, matches[0]);
}

const patches = [
  [1311,
    `closure_0 = _asyncToGenerator.default(async (arg0) => {
    if (obj) {
      return obj.resume();
    } else {
      const DeviceUtils = react_native.NativeModules.DeviceUtils;
      return DeviceUtils.persistDeviceId(arg0);
    }
  });`,
    `closure_0 = _asyncToGenerator.default(async (arg0) => {
    const DeviceUtils = react_native.NativeModules.DeviceUtils;
    return await DeviceUtils.persistDeviceId(arg0);
  });`,
    "DeviceUtils.persistDeviceId"],
  [1320,
    `closure_0 = _asyncToGenerator.default(async () => {
    if (obj) {
      return obj.resume();
    } else {
      const DeviceUtils = react_native.NativeModules.DeviceUtils;
      return DeviceUtils.resetDeviceId();
    }
  });`,
    `closure_0 = _asyncToGenerator.default(async () => {
    const DeviceUtils = react_native.NativeModules.DeviceUtils;
    return await DeviceUtils.resetDeviceId();
  });`,
    "DeviceUtils.resetDeviceId"],
  [3450,
    `closure_0 = _asyncToGenerator.default(async () => {
    if (obj) {
      return obj.resume();
    } else {
      const SplashUtils = react_native.NativeModules.SplashUtils;
      return SplashUtils.hideSplash();
    }
  });`,
    `closure_0 = _asyncToGenerator.default(async () => {
    const SplashUtils = react_native.NativeModules.SplashUtils;
    return await SplashUtils.hideSplash();
  });`,
    "SplashUtils.hideSplash"],
  [2652,
    `closure_0 = _asyncToGenerator.default(async (arg0, arg1) => {
    if (obj) {
      return obj.resume();
    } else {
      return AppUtils.shareTextFile(arg0, arg1);
    }
  });`,
    `closure_0 = _asyncToGenerator.default(async (arg0, arg1) => {
    return await AppUtils.shareTextFile(arg0, arg1);
  });`,
    "AppUtils.shareTextFile"],
];

for (const [moduleId, before, after, label] of patches) {
  const file = findModule(moduleId);
  const source = fs.readFileSync(file, "utf8");
  const matches = source.split(before).length - 1;
  if (matches !== 1) {
    throw new Error(label + ": expected one recovered pattern, found " + matches);
  }
  fs.writeFileSync(file, source.replace(before, after));
}
console.log("Repaired known native bridge wrappers: 4 (device ID persist/reset, splash hide, report share)");
