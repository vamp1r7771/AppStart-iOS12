#!/usr/bin/env node
"use strict";

// Restore the three regular-expression captures recorded in Hermes function
// 17860: re2 is the URL parser, re3 validates a query search string, and re4
// validates individual key=value parts. Nested functions 17861/17864/17866
// capture those exact lexical variables.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-url-utils-regex-bindings.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\/\/ Module ID: 1316\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1316: expected one file, found " + matches.length);

const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
function replaceOnce(before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ": expected one occurrence, found " + count);
  source = source.replace(before, after);
}

replaceOnce("if (regex2.test(str)) {", "if (re3.test(str)) {", "query search regex");
replaceOnce("const found = parts.filter((item) => regex.test(item));", "const found = parts.filter((item) => re4.test(item));", "query part regex");
replaceOnce("const match = str.match(closure_2);", "const match = str.match(re2);", "URL parse regex");
replaceOnce("return regex.test(url);", "return re2.test(url);", "URL validation regex");

fs.writeFileSync(file, source);
console.log("Restored module 1316 regex bindings from Hermes function 17860");
