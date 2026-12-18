#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-codepush-wrapper.cjs <modules-directory>");
  process.exit(2);
}

const files = fs.readdirSync(root).filter((item) => item.endsWith(".js"));
const pattern = /^\/\/ Module ID: 1065\s*$/m;
const matches = files.filter((name) => pattern.test(fs.readFileSync(path.join(root, name), "utf8")));
if (matches.length !== 1) throw new Error("CodePush module 1065: expected one source file, found " + matches.length);

const file = path.join(root, matches[0]);
const source = fs.readFileSync(file, "utf8");
const before = `async function _restartApp() {
  let defaultResult;
  if (obj) {
    return obj.resume();
  } else {
    let flag = false;
    if (arguments.length > 0) {
      flag = false;
      if (arguments[0] !== undefined) {
        flag = arguments[0];
      }
    }
    CodePush.restartApp(flag);
  }
}`;
const after = `async function _restartApp() {
  let flag = false;
  if (arguments.length > 0 && arguments[0] !== undefined) {
    flag = arguments[0];
  }
  CodePush.restartApp(flag);
}`;
const count = source.split(before).length - 1;
if (count !== 1) throw new Error("CodePush _restartApp: expected one recovered pattern, found " + count);
fs.writeFileSync(file, source.replace(before, after));
console.log("Repaired CodePush _restartApp wrapper");
