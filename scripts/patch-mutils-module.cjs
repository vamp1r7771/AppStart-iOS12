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
const marker = /^\\/\\/ Module ID: 1319\\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1319: expected one file, found " + matches.length);
const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");

function replaceExport(name, replacement) {
  const pattern = new RegExp(
    "export\\s+const\\s+" + name + "\\s*=\\s*\\(\\(\\)\\s*=>\\s*\\{[\\s\\S]*?\\n\\}\\)\\(\\);"
  );
  const matches = source.match(pattern);
  if (!matches || matches.length !== 1) {
    throw new Error(name + ": expected one exported Hermes closure, found " + (matches ? matches.length : 0));
  }
  source = source.replace(pattern, replacement);
}

replaceExport("getM", [
  "export async function getM() {",
  "  if (!MUtils) return false;",
  "  return await MUtils.getM();",
  "}"
].join("\n"));

replaceExport("setM", [
  "export async function setM(value) {",
  "  if (!MUtils) return false;",
  "  return await MUtils.setM(value);",
  "}"
].join("\n"));

if (source.includes("closure_2_1") || source.includes("const tmp = m;")) {
  throw new Error("Module 1319: unresolved MUtils placeholder remains");
}
fs.writeFileSync(file, source);
console.log("Restored MUtils getM/setM wrappers from Hermes functions 17898 and 17902");
