#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-dynamic-module-requires.cjs <modules-directory>");
  process.exit(2);
}

let changedFiles = 0;
let changedCalls = 0;
for (const name of fs.readdirSync(root).filter((item) => item.endsWith(".js")).sort()) {
  const file = path.join(root, name);
  const source = fs.readFileSync(file, "utf8");
  const dependencyHeader = source.match(/^\/\/ Dependencies: \[(.*?)\]/m);
  if (!dependencyHeader) continue;
  const dependencies = (dependencyHeader[1].match(/\d+/g) || []).map(Number);
  let localChanges = 0;

  const updated = source.replace(
    /closure_0\s*\(\s*(dependencyMap|closure_2_1)\s*\[\s*(\d+)\s*\]\s*\)/g,
    (_match, _arrayName, indexText) => {
      const index = Number(indexText);
      if (!Number.isInteger(index) || index < 0 || index >= dependencies.length) {
        throw new Error(name + ": dynamic module dependency index out of range: " + index);
      }
      localChanges += 1;
      return "globalThis.__r(" + dependencies[index] + ")";
    }
  );

  if (localChanges) {
    fs.writeFileSync(file, updated);
    changedFiles += 1;
    changedCalls += localChanges;
  }
}
console.log("Repaired dynamic Metro module lookups: " + changedCalls + " in " + changedFiles + " modules");
