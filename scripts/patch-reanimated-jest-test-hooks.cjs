#!/usr/bin/env node
"use strict";

// Remove test-runner package fallbacks from the recovered Reanimated test helper.
// Metro resolves require() calls even inside test-only functions; the Jest
// environment must provide global.expect instead.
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
const requiredGlobals = ["globalThis.jest", "global.expect", "export function setUpTests()"];
for (const required of requiredGlobals) {
  if (!source.includes(required)) throw new Error("Module 1835: expected test-only global missing: " + required);
}
const setupFallback = [
  "    let _default = global.expect;",
  "    if (_default === undefined) {",
  '      const tmp4 = require("expect");',
  "      let expect = tmp4;",
  '      if (typeof tmp4 === "object") {',
  '        expect = require("@jest/globals").expect;',
  "      }",
  "      if (expect === undefined) {",
  "        _default = tmp4.default;",
  "      } else {",
  "        _default = expect;",
  "      }",
  "    }",
].join("\n");
const replacement = [
  "    let _default = global.expect;",
  "    if (_default === undefined) {",
  '      throw new ReanimatedError.ReanimatedError("setUpTests requires global.expect in a Jest environment.");',
  "    }",
].join("\n");
if (source.includes(setupFallback)) {
  fs.writeFileSync(path.join(root, matches[0]), source.replace(setupFallback, replacement));
} else if (source.includes('require("expect")') || source.includes('require("@jest/globals")')) {
  throw new Error("Module 1835: unexpected Jest require() layout; refusing partial patch");
}
const finalSource = fs.readFileSync(path.join(root, matches[0]), "utf8");
for (const testImport of ['require("expect")', 'require("@jest/globals")']) {
  if (finalSource.includes(testImport)) throw new Error("Module 1835: unresolved Metro test dependency: " + testImport);
}
if (!finalSource.includes("setUpTests requires global.expect in a Jest environment.")) {
  throw new Error("Module 1835: explicit global.expect guard missing");
}
console.log("Reanimated test helpers patched: Jest packages removed from Metro graph");
