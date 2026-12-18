#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-mutils-module.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\/\/ Module ID: 1319\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1319: expected one file, found " + matches.length);
const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
function replaceOnce(before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ": expected one source block, found " + count);
  source = source.replace(before, after);
}
const getBefore = [
  "export const getM = (() => {",
  "  let closure_0;",
  "  let closure_1;",
  "  _asyncToGenerator = _asyncToGenerator.default(async () => {",
  "    const tmp = m;",
  "    if (tmp) {",
  "      return await closure_2_1.getM();",
  "    } else {",
  "      return false;",
  "    }",
  "  });",
  "  return function getM() {",
  "    return closure_0(...arguments);",
  "  };",
  "})();"
].join("\n");
const getAfter = [
  "export async function getM() {",
  "  if (!MUtils) return false;",
  "  return await MUtils.getM();",
  "}"
].join("\n");
replaceOnce(getBefore, getAfter, "getM Hermes closure");
const setBefore = [
  "export const setM = (() => {",
  "  let closure_0;",
  "  let closure_1;",
  "  _asyncToGenerator = _asyncToGenerator.default(async (arg0) => {",
  "    const tmp = m;",
  "    if (tmp) {",
  "      return await closure_2_1.setM(arg0);",
  "    } else {",
  "      return false;",
  "    }",
  "  });",
  "  return function setM(arg0) {",
  "    return closure_0(...arguments);",
  "  };",
  "})();"
].join("\n");
const setAfter = [
  "export async function setM(value) {",
  "  if (!MUtils) return false;",
  "  return await MUtils.setM(value);",
  "}"
].join("\n");
replaceOnce(setBefore, setAfter, "setM Hermes closure");
if (source.includes("closure_2_1") || source.includes("const tmp = m;")) {
  throw new Error("Module 1319: unresolved MUtils placeholder remains");
}
fs.writeFileSync(file, source);
console.log("Restored MUtils getM/setM wrappers from Hermes functions 17898 and 17902");
