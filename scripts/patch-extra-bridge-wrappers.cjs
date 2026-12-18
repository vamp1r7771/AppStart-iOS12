#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-extra-bridge-wrappers.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root).filter((item) => item.endsWith(".js"));

function patch(moduleId, before, after, label) {
  const pattern = new RegExp("^// Module ID: " + moduleId + "\\s*$", "m");
  const matches = files.filter((name) => pattern.test(fs.readFileSync(path.join(root, name), "utf8")));
  if (matches.length !== 1) throw new Error("Module " + moduleId + ": expected one file, found " + matches.length);
  const file = path.join(root, matches[0]);
  const source = fs.readFileSync(file, "utf8");
  const count = source.split(before).length - 1;
  if (count !== 1) throw new Error(label + ": expected one recovered pattern, found " + count);
  fs.writeFileSync(file, source.replace(before, after));
}

patch(1157,
  `closure_0 = _asyncToGenerator.default(async () => {
    if (obj) {
      return obj.resume();
    } else {
      return closure_2_1.default.APP_SECRET || "";
    }
  });`,
  'closure_0 = _asyncToGenerator.default(async () => react_native2.default.APP_SECRET || "");',
  "RNCConfigModule.APP_SECRET"
);
patch(2653,
  "closure_0 = _asyncToGenerator.default(async () => await closure_2_1.getString());",
  "closure_0 = _asyncToGenerator.default(async () => await ClipboardUtils.getString());",
  "ClipboardUtils.getString"
);
patch(3247,
  `closure_0 = _asyncToGenerator.default(async () => {
    for (const item10004 of closure_2_2) {
      if (await closure_2_1.default(item10004)) {
        obj.return();
        let flag = true;
        return true;
      }
    }
    return false;
  });`,
  `closure_0 = _asyncToGenerator.default(async () => {
    for (const item10004 of closure_2) {
      if (await launchByBundleIdAndApiMethods.default(item10004)) {
        return true;
      }
    }
    return false;
  });`,
  "checkSwitchers"
);

console.log("Restored Config secret, ClipboardUtils.getString, and the store-switcher scan");
