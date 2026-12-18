#!/usr/bin/env node
"use strict";

// Shopify FlashList is optional in the recovered Bottom Sheet integration.
// Hermes decompilation turns the optional Metro package lookup into dynamic
// dependencyMap requires that Metro cannot statically bundle. Preserve the
// package's intended "install FlashList first" render-time error.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-optional-flash-list.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
function moduleFile(id) {
  const marker = new RegExp("^// Module ID: " + id + "\\s*$", "m");
  const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
  if (matches.length !== 1) throw new Error("Module " + id + ": expected one file, found " + matches.length);
  return path.join(root, matches[0]);
}
function replaceOnce(source, before, after, label) {
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ": expected one occurrence, found " + count);
  return source.replace(before, after);
}
{
  const file = moduleFile(3030);
  let source = fs.readFileSync(file, "utf8");
  const before = [
    "const require = globalThis.__r;",
    "",
    "try {",
    "  exports.FlashList = require(dependencyMap[0]).FlashList;",
    "} catch (err) {",
    "  exports.FlashList = null;",
    "}",
    "",
    "export const FlashList = null;"
  ].join("\n");
  source = replaceOnce(source, before, "export const FlashList = null;", "optional FlashList module 3030");
  fs.writeFileSync(file, source);
}
{
  const file = moduleFile(2502);
  let source = fs.readFileSync(file, "utf8");
  source = replaceOnce(source, "  const FlashList = require(dependencyMap[5]);", "  const FlashList = null;", "BottomSheetFlashList optional lookup");
  if (source.includes("require(dependencyMap[5])")) {
    throw new Error("Module 2502: dynamic FlashList lookup remains");
  }
  fs.writeFileSync(file, source);
}
console.log("Removed optional FlashList dynamic Metro requires; retained BottomSheet's explicit missing-package error");
