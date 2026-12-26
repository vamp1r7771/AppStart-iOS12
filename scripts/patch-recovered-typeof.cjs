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
console.log("Patched and verified recovered module_9.js (_typeof).");
// The recovered toPropertyKey module incorrectly dereferences .default on
// an import that Metro already resolves to the default-exported function.
// This is the exact expression mapped to Hermes crash offset 150481.
const keyCandidates = fs.readdirSync(root).filter(name => name.endsWith(".js")).map(name => path.join(root, name)).filter(file => {
  const source = fs.readFileSync(file, "utf8");
  const lines = source.split(String.fromCharCode(10)).map(line => line.trim());
  return lines.includes("// Module ID: 7") && lines.includes("// Name: toPropertyKey");
});
if (keyCandidates.length !== 1) throw new Error("Expected exactly one recovered toPropertyKey module (ID 7), found " + keyCandidates.length);
const keyFile = keyCandidates[0];
let keySource = fs.readFileSync(keyFile, "utf8");
const typeofImport = keySource.match(/import\s+_typeof\s+from\s+["']([^"']+)["']\s*\/\*\s*9\s*\*\//);
if (!typeofImport || !["_typeof", "module_9", "./module_9", "module_9.js", "./module_9.js"].includes(typeofImport[1])) throw new Error("Unexpected module_7 _typeof import/dependency ID; refusing an unverified rewrite.");
if (keySource.includes("APPSTART_IOS12_DIRECT_TYPEOF_CALL")) {
  console.log("Recovered toPropertyKey direct-call patch already present.");
} else {
  const badCall = "obj.default(tmp)";
  const count = keySource.split(badCall).length - 1;
  if (count !== 1) throw new Error("Expected exactly one obj.default(tmp) call in module_7, found " + count);
  keySource = keySource.replace(badCall, "obj(tmp)");
  keySource = keySource.replace("// Module ID: 7", "// Module ID: 7\n// APPSTART_IOS12_DIRECT_TYPEOF_CALL");
  fs.writeFileSync(keyFile, keySource, "utf8");
  const verifyKey = fs.readFileSync(keyFile, "utf8");
  if (!verifyKey.includes("APPSTART_IOS12_DIRECT_TYPEOF_CALL") || !verifyKey.includes("obj(tmp)") || verifyKey.includes(badCall)) {
    throw new Error("Recovered toPropertyKey direct-call patch verification failed.");
  }
  console.log("Patched and verified module_7.js to call the imported _typeof function directly.");
}
