#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.resolve(process.argv[2] || "input/modules-js-fallback");
const candidates = fs.readdirSync(root).filter(name => name.endsWith(".js")).map(name => path.join(root, name)).filter(file => {
  const source = fs.readFileSync(file, "utf8");
  const lines = source.split(String.fromCharCode(10)).map(line => line.trim());
  return lines.includes("// Module ID: 9") && lines.includes("// Name: _typeof");
});
if (candidates.length !== 1) throw new Error("Expected exactly one recovered _typeof module (ID 9), found " + candidates.length);
const file = candidates[0];

const current = fs.readFileSync(file, "utf8");
if (current.includes("APPSTART_IOS12_SAFE_TYPEOF")) {
  console.log("Recovered _typeof compatibility patch already present.");
  process.exit(0);
}
if (!current.includes("function _typeof")) throw new Error("Unexpected recovered module_9.js; refusing an unverified rewrite.");

// The decompiler emitted an invalid temporary export object (tmp.exports)
// and an undefined local `exports`, making _typeof.default non-callable.
// Recreate the required Babel typeof semantics directly.
const replacement = [
  "// Module ID: 9",
  "// Name: _typeof",
  "// APPSTART_IOS12_SAFE_TYPEOF",
  "function _typeof(value) {",
  "  return typeof value === \"symbol\" ? \"symbol\" : typeof value;",
  "}",
  "",
  "export default _typeof;",
  ""
].join("\n");

fs.writeFileSync(file, replacement, "utf8");
const verify = fs.readFileSync(file, "utf8");
if (!verify.includes("APPSTART_IOS12_SAFE_TYPEOF") || !verify.includes("typeof value === \"symbol\"")) {
  throw new Error("Recovered _typeof compatibility patch verification failed.");
}
console.log("Patched and verified recovered module_9.js (_typeof).")
