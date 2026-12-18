#!/usr/bin/env node
"use strict";

// Hermes extracted a React 19 JSX runtime that creates
// Symbol.for("react.transitional.element") values. The iOS 12 port must use
// the selected legacy React package's createElement/Fragment implementation.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-legacy-jsx-runtime.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\/\/ Module ID: 706\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 706: expected one file, found " + matches.length);
const file = path.join(root, matches[0]);
const original = fs.readFileSync(file, "utf8");
if (!original.includes('import _mod707 from "module_707" /* 707 */;')) {
  throw new Error("Module 706: unexpected source; refusing to overwrite an unknown JSX runtime");
}
const replacement = [
  "// Module ID: 706",
  "// Name: Fragment",
  "// Dependencies: [15]",
  "// Exports: default",
  "",
  'import React from "module_15" /* 15 */;',
  "",
  "function jsx(type, props, key) {",
  "  const config = props == null ? {} : { ...props };",
  "  if (key !== undefined) config.key = key;",
  "  return React.createElement(type, config);",
  "}",
  "const jsxs = jsx;",
  "const Fragment = React.Fragment;",
  "const runtime = { ...React, jsx, jsxs, Fragment };",
  "export default runtime;",
  "",
].join("\n");
fs.writeFileSync(file, replacement);
console.log("Patched React JSX runtime to use the selected React package element type");
