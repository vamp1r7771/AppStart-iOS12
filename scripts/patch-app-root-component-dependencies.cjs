#!/usr/bin/env node
"use strict";

// Rebind AppStart's root component calls to the Metro modules identified by
// the dependency table in module 1275 and Hermes constructor/render functions
// 17413-17444. These are statically verified module IDs, not name guesses.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-app-root-component-dependencies.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\/\/ Module ID: 1275\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1275: expected one file, found " + matches.length);
const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
function replaceMany(before, after, expected, label) {
  const count = source.split(before).length - 1;
  if (count !== expected) throw new Error(label + ": expected " + expected + " matches, found " + count);
  source = source.split(before).join(after);
}
function replaceOnce(before, after, label) { replaceMany(before, after, 1, label); }

const anchor = 'import * as AppActivation from "module_2563" /* 2563 */;';
const imports = [
  'import * as NavigationUtils from "module_2696" /* 2696 */;',
  'import * as TaskModule from "module_1264" /* 1264 */;',
  'import * as ClipboardUtils from "module_2653" /* 2653 */;',
  'import * as InitialIcons from "module_1882" /* 1882 */;',
  'import AppAlertImage from "module_2697" /* 2697 */;',
  'import * as ScreenshotDetection from "module_2698" /* 2698 */;',
  'import * as MobX from "module_1263" /* 1263 */;',
  'import * as Coachmarks from "module_1666" /* 1666 */;',
  'import * as SafeArea from "module_1284" /* 1284 */;',
  'import * as GestureHandler from "module_2407" /* 2407 */;',
  'import * as BottomSheet from "module_2373" /* 2373 */;',
  'import * as AppNavigator from "module_2699" /* 2699 */;',
].join("\n");
replaceOnce(anchor, anchor + "\n" + imports, "component dependency imports");

const calls = [
  ["InitialComponent(dependencyMap[53]).getInitialLink()", "NavigationUtils.getInitialLink()", 1, "navigation initial link"],
  ["InitialComponent(dependencyMap[53]).getCurrentView()", "NavigationUtils.getCurrentView()", 1, "navigation current view"],
  ["InitialComponent(dependencyMap[51]).getM()", "MUtils.getM()", 1, "MUtils persisted state"],
  ["InitialComponent(dependencyMap[55]).Task", "TaskModule.Task", 2, "Task class"],
  ["InitialComponent(dependencyMap[56]).setStringToClipboard", "ClipboardUtils.setStringToClipboard", 1, "clipboard helper"],
  ["InitialComponent(dependencyMap[57]).SvgIcon", "InitialIcons.SvgIcon", 1, "SVG icon component"],
  ["InitialComponent(dependencyMap[58])", "AppAlertImage", 1, "alert image asset"],
  ["InitialComponent(dependencyMap[59]).subscribeScreenshotDetection", "ScreenshotDetection.subscribeScreenshotDetection", 1, "screenshot subscription"],
  ["InitialComponent(dependencyMap[59]).unsubscribeScreenshotDetection", "ScreenshotDetection.unsubscribeScreenshotDetection", 1, "screenshot unsubscription"],
  ["InitialComponent(dependencyMap[60]).observe", "MobX.observe", 1, "MobX observe"],
  ["InitialComponent(dependencyMap[61]).CoachmarkProvider", "Coachmarks.CoachmarkProvider", 1, "coachmark provider"],
  ["InitialComponent(dependencyMap[61]).CoachmarkOverlay", "Coachmarks.CoachmarkOverlay", 1, "coachmark overlay"],
  ["InitialComponent(dependencyMap[62]).SafeAreaProvider", "SafeArea.SafeAreaProvider", 1, "safe-area provider"],
  ["InitialComponent(dependencyMap[63]).GestureHandlerRootView", "GestureHandler.GestureHandlerRootView", 1, "gesture-handler root view"],
  ["InitialComponent(dependencyMap[64]).BottomSheetModalProvider", "BottomSheet.BottomSheetModalProvider", 1, "bottom-sheet modal provider"],
  ["InitialComponent(dependencyMap[65]).MainNavigator", "AppNavigator.MainNavigator", 1, "main navigator"],
  ["InitialComponent(dependencyMap[42]).CAN_SHOW_HIDDEN_SETTINGS", "CAN_SHOW_HIDDEN_SETTINGS2.CAN_SHOW_HIDDEN_SETTINGS", 1, "hidden settings visibility"],
];
for (const [before, after, expected, label] of calls) replaceMany(before, after, expected, label);
replaceOnce('import Fragment from "Fragment" /* 706 */;', 'import React from "Fragment" /* 706 */;', "React JSX runtime binding");
replaceMany("RN.", "ReactNative.", 3, "React Native facade references");

// Hermes function 17438 invokes module 2563 onEnterApp(flag, shouldResetData,
// resetDataStatus); function 17432 awaits that return value and passes it to
// Router.setCurrentScene when no current scene has already been selected.
replaceOnce(
  '          self.setSubscriptions();\n          if (!Router.default.currentScene) {',
  '          self.setSubscriptions();\n          const tmp10 = await arg0.runAndWait(() => AppActivation.onEnterApp(tmp6, shouldResetData, resetDataStatus));\n          if (!Router.default.currentScene) {',
  "onEnterApp initial scene call"
);

if (/InitialComponent\(dependencyMap\[\d+\]\)/.test(source)) {
  throw new Error("Unrepaired InitialComponent(dependencyMap[index]) call remains");
}
if (/\bRN\./.test(source)) throw new Error("Unbound RN namespace reference remains");
if (!source.includes("_default.setCurrentScene(tmp10)")) {
  throw new Error("onEnterApp result is not used as the initial route");
}
fs.writeFileSync(file, source);
console.log("Restored root component dependency lookups and onEnterApp initial-scene flow");
