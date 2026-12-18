#!/usr/bin/env node
"use strict";

// AppAnalytics module 1165 repairs reconstructed from Hermes functions
// 14184, 14196-14218, 14226-14239 and 14240-14246.
// Captured environment slots map to imported React Native config and the
// module's own Amplitude/AppsFlyer/Singular initialization flags.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-app-analytics-module.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((name) => name.endsWith(".js"));
const marker = /^\/\/ Module ID: 1165\s*$/m;
const matches = files.filter((name) => marker.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("Module 1165: expected one file, found " + matches.length);

const file = path.join(root, matches[0]);
let source = fs.readFileSync(file, "utf8");
function replaceMany(before, after, expected, label) {
  const count = source.split(before).length - 1;
  if (count !== expected) throw new Error(label + ": expected " + expected + " matches, found " + count);
  source = source.split(before).join(after);
}
function replaceOnce(before, after, label) {
  replaceMany(before, after, 1, label);
}

// Environment slot 7 is the React Native config module (dependency 1076).
replaceMany("closure_2_7.default.", "react_native2.default.", 4, "React Native config reads");

// Dependency index 8 resolves to YandexMetrica (module 1254).
replaceMany(
  "closure_0(dependencyMap[8]).YandexMetrica",
  "YandexMetrica3.YandexMetrica",
  2,
  "Yandex Metrica namespace lookups"
);

// Captured environment flags are the module-level SDK readiness booleans.
replaceMany("closure_2_11", "c11", 5, "Amplitude SDK readiness flag");
replaceMany("closure_2_21", "c21", 1, "Singular SDK readiness flag");
replaceMany("closure_2_20", "c20", 1, "AppsFlyer SDK readiness flag");
replaceMany("closure_3_20", "c20", 1, "AppsFlyer UID readiness flag");

// Environment slot 4 is the Amplitude Types namespace (dependency 1166).
replaceMany("closure_2_4.identify", "Types.identify", 2, "Amplitude identify calls");
replaceOnce("userId.setUserId(String(arg0));", "Types.setUserId(String(arg0));", "Amplitude user ID setter");
replaceOnce("navigation.reset();", "Types.reset();", "Amplitude reset");

// The setter updates the captured outer flag, not a newly-created local.
replaceOnce(
  "export function setShouldFlushAmplitudeEvents(arg0) {\n  let closure_12 = arg0;\n}",
  "export function setShouldFlushAmplitudeEvents(arg0) {\n  c12 = arg0;\n}",
  "Amplitude flush flag setter"
);

// Hermes function 14212 stores its argument directly in environment slot 12.
if (/let closure_12 = arg0;/.test(source)) {
  throw new Error("setShouldFlushAmplitudeEvents still shadows its captured flag");
}

fs.writeFileSync(file, source);
console.log("Restored AppAnalytics module 1165 imports, SDK flags and Amplitude methods");
