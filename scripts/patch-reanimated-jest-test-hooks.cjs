#!/usr/bin/env node
"use strict";

// Validate the recovered Reanimated test helpers. The inspected module uses
// globalThis.jest/globalThis.expect only inside test-only functions; it does
// not import Jest packages and needs no production rewrite.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-reanimated-jest-test-hooks.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\/\/ Module ID: 1835\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1835: expected one file, found " + matches.length);
const source = fs.readFileSync(path.join(root, matches[0]), "utf8");
for (const required of ["globalThis.jest", "globalThis.expect", "export function setUpTests()"]) {
  if (!source.includes(required)) throw new Error("Module 1835: expected test-only global is missing: " + required);
}
for (const forbidden of ['require("expect")', 'require("@jest/globals")']) {
  if (source.includes(forbidden)) throw new Error("Module 1835: unexpected production Jest import: " + forbidden);
}
console.log("Reanimated test helpers validated: Jest globals are lazy and no Jest package is bundled");
