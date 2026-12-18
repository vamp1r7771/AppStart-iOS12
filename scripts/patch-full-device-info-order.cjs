#!/usr/bin/env node
"use strict";

// Hermes function 14130 reads every one of the first 59 device-info methods
// through the imported DeviceInfo.default namespace. The decompiler emitted
// their calls before the temporary _default aliases were assigned. Rebind only
// those accesses in the recovered object literal; leave later initialized
// aliases (isLandscape, isEmulator, etc.) unchanged.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-full-device-info-order.cjs <modules-directory>");
  process.exit(2);
}

const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const matches = files.filter((name) => /^\/\/ Module ID: 1152\s*$/m.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1152: expected one file, found " + matches.length);

const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
function replaceOnce(before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ": expected one occurrence, found " + count);
  source = source.replace(before, after);
}

replaceOnce(
  'return str.replace(closure_18, "$1");',
  'return str.replace(re18, "$1");',
  "getDeviceLangShort regex reference"
);

const start = source.indexOf("    const obj = { androidId:");
if (start < 0) throw new Error("getFullDeviceInfo object literal start not found");
const end = source.indexOf(";\n    _default = DeviceInfo.default;", start);
if (end < 0) throw new Error("getFullDeviceInfo object literal end not found");

const literal = source.slice(start, end);
const matchesToReplace = literal.match(/\b_default\d*\./g) || [];
if (matchesToReplace.length !== 59) {
  throw new Error("Expected 59 pre-initialization DeviceInfo aliases, found " + matchesToReplace.length);
}
const repaired = literal.replace(/\b_default\d*\./g, "DeviceInfo.default.");
source = source.slice(0, start) + repaired + source.slice(end);
fs.writeFileSync(file, source);

console.log("Rebound 59 getFullDeviceInfo method calls to DeviceInfo.default (Hermes function 14130)");
