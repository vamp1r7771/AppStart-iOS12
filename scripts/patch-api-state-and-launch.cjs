#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-api-state-and-launch.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((item) => item.endsWith(".js"));

function findModule(moduleId) {
  const pattern = new RegExp("^// Module ID: " + moduleId + "\\s*$", "m");
  const matches = files.filter((name) => pattern.test(fs.readFileSync(path.join(root, name), "utf8")));
  if (matches.length !== 1) throw new Error("Module " + moduleId + ": expected one source file, found " + matches.length);
  return path.join(root, matches[0]);
}
function replaceOnce(file, before, after, label) {
  const source = fs.readFileSync(file, "utf8");
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ": expected one recovered pattern, found " + count);
  fs.writeFileSync(file, source.replace(before, after));
}

const apiState = findModule(1152);
const statePatches = [
  ["const DEFAULT_ORIGINAL_COUNTRY = CAN_SHOW_HIDDEN_SETTINGS.DEFAULT_ORIGINAL_COUNTRY;",
   "let DEFAULT_ORIGINAL_COUNTRY = CAN_SHOW_HIDDEN_SETTINGS.DEFAULT_ORIGINAL_COUNTRY;", "mutable original country"],
  ["export function setUserApiMethods(api_methods) {\n  let closure_5 = api_methods;\n}",
   "export function setUserApiMethods(api_methods) {\n  c5 = api_methods;\n}", "setUserApiMethods"],
  ["export function setUserRegistrationDate(time) {\n  let closure_6 = time;\n}",
   "export function setUserRegistrationDate(time) {\n  c6 = time;\n}", "setUserRegistrationDate"],
  ["export function setOriginalCountry(DEFAULT_ORIGINAL_COUNTRY) {\n  let closure_7 = DEFAULT_ORIGINAL_COUNTRY;\n}",
   "export function setOriginalCountry(country) {\n  DEFAULT_ORIGINAL_COUNTRY = country;\n}", "setOriginalCountry"],
  ["export function setDrmDeviceIdForRequest(defaultResult) {\n  let closure_8 = defaultResult;\n}",
   "export function setDrmDeviceIdForRequest(defaultResult) {\n  c8 = defaultResult;\n}", "setDrmDeviceIdForRequest"],
  ["export function setDeviceTokenForRequest(arg0) {\n  let closure_9 = arg0;\n}",
   "export function setDeviceTokenForRequest(arg0) {\n  c9 = arg0;\n}", "setDeviceTokenForRequest"],
  ["export function setTimeoutValueForRequest(timeoutForDomains) {\n  let closure_10 = timeoutForDomains;\n}",
   "export function setTimeoutValueForRequest(timeoutForDomains) {\n  c10 = timeoutForDomains;\n}", "setTimeoutValueForRequest"],
  ["export function setSecret2ForRequest(arg0) {\n  let c11;\n  let c12;\n  ({ secret2: c11, isInitialSecret2: c12 } = arg0);\n}",
   "export function setSecret2ForRequest(arg0) {\n  c11 = arg0 && arg0.secret2;\n  c12 = arg0 && arg0.isInitialSecret2;\n}", "setSecret2ForRequest"],
  ["export function getSecret2ForRequest() {\n  return { secret2, isInitialSecret2 };\n}",
   "export function getSecret2ForRequest() {\n  return { secret2: c11, isInitialSecret2: c12 };\n}", "getSecret2ForRequest"],
  ["export function setJsUpdateVersion(label) {\n  let closure_13 = label;\n}",
   "export function setJsUpdateVersion(label) {\n  c13 = label;\n}", "setJsUpdateVersion"],
  ["export function setResetDataSecret(secret) {\n  let closure_14 = secret;\n}",
   "export function setResetDataSecret(secret) {\n  c14 = secret;\n}", "setResetDataSecret"],
  ["export function setOAuthData(arg0) {\n  let closure_15 = arg0;\n}",
   "export function setOAuthData(arg0) {\n  c15 = arg0;\n}", "setOAuthData"],
  ["export function setAmplitudeApiKey(amplitudeApiKey) {\n  let closure_16 = amplitudeApiKey;\n}",
   "export function setAmplitudeApiKey(amplitudeApiKey) {\n  c16 = amplitudeApiKey;\n}", "setAmplitudeApiKey"],
];
for (const [before, after, label] of statePatches) replaceOnce(apiState, before, after, label);

const launch = findModule(1368);
const source = fs.readFileSync(launch, "utf8");
const importAnchor = 'import react_native from "react-native" /* 497 */;';
if (source.split(importAnchor).length - 1 !== 1) throw new Error("module 1368 React Native import anchor mismatch");
fs.writeFileSync(launch, source.replace(importAnchor, importAnchor + '\nimport * as ApiMethods from "module_1152" /* 1152 */;'));

replaceOnce(launch,
`closure_0 = _asyncToGenerator.default(async (arg0) => {
    let dw;
    let lsa;
    let oaw;
    if (obj) {
      return obj.resume();
    } else {
      const userApiMethods = closure_0(dependencyMap[3]).getUserApiMethods();
      if (userApiMethods !== null) {
        ({ lsa, dw, oaw } = userApiMethods);
        if (lsa) {
          if (dw) {
            if (oaw) {
              const AppUtils = react_native.NativeModules.AppUtils;
              return AppUtils.check(arg0, lsa, dw, oaw);
            }
          }
        }
      }
      return false;
    }
  });`,
`closure_0 = _asyncToGenerator.default(async (arg0) => {
    let dw;
    let lsa;
    let oaw;
    const userApiMethods = ApiMethods.getUserApiMethods();
    if (userApiMethods != null) {
      ({ lsa, dw, oaw } = userApiMethods);
      if (lsa && dw && oaw) {
        const AppUtils = react_native.NativeModules.AppUtils;
        return await AppUtils.check(arg0, lsa, dw, oaw);
      }
    }
    return false;
  });`, "launchByBundleId");

replaceOnce(launch,
`closure_0 = _asyncToGenerator.default(async (arg0, arg1) => {
    let dw;
    let lsa;
    let oaw;
    if (obj) {
      return obj.resume();
    } else {
      ({ lsa, dw, oaw } = arg1);
      if (lsa) {
        if (dw) {
          if (oaw) {
            const AppUtils = react_native.NativeModules.AppUtils;
            return AppUtils.check(arg0, lsa, dw, oaw);
          }
        }
      }
      return false;
    }
  });`,
`closure_0 = _asyncToGenerator.default(async (arg0, arg1) => {
    let dw;
    let lsa;
    let oaw;
    ({ lsa, dw, oaw } = arg1 || {});
    if (lsa && dw && oaw) {
      const AppUtils = react_native.NativeModules.AppUtils;
      return await AppUtils.check(arg0, lsa, dw, oaw);
    }
    return false;
  });`, "launchByBundleIdAndApiMethods");

console.log("Repaired 12 API-state getters/setters and both AppUtils launch wrappers");
