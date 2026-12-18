#!/usr/bin/env node
"use strict";

// Restore the app-activation dependencies in AppStart module 1275.
// Hermes functions 17384 and 17386 identify dependency slots 42 and 48:
// 42 -> CAN_SHOW_HIDDEN_SETTINGS (module 1150)
// 48 -> syncAppStoreState (module 2563)
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-app-root-activation.cjs <modules-directory>");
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
  'import _mod2696 from "module_2696" /* 2696 */;',
  'import _mod2696 from "module_2696" /* 2696 */;\nimport * as AppActivation from "module_2563" /* 2563 */;',
  "app activation namespace import"
);
replaceOnce(
  "if (runAndWait(dependencyMap[42]).CAN_SHOW_HIDDEN_SETTINGS) {",
  "if (CAN_SHOW_HIDDEN_SETTINGS2.CAN_SHOW_HIDDEN_SETTINGS) {",
  "hidden-settings activation guard"
);
replaceOnce(
  "await arg0.runAndWait(() => runAndWait(dependencyMap[48]).syncAppStoreState());",
  "await arg0.runAndWait(() => AppActivation.syncAppStoreState());",
  "app-store activation sync"
);
fs.writeFileSync(file, source);
console.log("Restored AppStart app-activation imports from modules 1150 and 2563");
