#!/usr/bin/env node
"use strict";

// Validate the recovered Reanimated test helpers. Module 1835 uses
// globalThis.jest/globalThis.expect only from test-only functions; no Jest
// package import is part of the production dependency graph.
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
for (const required of ["globalThis.jest", "global.expect", "export function setUpTests()"]) {
  if (!source.includes(required)) throw new Error("Module 1835: expected test-only global missing: " + required);
}
const setupIndex = source.indexOf("export function setUpTests()");
if (setupIndex < 0) throw new Error("Module 1835: setUpTests function missing");
const setupBody = source.slice(setupIndex);
for (const testImport of ['require("expect")', 'require("@jest/globals")']) {
  const importIndex = source.indexOf(testImport);
  if (importIndex < setupIndex || !setupBody.includes(testImport)) {
    throw new Error("Module 1835: Jest test helper import is not scoped to setUpTests: " + testImport);
  }
}
console.log("Reanimated test helpers validated: no Jest package leaked into app runtime");
