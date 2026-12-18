#!/usr/bin/env node
"use strict";

// In module 1064, the recovered dependency 706 is the Fragment wrapper whose
// default export is module 707 (the jsx/jsxs/Fragment runtime). The decompiler
// named the import Fragment but later referenced it as React2, while also
// destructuring into the imported binding. Restore the coherent namespace.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-root-jsx-runtime.cjs <modules-directory>");
  process.exit(2);
}

const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const matches = files.filter((name) => /^\/\/ Module ID: 1064\s*$/m.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Root module 1064: expected one file, found " + matches.length);

const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
function replaceOnce(before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ": expected one occurrence, found " + count);
  source = source.replace(before, after);
}

replaceOnce(
  'import Fragment from "Fragment" /* 706 */;',
  'import React2 from "Fragment" /* 706 */;',
  "JSX runtime import alias"
);
replaceOnce(
  "      let jsxs;\n      const self = this;",
  "      let jsxs, Fragment;\n      const self = this;",
  "JSX runtime local Fragment binding"
);
if (!/\bReact2\.jsx\s*\(/.test(source) || !/\bReact2\.jsxs\s*\(/.test(source)) {
  throw new Error("Root module 1064 is missing expected JSX runtime calls");
}
fs.writeFileSync(file, source);
console.log("Restored module 1064 JSX runtime alias to dependency 706 (module 707)");
