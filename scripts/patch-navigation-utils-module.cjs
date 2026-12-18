#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-navigation-utils-module.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\/\/ Module ID: 2696\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 2696: expected one file, found " + matches.length);
const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
function replaceBlock(startMarker, endMarker, replacement, label) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  if (start < 0 || end < 0 || end <= start) throw new Error(label + ": expected one ordered source block");
  if (source.indexOf(startMarker, start + startMarker.length) >= 0) {
    throw new Error(label + ": duplicate source marker");
  }
  source = source.slice(0, start) + replacement + "\n" + source.slice(end);
}
replaceBlock("export const getInitialLink = (() => {", "export const clearInitialLink = (() => {", [
  "export async function getInitialLink() {",
  '  if (!NavigationUtils || !byBuildType) return "";',
  "  return await NavigationUtils.getInitialLink();",
  "}"
].join("\n"), "getInitialLink Hermes closure");
replaceBlock("export const clearInitialLink = (() => {", "export function goToNativeViewIfExists() {", [
  "export async function clearInitialLink() {",
  "  if (!NavigationUtils || !byBuildType) return true;",
  "  return await NavigationUtils.clearInitialLink();",
  "}"
].join("\n"), "clearInitialLink Hermes closure");
replaceBlock("export const getCurrentView = (() => {", "export function resetCurrentView() {", [
  "export async function getCurrentView() {",
  '  if (!NavigationUtils) return "RN_VIEW";',
  "  return await NavigationUtils.getCurrentView();",
  "}"
].join("\n"), "getCurrentView Hermes closure");
for (const forbidden of ["closure_2_1", "closure_2_2", "let initialLink;", "let currentView;"]) {
  if (source.includes(forbidden)) throw new Error("Module 2696: unresolved NavigationUtils placeholder remains: " + forbidden);
}
fs.writeFileSync(file, source);
console.log("Restored NavigationUtils native bridge wrappers from Hermes functions 30984, 30988 and 30994");
