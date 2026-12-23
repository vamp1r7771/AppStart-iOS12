#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: check-recovered-js-repair-contracts.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
function readModule(id) {
  const marker = new RegExp("^// Module ID: " + id + "\\s*$", "m");
  const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
  if (matches.length !== 1) throw new Error("Module " + id + ": expected one file, found " + matches.length);
  return { name: matches[0], source: fs.readFileSync(path.join(root, matches[0]), "utf8") };
}
const errors = [];
const counts = {
  modules: files.length,
  unresolvedWildcardHelpers: 0,
  nestedNativeModules: 0,
  brokenAsyncToGeneratorAssignments: 0,
};
if (files.length !== 3452) errors.push("Expected 3452 recovered modules, found " + files.length);

for (const name of files) {
  const source = fs.readFileSync(path.join(root, name), "utf8");
  if (
    /\b_interopRequireWildcard\s*\(/.test(source) &&
    !/(?:function\s+_interopRequireWildcard|(?:const|let|var)\s+_interopRequireWildcard)/.test(source)
  ) {
    counts.unresolvedWildcardHelpers += 1;
    errors.push(name + ": unbound _interopRequireWildcard helper");
  }
  counts.nestedNativeModules += (source.match(/NativeModules\.NativeModules\./g) || []).length;
  counts.brokenAsyncToGeneratorAssignments += (
    source.match(/\b_asyncToGenerator\s*=\s*_asyncToGenerator\.default\s*\(\s*async/g) || []
  ).length;
}
if (counts.nestedNativeModules) errors.push("Unrepaired NativeModules.NativeModules lookups: " + counts.nestedNativeModules);
if (counts.brokenAsyncToGeneratorAssignments) errors.push("Unrepaired asyncToGenerator closure assignments: " + counts.brokenAsyncToGeneratorAssignments);

const rootModule = readModule(1064);
const rootRequired = [
  ['import React2 from "Fragment" /* 706 */;', "React JSX runtime import"],
  ['import * as module_1274 from "module_1274" /* 1274 */;', "InitialComponent/InitialLoader module import"],
  ["_classCallCheck.default(this, App);", "class constructor guard"],
  ["_callSuper(this, App, items.concat(array))", "React superclass constructor"],
  ["react.createRef()", "React createRef binding"],
  ["const uiStore = tmp3;", "captured component instance"],
  ["React2.jsx(module_1274.InitialComponent, obj2)", "InitialComponent and ref props"],
  ["React2.jsx(module_1274.InitialLoader, obj3)", "InitialLoader and animation callbacks"],
];
for (const [needle, label] of rootRequired) {
  if (!rootModule.source.includes(needle)) errors.push("Module 1064: missing " + label);
}
for (const forbidden of [
  "closure_1_2.default(this, closure_0)",
  "closure_1_11(this, closure_0",
  "closure_1_7.createRef()",
  "App(dependencyMap[12]).InitialComponent",
  "App(dependencyMap[12]).InitialLoader",
  "closure_0 = tmp3",
  "defaultResult = _classCallCheck.default",
]) {
  if (rootModule.source.includes(forbidden)) errors.push("Module 1064: unrepaired decompiler fragment: " + forbidden);
}

const deviceInfo = readModule(1152);
const objectStart = deviceInfo.source.indexOf("const obj = { androidId:");
const objectEnd = deviceInfo.source.indexOf(";\n    _default = DeviceInfo.default;", objectStart);
if (objectStart < 0 || objectEnd < 0) {
  errors.push("Module 1152: getFullDeviceInfo object literal not found");
} else {
  const objectLiteral = deviceInfo.source.slice(objectStart, objectEnd);
  const calls = (objectLiteral.match(/DeviceInfo\.default\./g) || []).length;
  const leftover = (objectLiteral.match(/\b_default\d*\./g) || []).length;
  if (calls !== 59) errors.push("Module 1152: expected 59 DeviceInfo.default calls, found " + calls);
  if (leftover) errors.push("Module 1152: pre-initialization default aliases remain: " + leftover);
}
if (!deviceInfo.source.includes('return str.replace(re18, "$1");')) {
  errors.push("Module 1152: device language regex reference is not restored");
}
if (deviceInfo.source.includes("closure_18")) errors.push("Module 1152: unresolved closure_18 regex alias remains");

const urlUtils = readModule(1316);
for (const required of [
  "if (re3.test(str))",
  "parts.filter((item) => re4.test(item))",
  "str.match(re2)",
  "return re2.test(url)",
]) {
  if (!urlUtils.source.includes(required)) errors.push("Module 1316: missing URL regex binding: " + required);
}
for (const forbidden of ["regex2.test(str)", "regex.test(item)", "str.match(closure_2)", "return regex.test(url)"]) {
  if (urlUtils.source.includes(forbidden)) errors.push("Module 1316: unresolved regex decompiler artifact: " + forbidden);
}

const axiosErrors = readModule(1275);
for (const required of [
  'import * as AppErrorUtils from "module_1161" /* 1161 */;',
  'import * as RetryRequestConstants from "module_1154" /* 1154 */;',
]) {
  if (!axiosErrors.source.includes(required)) errors.push("Module 1275: missing Axios error dependency import: " + required);
}
if (axiosErrors.source.includes("closure_0(dependencyMap[46])")) errors.push("Module 1275: module 1161 still loaded through corrupted async closure");
if (axiosErrors.source.includes("closure_0(dependencyMap[47])")) errors.push("Module 1275: module 1154 still loaded through corrupted async closure");

for (const required of [
  'import * as AppAnalytics from "module_1165" /* 1165 */;',
  'import * as MUtils from "module_1319" /* 1319 */;',
  'import * as AppUrlUtils from "module_1316" /* 1316 */;',
  'import * as AppState from "module_1152" /* 1152 */;',
  'import * as ApiRequests from "module_1083" /* 1083 */;',
]) {
  if (!axiosErrors.source.includes(required)) errors.push("Module 1275: missing deep-link dependency import: " + required);
}
for (const forbidden of [
  "closure_0(dependencyMap[44])",
  "closure_0(dependencyMap[50])",
  "closure_0(dependencyMap[52])",
  "closure_0(closure_2_1[51])",
  "closure_0(closure_2_1[49])",
  "_mod1319.resetM()",
]) {
  if (axiosErrors.source.includes(forbidden)) errors.push("Module 1275: unresolved deep-link dependency lookup: " + forbidden);
}

const activationRequired = [
  'import * as AppActivation from "module_2563" /* 2563 */;',
  "if (CAN_SHOW_HIDDEN_SETTINGS2.CAN_SHOW_HIDDEN_SETTINGS)",
  "await arg0.runAndWait(() => AppActivation.syncAppStoreState());",
];
for (const required of activationRequired) {
  if (!axiosErrors.source.includes(required)) errors.push("Module 1275: missing app-activation repair: " + required);
}
for (const forbidden of [
  "runAndWait(dependencyMap[42])",
  "runAndWait(dependencyMap[48])",
]) {
  if (axiosErrors.source.includes(forbidden)) errors.push("Module 1275: unresolved app-activation dependency lookup: " + forbidden);
}

const reactNativeRequired = [
  'import ReactNative from "module_497" /* 497 */;',
  "const Alert = ReactNative.Alert;",
  "ReactNative.Linking.openURL(combined);",
  "react_native3.default.APP_BUILD_TYPE",
  "const InteractionManager = ReactNative.InteractionManager;",
];
for (const required of reactNativeRequired) {
  if (!axiosErrors.source.includes(required)) errors.push("Module 1275: missing React Native binding repair: " + required);
}
for (const forbidden of [
  "const Alert = react_native.Alert;",
  "Linking = Linking.Linking;",
  "        Linking.openURL(combined);",
  "closure_2_10.default.APP_BUILD_TYPE",
  "const InteractionManager = react_native.InteractionManager;",
]) {
  if (axiosErrors.source.includes(forbidden)) errors.push("Module 1275: unresolved React Native decompiler alias: " + forbidden);
}

const rootComponentRequired = [
  'import ReactNative from "module_497" /* 497 */;',
  'import React from "Fragment" /* 706 */;',
  'import * as AppActivation from "module_2563" /* 2563 */;',
  "AppActivation.onEnterApp(tmp6, shouldResetData, resetDataStatus)",
  "_default.setCurrentScene(tmp10)",
  "NavigationUtils.getInitialLink()",
  "NavigationUtils.getCurrentView()",
  "TaskModule.Task",
  "ClipboardUtils.setStringToClipboard",
  "InitialIcons.SvgIcon",
  "ScreenshotDetection.subscribeScreenshotDetection",
  "MobX.observe",
  "Coachmarks.CoachmarkProvider",
  "SafeArea.SafeAreaProvider",
  "GestureHandler.GestureHandlerRootView",
  "BottomSheet.BottomSheetModalProvider",
  "AppNavigator.MainNavigator",
  "ReactNative.Linking",
  "ReactNative.AppState",
  "ReactNative.TouchableOpacity",
  "React.jsx",
  "React.jsxs",
];
for (const required of rootComponentRequired) {
  if (!axiosErrors.source.includes(required)) errors.push("Module 1275: missing root component repair: " + required);
}
for (const forbidden of [
  "import * as ReactNative from",
  "InitialComponent(dependencyMap[",
  "RN.",
]) {
  if (axiosErrors.source.includes(forbidden)) errors.push("Module 1275: unresolved root component artifact: " + forbidden);
}

const jsxRuntime = readModule(706);
for (const required of [
  'import React from "module_15" /* 15 */;',
  "React.createElement(type, config)",
  "const Fragment = React.Fragment;",
  "const jsxs = jsx;",
]) {
  if (!jsxRuntime.source.includes(required)) errors.push("Module 706: missing legacy JSX runtime adapter: " + required);
}
for (const forbidden of ["module_707", "react.transitional.element"]) {
  if (jsxRuntime.source.includes(forbidden)) errors.push("Module 706: React 19 JSX runtime artifact remains: " + forbidden);
}

const reactRuntime = readModule(15);
for (const required of [
  'import React from "react";',
  'export * from "react";',
  "const ReactCompat = Object.assign({}, React, { useSyncExternalStore",
  "export default ReactCompat;",
]) {
  if (!reactRuntime.source.includes(required)) errors.push("Module 15: missing legacy React adapter: " + required);
}
const reactNativeRuntime = readModule(497);
for (const required of [
  'import ReactNative from "react-native";',
  "export default ReactNative;",
]) {
  if (!reactNativeRuntime.source.includes(required)) errors.push("Module 497: missing legacy React Native adapter: " + required);
}
const reanimatedTestHooks = readModule(1835);
for (const required of ["global.expect", "globalThis.jest", "setUpTests"]) {
  if (!reanimatedTestHooks.source.includes(required)) errors.push("Module 1835: missing guarded Jest hook: " + required);
}
const testSetupStart = reanimatedTestHooks.source.indexOf("export function setUpTests()");
for (const testImport of ['require("expect")', 'require("@jest/globals")']) {
  const importAt = reanimatedTestHooks.source.indexOf(testImport);
  if (testSetupStart < 0 || importAt < testSetupStart) errors.push("Module 1835: Jest helper import is outside setUpTests: " + testImport);
}

const mUtils = readModule(1319);
for (const required of [
  "const MUtils = react_native.NativeModules.MUtils;",
  "export async function getM()",
  "return await MUtils.getM();",
  "export async function setM(value)",
  "return await MUtils.setM(value);",
  "MUtils.resetM();",
]) {
  if (!mUtils.source.includes(required)) errors.push("Module 1319: missing MUtils bridge contract: " + required);
}
for (const forbidden of ["closure_2_1", "const tmp = m;", "let closure_0;"]) {
  if (mUtils.source.includes(forbidden)) errors.push("Module 1319: unresolved MUtils artifact: " + forbidden);
}

const navigation = readModule(2696);
for (const required of [
  "const NavigationUtils = react_native.NativeModules.NavigationUtils;",
  "const byBuildType = _mod1149.getByBuildType({ bonus: false, appstartIOS: true",
  "export async function getInitialLink()",
  "return await NavigationUtils.getInitialLink();",
  "export async function clearInitialLink()",
  "return await NavigationUtils.clearInitialLink();",
  'return "RN_VIEW";',
  "return await NavigationUtils.getCurrentView();",
]) {
  if (!navigation.source.includes(required)) errors.push("Module 2696: missing NavigationUtils bridge contract: " + required);
}
for (const forbidden of ["closure_2_1", "closure_2_2", "let initialLink;", "let currentView;"]) {
  if (navigation.source.includes(forbidden)) errors.push("Module 2696: unresolved NavigationUtils artifact: " + forbidden);
}

const flashListFallback = readModule(3030);
if (!flashListFallback.source.includes("export const FlashList = null;")) {
  errors.push("Module 3030: optional FlashList fallback is not restored");
}
for (const forbidden of ["require(dependencyMap[0])", "globalThis.__r"]) {
  if (flashListFallback.source.includes(forbidden)) errors.push("Module 3030: dynamic optional FlashList require remains: " + forbidden);
}
const bottomSheetFlashList = readModule(2502);
if (!bottomSheetFlashList.source.includes("const FlashList = null;")) {
  errors.push("Module 2502: optional BottomSheet FlashList fallback is not restored");
}
if (bottomSheetFlashList.source.includes("require(dependencyMap[5])")) {
  errors.push("Module 2502: dynamic optional FlashList require remains");
}

const profileId = readModule(2623);
for (const required of [
  'import * as ApiMethods from "module_2624" /* 2624 */;',
  "export async function getProfileId()",
  "const nativeId = await getProfileIdNative();",
  'module_1085.default.getItem("TRACKERS_KEY")',
  'const generated = "apb:" + ApiMethods.v4();',
  'module_1085.default.setItem("TRACKERS_KEY", generated)',
]) {
  if (!profileId.source.includes(required)) errors.push("Module 2623: missing profile-ID recovery: " + required);
}
for (const forbidden of ["closure_2_5", "closure_2_1", "dependencyMap[4]"]) {
  if (profileId.source.includes(forbidden)) errors.push("Module 2623: unresolved profile-ID decompiler alias: " + forbidden);
}

const yandexMetrica = readModule(1254);
for (const required of [
  "const authStore = YandexAppmetrica;",
  "_classCallCheck.default(this, YandexMetrica);",
  "authStore.activateWithApiKey(APPMETRICA_API_KEY)",
  "authStore.setUserProfileID(arg0)",
]) {
  if (!yandexMetrica.source.includes(required)) errors.push("Module 1254: missing YandexMetrica bridge recovery: " + required);
}
for (const forbidden of ["let authStore;", "YandexMetrica.default(this, YandexMetrica)"]) {
  if (yandexMetrica.source.includes(forbidden)) errors.push("Module 1254: unresolved YandexMetrica decompiler alias: " + forbidden);
}

const onEnter = readModule(2622);
for (const required of [
  'import ReactNative from "module_497" /* 497 */;',
  'import * as ApiState from "module_1152" /* 1152 */;',
  'import * as AppAnalytics from "module_1165" /* 1165 */;',
  'import * as ProfileUtils from "module_2623" /* 2623 */;',
  'import * as YandexMetrics from "module_1254" /* 1254 */;',
  'import * as GoogleSignin from "module_1367" /* 1367 */;',
  'import * as ApiRequests from "module_1083" /* 1083 */;',
  "async function syncWithCodePush()",
  "async function initAbTests()",
  "async function initAmplitude()",
  "async function initAppmetrica()",
  "export default async function onEnterApp(isResetLaunch, shouldResetData, resetDataStatus)",
  "await module_2565.default()",
  "return await module_2618.default()",
  'ReactNative.StatusBar.setBarStyle("dark-content")',
  "const openedFromPush = await module_2613.default.checkInitialNotification();",
]) {
  if (!onEnter.source.includes(required)) errors.push("Module 2622: missing onEnterApp startup restoration: " + required);
}
for (const forbidden of [
  "closure_2_5",
  "closure_2_1",
  "closure_2_8",
  "closure_0(dependencyMap[",
  "StatusBar = StatusBar.StatusBar",
  "obj.resume()",
  "closure_2_15",
  "closure_2_16",
]) {
  if (onEnter.source.includes(forbidden)) errors.push("Module 2622: unresolved startup decompiler artifact: " + forbidden);
}

const analytics = readModule(1165);
for (const required of [
  "react_native2.default.APPMETRICA_API_KEY",
  "YandexMetrica3.YandexMetrica",
  "if (c11)",
  "const tmp = c21;",
  "if (tmp)",
  "if (c20)",
  'c20 = (await _default.initSdk(obj))[0] === "Success";',
  "Types.identify(identify)",
  "Types.setUserId(String(arg0))",
  "Types.reset()",
  "c12 = arg0",
  "fn(null)",
  "fn(arg1)",
]) {
  if (!analytics.source.includes(required)) errors.push("Module 1165: missing restored analytics contract: " + required);
}
for (const forbidden of [
  "closure_2_7.default",
  "closure_0(dependencyMap[8])",
  "closure_2_11",
  "closure_2_21",
  "closure_2_20",
  'await _default.initSdk(obj)[0]',
  "closure_3_20",
  "closure_2_4.identify",
  "userId.setUserId(",
  "navigation.reset()",
  "let closure_12 = arg0",
  "obj.resume()",
  "closure_0 = fn",
]) {
  if (analytics.source.includes(forbidden)) errors.push("Module 1165: unresolved analytics decompiler artifact: " + forbidden);
}

const errorUtils = readModule(1161);
for (const required of [
  "const message = error.message.toLowerCase();",
  'timedOut = message.includes("timeout");',
  "const responseText = request.responseText.toLowerCase();",
  'timedOut = responseText.includes("timeout");',
]) {
  if (!errorUtils.source.includes(required)) errors.push("Module 1161: missing timeout predicate logic: " + required);
}
for (const forbidden of ["code = undefined;", "str.toLowerCase()", "str3.toLowerCase()"]) {
  if (errorUtils.source.includes(forbidden)) errors.push("Module 1161: unrepaired timeout decompiler artifact: " + forbidden);
}

if (errors.length) {
  console.error("Recovered JS repair contracts: FAILED");
  for (const error of errors) console.error(" - " + error);
  process.exit(1);
}
console.log("Recovered JS repair contracts: OK");
console.log(JSON.stringify(counts, null, 2));
