#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-reanimated-jest-test-hooks.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\\/\\/ Module ID: 1835\\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1835: expected one file, found " + matches.length);
const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
const before = [
  '      const tmp4 = require("expect");',
  "      let expect = tmp4;",
  '      if (typeof tmp4 === "object") {',
  '        expect = require("@jest/globals").expect;',
  "      }",
  "      if (expect === undefined) {",
  "        _default = tmp4.default;",
  "      } else {",
  "        _default = expect;",
  "      }"
].join("\\n");
const after = [
  "      const jestExpect = globalThis.expect;",
  '      if (typeof jestExpect !== "function" || typeof jestExpect.extend !== "function") {',
  '        throw new ReanimatedError.ReanimatedError("setUpTests requires Jest global expect.");',
  "      }",
  "      _default = jestExpect;"
].join("\\n");
const count = source.split(before).length - 1;
if (count !== 1) throw new Error("Module 1835: expected Jest require block once, found " + count);
source = source.replace(before, after);
if (source.includes('require("expect")') || source.includes('require("@jest/globals")')) {
  throw new Error("Module 1835: Jest package imports remain");
}
fs.writeFileSync(file, source);
console.log("Removed Reanimated Jest package imports from production module 1835");
