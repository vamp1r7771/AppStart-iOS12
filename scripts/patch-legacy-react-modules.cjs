#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-legacy-react-modules.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
function moduleFile(id) {
  const marker = new RegExp("^// Module ID: " + id + "\\\\s*$", "m");
  const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
  if (matches.length !== 1) throw new Error("Module " + id + ": expected one file, found " + matches.length);
  return path.join(root, matches[0]);
}

const reactFile = moduleFile(15);
const reactOriginal = fs.readFileSync(reactFile, "utf8");
if (!reactOriginal.includes('import react from "react" /* 16 */;')) {
  throw new Error("Module 15: unexpected React facade; refusing to replace it");
}
const reactReplacement = [
  "// Module ID: 15",
  "// Name: react",
  "// Dependencies: []",
  "// Exports: default, useSyncExternalStore, useInsertionEffect, useId, startTransition, useTransition, useDeferredValue, use",
  "",
  'import React from "react";',
  'export * from "react";',
  "",
  "const useSyncExternalStore = React.useSyncExternalStore || function useSyncExternalStore(subscribe, getSnapshot) {",
  "  const snapshotRef = React.useRef(getSnapshot);",
  "  snapshotRef.current = getSnapshot;",
  "  const [value, setValue] = React.useState(() => getSnapshot());",
  "  React.useEffect(() => {",
  "    const refresh = () => {",
  "      const next = snapshotRef.current();",
  "      setValue((previous) => Object.is(previous, next) ? previous : next);",
  "    };",
  "    const unsubscribe = subscribe(refresh);",
  "    refresh();",
  "    return typeof unsubscribe === 'function' ? unsubscribe : undefined;",
  "  }, [subscribe]);",
  "  return value;",
  "};",
  "const useInsertionEffect = React.useInsertionEffect || React.useLayoutEffect;",
  "let nextCompatId = 0;",
  "const useId = React.useId || function useId() {",
  "  const ref = React.useRef(null);",
  "  if (ref.current === null) ref.current = 'appstart-' + (++nextCompatId);",
  "  return ref.current;",
  "};",
  "const startTransition = React.startTransition || function startTransition(callback) { callback(); };",
  "const useTransition = React.useTransition || function useTransition() { return [false, function runImmediately(callback) { callback(); }]; };",
  "const useDeferredValue = React.useDeferredValue || function useDeferredValue(value) { return value; };",
  "const use = React.use || function use(value) {",
  "  if (value && typeof value.then === 'function') throw value;",
  "  return value;",
  "};",
  "const ReactCompat = Object.assign({}, React, { useSyncExternalStore, useInsertionEffect, useId, startTransition, useTransition, useDeferredValue, use });",
  "export { useSyncExternalStore, useInsertionEffect, useId, startTransition, useTransition, useDeferredValue, use };",
  "export default ReactCompat;",
  ""
].join("\n");
fs.writeFileSync(reactFile, reactReplacement);

const nativeFile = moduleFile(497);
const nativeOriginal = fs.readFileSync(nativeFile, "utf8");
if (!nativeOriginal.includes('Object.defineProperty(obj, "ActivityIndicator"')) {
  throw new Error("Module 497: unexpected React Native facade; refusing to replace it");
}
const nativeReplacement = [
  "// Module ID: 497",
  "// Name: react-native",
  "// Dependencies: []",
  "// Exports: default",
  "",
  'import ReactNative from "react-native";',
  "export default ReactNative;",
  ""
].join("\n");
fs.writeFileSync(nativeFile, nativeReplacement);
console.log("Replaced embedded React/RN facades with legacy shell packages and added React 16 hook fallbacks");
