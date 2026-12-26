#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const helper = path.resolve(
  "node_modules/@babel/runtime/helpers/toPrimitive.js"
);
if (!fs.existsSync(helper)) {
  throw new Error("Installed Babel toPrimitive helper was not found: " + helper);
}

const original = fs.readFileSync(helper, "utf8");
if (original.includes("APPSTART_IOS12_SAFE_TO_PRIMITIVE")) {
  console.log("Babel toPrimitive compatibility patch already present.");
  process.exit(0);
}

// Patch only the exact helper shape observed in the iPhone 5s crash source map.
// The recovered app modules are not involved: this file is installed by npm.
if (
  !original.includes("function toPrimitive(t, e)") ||
  !original.includes("toPrimitive.call") ||
  !original.includes("function toPropertyKey")
) {
  throw new Error(
    "Unexpected @babel/runtime toPrimitive.js; refusing an unverified rewrite."
  );
}

const replacement = `// APPSTART_IOS12_SAFE_TO_PRIMITIVE
var _typeof = require("./typeof.js")["default"];
function toPrimitive(input, hint) {
  if ((typeof input !== "object" && typeof input !== "function") || input === null) {
    return input;
  }

  var exoticKey =
    typeof Symbol !== "undefined" && Symbol.toPrimitive
      ? Symbol.toPrimitive
      : undefined;

  if (exoticKey !== undefined) {
    var exoticMethod = input[exoticKey];
    if (exoticMethod !== undefined && exoticMethod !== null) {
      var exoticResult = input[exoticKey](hint || "default");
      if ((typeof exoticResult !== "object" && typeof exoticResult !== "function") || exoticResult === null) {
        return exoticResult;
      }
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
  }

  var first = hint === "string" ? "toString" : "valueOf";
  var second = hint === "string" ? "valueOf" : "toString";
  var result;

  if (typeof input[first] === "function") {
    result = input[first]();
    if ((typeof result !== "object" && typeof result !== "function") || result === null) {
      return result;
    }
  }

  if (typeof input[second] === "function") {
    result = input[second]();
    if ((typeof result !== "object" && typeof result !== "function") || result === null) {
      return result;
    }
  }

  throw new TypeError("Cannot convert object to primitive value");
}
module.exports = toPrimitive, module.exports.__esModule = true, module.exports["default"] = module.exports;
`;

fs.writeFileSync(helper, replacement, "utf8");
const verify = fs.readFileSync(helper, "utf8");
if (
  !verify.includes("APPSTART_IOS12_SAFE_TO_PRIMITIVE") ||
  verify.includes("toPrimitive.call")
) {
  throw new Error("Babel toPrimitive compatibility patch verification failed.");
}
console.log("Patched and verified installed @babel/runtime/helpers/toPrimitive.js.");
