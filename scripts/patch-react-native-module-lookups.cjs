#!/usr/bin/env node
"use strict";

// Correct a decompiler-generated doubled NativeModules property when the
// module has an explicit React Native namespace import in that same file.
const fs = require("fs");
const path = require("path");

const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-react-native-module-lookups.cjs <modules-directory>");
  process.exit(2);
}

let changedFiles = 0;
let changedLookups = 0;
const unsafe = [];

for (const name of fs.readdirSync(root).filter((item) => item.endsWith(".js")).sort()) {
  const file = path.join(root, name);
  const source = fs.readFileSync(file, "utf8");
  const count = source.split("NativeModules.NativeModules.").length - 1;
  if (!count) continue;
  if (!/import\s+react_native\s+from\s+["']react-native["']/.test(source)) {
    unsafe.push(name + ": nested NativeModules lookup has no react_native import alias");
    continue;
  }
  const updated = source.replace(/NativeModules\.NativeModules\./g, "react_native.NativeModules.");
  if (/NativeModules\.NativeModules\./.test(updated)) {
    unsafe.push(name + ": unresolved nested NativeModules lookup remains");
    continue;
  }
  fs.writeFileSync(file, updated);
  changedFiles += 1;
  changedLookups += count;
}

if (unsafe.length) {
  console.error(unsafe.join("\n"));
  process.exit(1);
}
console.log("Repaired React Native NativeModules lookups: " + changedLookups + " in " + changedFiles + " modules");
