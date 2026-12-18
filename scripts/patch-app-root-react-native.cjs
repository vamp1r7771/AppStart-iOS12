#!/usr/bin/env node
"use strict";

// Restore React Native facade and build-config aliases in module 1275.
// Hermes functions 17374, 17395, 17406 and 17409 establish module 497
// as the React Native facade and module 1076 as the RNCConfig default.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-app-root-react-native.cjs <modules-directory>");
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
function replaceOnce(before, after, label) {
  replaceMany(before, after, 1, label);
}

replaceOnce(
  'import react_native from "react-native" /* 1076 */;',
  'import react_native from "react-native" /* 1076 */;\nimport * as ReactNative from "module_497" /* 497 */;',
  "React Native facade import"
);
replaceMany("const Alert = react_native.Alert;", "const Alert = ReactNative.Alert;", 2, "React Native Alert references");
replaceOnce(
  "Linking = Linking.Linking;\n        Linking.openURL(combined);",
  "ReactNative.Linking.openURL(combined);",
  "React Native Linking call"
);
replaceOnce(
  "closure_2_10.default.APP_BUILD_TYPE",
  "react_native3.default.APP_BUILD_TYPE",
  "RNCConfig build type alias"
);
replaceOnce(
  "const InteractionManager = react_native.InteractionManager;",
  "const InteractionManager = ReactNative.InteractionManager;",
  "React Native InteractionManager reference"
);
fs.writeFileSync(file, source);
console.log("Restored module 1275 React Native facade, Linking and RNCConfig bindings");
