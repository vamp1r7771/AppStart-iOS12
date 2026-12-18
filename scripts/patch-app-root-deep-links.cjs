#!/usr/bin/env node
"use strict";

// Restore the remaining deep-link handler imports in AppStart module 1275.
// The numeric indexes are from its Hermes dependency array:
// 44 -> 1165 (analytics), 50 -> 1316 (URL utilities),
// 51 -> 1319 (MUtils), 52 -> 1152 (App state).
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-app-root-deep-links.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\/\/ Module ID: 1275\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1275: expected one file, found " + matches.length);

const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
function replaceOnce(before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ": expected one occurrence, found " + count);
  source = source.replace(before, after);
}

replaceOnce(
  'import unsetSingularUserId from "unsetSingularUserId" /* 1165 */;',
  'import unsetSingularUserId from "unsetSingularUserId" /* 1165 */;\nimport * as AppAnalytics from "module_1165" /* 1165 */;',
  "analytics namespace import"
);
replaceOnce(
  'import _mod1319 from "module_1319" /* 1319 */;',
  'import * as MUtils from "module_1319" /* 1319 */;',
  "MUtils namespace import"
);
replaceOnce(
  'import _mod1145 from "module_1145" /* 1145 */;',
  'import _mod1145 from "module_1145" /* 1145 */;\nimport * as AppUrlUtils from "module_1316" /* 1316 */;\nimport * as AppState from "module_1152" /* 1152 */;\nimport * as ApiRequests from "module_1083" /* 1083 */;',
  "URL and app-state namespace imports"
);

const expectations = [
  ["closure_0(dependencyMap[44])", 1, "analytics loader"],
  ["closure_0(dependencyMap[50])", 3, "URL utility loader"],
  ["closure_0(dependencyMap[52])", 2, "app-state loader"],
  ["closure_0(closure_2_1[51])", 1, "MUtils loader"],
  ["closure_0(closure_2_1[49])", 1, "request API loader"],
  ["_mod1319.resetM()", 1, "MUtils reset call"],
];
for (const [pattern, expected, label] of expectations) {
  const count = source.split(pattern).length - 1;
  if (count !== expected) throw new Error(label + ": expected " + expected + " matches, found " + count);
}
source = source.replace(/closure_0\(dependencyMap\[44\]\)/g, "AppAnalytics");
source = source.replace(/closure_0\(dependencyMap\[50\]\)/g, "AppUrlUtils");
source = source.replace(/closure_0\(dependencyMap\[52\]\)/g, "AppState");
source = source.replace(/closure_0\(closure_2_1\[51\]\)/g, "MUtils");
source = source.replace(/closure_0\(closure_2_1\[49\]\)/g, "ApiRequests");
source = source.replace("_mod1319.resetM()", "MUtils.resetM()");

fs.writeFileSync(file, source);
console.log("Restored AppStart deep-link imports from modules 1083, 1152, 1165, 1316 and 1319");
