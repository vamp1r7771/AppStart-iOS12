#!/usr/bin/env node
"use strict";
const fs=require("fs"),path=require("path"),root=process.argv[2];
if(!root||!fs.existsSync(root)||!fs.statSync(root).isDirectory()) throw new Error("Usage: patch-app-on-enter-module.cjs <modules-directory>");
const files=fs.readdirSync(root).filter(n=>n.endsWith(".js"));
const m=files.filter(n=>/^\/\/ Module ID: 2622\s*$/m.test(fs.readFileSync(path.join(root,n),"utf8")));
if(m.length!==1) throw new Error("Module 2622: expected one file");
const file=path.join(root,m[0]); let s=fs.readFileSync(file,"utf8");
const anchor='import module_1 from "module_1" /* 1 */;';
const imports=[
'import ReactNative from "module_497" /* 497 */;',
'import * as ApiState from "module_1152" /* 1152 */;',
'import * as AppAnalytics from "module_1165" /* 1165 */;',
'import * as ProfileUtils from "module_2623" /* 2623 */;',
'import * as YandexMetrics from "module_1254" /* 1254 */;',
'import * as GoogleSignin from "module_1367" /* 1367 */;',
'import * as ApiRequests from "module_1083" /* 1083 */;',
'import CAN_SHOW_HIDDEN_SETTINGS from "CAN_SHOW_HIDDEN_SETTINGS" /* 1150 */;'
].join("\n");
if(s.split(anchor).length-1!==1) throw new Error("Module 2622 import anchor mismatch");
s=s.replace(anchor,anchor+"\n"+imports);
const start=s.indexOf("let StatusBar;"), end=s.indexOf("export default (() => {");
if(start<0||end<0||end<=start) throw new Error("Module 2622 SDK setup range missing");
const helpers=[
"const _asyncToGenerator = module_1(_asyncToGenerator2);",
"const module_1065 = module_1(_mod1065);",
"const config = module_1(react_native);",
"const module_1145 = module_1(_mod1145);",
"const module_2566 = _interopRequireWildcard(_mod2566);",
"const module_2567 = module_1(_mod2567);",
"const module_1077 = module_1(_mod1077);",
"const module_1402 = module_1(_mod1402);",
"const OffersStore = module_1(OffersStore2);",
"const module_2613 = module_1(_mod2613);",
"const module_1369 = module_1(_mod1369);",
"const UserStore = module_1(UserStore2);",
"const module_2565 = module_1(_mod2565);",
"const module_2618 = module_1(_mod2618);",
"",
"async function syncWithCodePush() {",
"  const deploymentKey = config.default.CODEPUSH_DEPLOYMENT_KEY;",
"  if (!deploymentKey) return;",
"  const metadata = await module_1065.default.getUpdateMetadata();",
'  ApiState.setJsUpdateVersion(metadata && metadata.label ? metadata.label : "");',
"  module_1065.default.sync({ deploymentKey, mandatoryInstallMode: module_1065.default.InstallMode.ON_NEXT_RESTART });",
"}",
"",
"async function initAbTests() {",
"  if (!module_2567.default.loaded) return await module_2567.default.fetch();",
"}",
"",
"async function initAmplitude() {",
"  const apiKey = module_2567.default.appProperties.amplitudeApiKey;",
"  ApiState.setAmplitudeApiKey(apiKey);",
"  AppAnalytics.initAmplitudeSDK(apiKey);",
"  AppAnalytics.setShouldFlushAmplitudeEvents(true);",
"  await AppAnalytics.setAmplitudeUserProperties(module_2567.default.userProperties);",
"}",
"",
"async function initAppmetrica() {",
"  const apiKey = config.default.APPMETRICA_API_KEY;",
"  if (!apiKey) return;",
"  const profileId = await ProfileUtils.getProfileId();",
"  YandexMetrics.YandexMetrica.activateWithApiKey(apiKey);",
"  YandexMetrics.YandexMetrica.setUserProfileID(profileId);",
"  UserStore.default.setTrackingId(profileId);",
"}",
"",
"async function initializeAndroidStoreState() {}",
""
].join("\n");
s=s.slice(0,start)+helpers+"\n"+s.slice(end);
const mainStart=s.indexOf("export default (() => {");
if(mainStart<0) throw new Error("Module 2622 default export marker missing");
const main=[
"export default async function onEnterApp(isResetLaunch, shouldResetData, resetDataStatus) {",
"  await syncWithCodePush();",
"  GoogleSignin.initGoogleSignin();",
"  await AppAnalytics.initAppsFlyerSDK();",
"  await initAbTests();",
"  await initAmplitude();",
"  await initAppmetrica();",
"  AppAnalytics.initSingularSDK();",
"  await initializeAndroidStoreState();",
"  await ApiRequests.prepareDomainsListForRequests();",
"  module_1077.default.checkForUpdates();",
"  module_1077.default.checkOtherAppsInstalls();",
"  module_1077.default.checkIpAddress();",
"  OffersStore.default.checkQueryEventsSupport();",
"  await module_1402.default.fetchCurrentParams();",
"  await module_2566.weeklyActivity.initialize();",
"  await module_2566.pushNotifications.fetchSubscribedStatus();",
"  await module_2566.tutorial.fetchStep();",
"  await module_1369.default.fetchAppleMusicModalStatus();",
"  await module_1369.default.fetchForeignOffersTrackStatus();",
"  await module_1369.default.fetchWithdrawInstructionStatus();",
"  await module_1369.default.fetchWatchedStories();",
"  await OffersStore.default.restoreAppUsageMeasurements();",
'  ReactNative.StatusBar.setBarStyle("dark-content");',
"  const firstLaunch = !await module_2566.device.load() || isResetLaunch;",
"  if (module_2566.device.isHacked && !CAN_SHOW_HIDDEN_SETTINGS.CAN_SHOW_HIDDEN_SETTINGS) {",
'    module_2566.application.setApplicationError(module_1145.default.t("errors.device_hacked"));',
'    AppAnalytics.trackEventToAppmetrica("emulator_ios");',
'    module_2566.application.setInitialUserState("failed");',
'    return "error";',
"  }",
"  if (shouldResetData) {",
'    module_1077.default.setInitialUserState("reset");',
'    return "reset-data";',
"  }",
'  if (resetDataStatus === "ignored") AppAnalytics.trackEvents("deeplink_reset_ignored");',
"  if (firstLaunch) {",
'    AppAnalytics.trackEventToAmplitude("launch_first_time", {}, true);',
"    module_1077.default.setAppLaunchFirstTime(true);",
'    module_1077.default.setInitialUserState("new");',
'    return "onboarding";',
"  }",
"  const openedFromPush = await module_2613.default.checkInitialNotification();",
'  AppAnalytics.trackEvents("session_start", { opened_from_push: openedFromPush });',
"  const loginResult = await module_2565.default();",
"  if (loginResult && loginResult.canLogin) return await module_2618.default();",
'  module_1077.default.setInitialUserState("failed");',
'  return "error";',
"}",
""
].join("\n");
s=s.slice(0,mainStart)+main;
for(const bad of ["closure_2_5","closure_2_1","closure_2_8","closure_0(dependencyMap[","StatusBar = StatusBar.StatusBar","obj.resume()","closure_2_15","closure_2_16"]){if(s.includes(bad))throw new Error("Module 2622 unresolved artifact: "+bad);}
fs.writeFileSync(file,s); console.log("Restored AppStart onEnterApp flow from Hermes functions 30517-30537");
