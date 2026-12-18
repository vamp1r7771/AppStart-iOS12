#!/usr/bin/env node
"use strict";

// Reconstruct the Axios error-interceptor dependencies from Hermes function
// 17379: dependencyMap[46] is module 1161 (error predicates), and [47] is
// module 1154 (RetryRequestReason). The decompiler confused the Metro require
// closure with the async-to-generator wrapper in this callback.
const fs = require("fs");
const path = require("path");
const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-axios-error-dependencies.cjs <modules-directory>");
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

// Restore module 1161's timeout predicate exactly as function 14161 reads it:
// original error object, error.code, error.message and error.request.responseText.
{
  const file = moduleFile(1161);
  let source = fs.readFileSync(file, "utf8");
  const before = [
    "export function isTimeoutError(code) {",
    "  code = undefined;",
    "  if (code != null) {",
    "    code = code.code;",
    "  }",
    '  let tmp2 = code === "ECONNABORTED";',
    "  if (!tmp2) {",
    "    let hasItem;",
    "    if (code != null) {",
    "      if (code.message != null) {",
    "        const formatted = str.toLowerCase();",
    "        if (formatted != null) {",
    '          hasItem = formatted.includes("timeout");',
    "        }",
    "      }",
    "    }",
    "    tmp2 = hasItem;",
    "  }",
    "  if (!tmp2) {",
    "    let hasItem1;",
    "    if (code != null) {",
    "      const request = code.request;",
    "      if (request != null) {",
    "        if (request.responseText != null) {",
    "          const formatted1 = str3.toLowerCase();",
    "          if (formatted1 != null) {",
    '            hasItem1 = formatted1.includes("timeout");',
    "          }",
    "        }",
    "      }",
    "    }",
    "    tmp2 = hasItem1;",
    "  }",
    "  return tmp2;",
    "}"
  ].join("\n");
  const after = [
    "export function isTimeoutError(error) {",
    "  let code;",
    "  if (error != null) {",
    "    code = error.code;",
    "  }",
    '  let timedOut = code === "ECONNABORTED";',
    "  if (!timedOut && error != null && error.message != null) {",
    "    const message = error.message.toLowerCase();",
    '    timedOut = message.includes("timeout");',
    "  }",
    "  if (!timedOut && error != null) {",
    "    const request = error.request;",
    "    if (request != null && request.responseText != null) {",
    "      const responseText = request.responseText.toLowerCase();",
    '      timedOut = responseText.includes("timeout");',
    "    }",
    "  }",
    "  return timedOut;",
    "}"
  ].join("\n");
  source = replaceOnce(source, before, after, "isTimeoutError function 14161");
  fs.writeFileSync(file, source);
}

// Reconnect the async interceptor to the two statically known Metro modules.
{
  const file = moduleFile(1275);
  let source = fs.readFileSync(file, "utf8");
  const anchor = 'import _mod1145 from "module_1145" /* 1145 */;';
  source = replaceOnce(
    source,
    anchor,
    anchor + '\nimport * as AppErrorUtils from "module_1161" /* 1161 */;\nimport * as RetryRequestConstants from "module_1154" /* 1154 */;',
    "Axios error helper imports"
  );
  const errorCount = source.split("closure_0(dependencyMap[46])").length - 1;
  const retryCount = source.split("closure_0(dependencyMap[47])").length - 1;
  if (errorCount !== 5 || retryCount !== 2) {
    throw new Error("Axios dependency closure calls mismatch: module 1161=" + errorCount + ", module 1154=" + retryCount);
  }
  source = source.replace(/closure_0\(dependencyMap\[46\]\)/g, "AppErrorUtils");
  source = source.replace(/closure_0\(dependencyMap\[47\]\)/g, "RetryRequestConstants");
  fs.writeFileSync(file, source);
}

console.log("Restored Axios error dependencies (7 calls) and timeout predicate from Hermes functions 14161/17379");
