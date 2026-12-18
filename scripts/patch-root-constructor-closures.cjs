#!/usr/bin/env node
"use strict";

// These aliases are grounded in Hermes function 12656 and nested closures
// 12659/12664: closure_1_2 is _classCallCheck, closure_1_11 is _callSuper,
// and closure_1_7.createRef is the imported React namespace's createRef.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-root-constructor-closures.cjs <modules-directory>");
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
  "defaultResult = closure_1_2.default(this, closure_0);",
  "defaultResult = _classCallCheck.default(this, App);",
  "class constructor guard"
);
replaceOnce(
  "tmp3 = closure_1_11(this, closure_0, items.concat(array));",
  "tmp3 = _callSuper(this, App, items.concat(array));",
  "React component super call"
);
replaceOnce(
  "tmp3.initialComponentRef = closure_1_7.createRef();",
  "tmp3.initialComponentRef = react.createRef();",
  "React createRef"
);
replaceOnce(
  "tmp3 = _callSuper(this, App, items.concat(array));\n      closure_0 = tmp3;",
  "tmp3 = _callSuper(this, App, items.concat(array));\n      const uiStore = tmp3;\n      closure_0 = tmp3;",
  "component instance state alias"
);

fs.writeFileSync(file, source);
console.log("Restored module 1064 constructor helpers and component-instance state alias");
