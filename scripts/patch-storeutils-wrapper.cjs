#!/usr/bin/env node
"use strict";

// Restore the recovered StoreUtils wrapper from its observed React Native
// call-site contract and the iOS 12 compatibility module's exported methods.
const fs = require("fs");
const path = require("path");

const root = process.argv[2];
if (!root) {
  console.error("Usage: patch-storeutils-wrapper.cjs <modules-directory>");
  process.exit(2);
}
const file = path.join(root, "module_1370.js");
if (!fs.existsSync(file)) {
  console.error("module_1370.js not found");
  process.exit(1);
}

let source = fs.readFileSync(file, "utf8");
function replaceCount(oldText, newText, expected, label) {
  const count = source.split(oldText).length - 1;
  if (count !== expected) {
    throw new Error(label + ": expected " + expected + " matches, found " + count);
  }
  source = source.split(oldText).join(newText);
}

replaceCount(
  "const StoreUtils = NativeModules.NativeModules.StoreUtils;",
  "const StoreUtils = react_native.NativeModules.StoreUtils;",
  5,
  "StoreUtils native module lookup"
);
replaceCount(
  'if (typeof tmp3 === "object") {',
  'if (tmp2 !== null && typeof tmp2 === "object") {',
  1,
  "storefront result object guard"
);
replaceCount(
  'closure_0 = _asyncToGenerator.default(async (arg0) => obj ? obj.resume() : undefined);',
  'closure_0 = _asyncToGenerator.default(async (arg0) => {\n    const StoreUtils = react_native.NativeModules.StoreUtils;\n    return await StoreUtils.setActiveStore(arg0);\n  });',
  1,
  "setActiveStore wrapper"
);

if (/NativeModules\.NativeModules\.StoreUtils|obj\.resume\s*\(|typeof tmp3/.test(source)) {
  throw new Error("StoreUtils wrapper still contains a known decompiler artifact");
}
fs.writeFileSync(file, source);
console.log("Repaired StoreUtils wrapper: native lookup x5, object guard x1, setActiveStore x1");
