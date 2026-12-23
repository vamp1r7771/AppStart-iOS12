#!/usr/bin/env node
"use strict";

// Repair deterministic Hermes-decompiler syntax defects in extracted Metro modules.
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: node repair-decompiler-syntax.cjs <modules-directory>");
  process.exit(2);
}

const files = fs.readdirSync(root).filter((name) => name.endsWith(".js")).sort();
let convertedYields = 0;
let yieldModules = 0;
let repairedFragments = 0;
const fragmentFiles = new Set();
const failures = [];

for (const name of files) {
  const file = path.join(root, name);
  const original = fs.readFileSync(file, "utf8");
  let normalized = original;

  // Rename decompiler-generated function parameters named "arguments":
  // the identifier is forbidden as a formal parameter in strict-mode modules.
  const consoleHandlerSignature = /consoleHandler\s*\(\s*arguments\s*,\s*arg1\s*,\s*arg2\s*\)/;
  if (consoleHandlerSignature.test(normalized)) {
    normalized = normalized.replace(consoleHandlerSignature, "consoleHandler(args, arg1, arg2)");
    normalized = normalized.replace(/_require\s*=\s*arguments\s*;/g, "_require = args;");
    normalized = normalized.replace(/\{\s*arguments\s*:\s*arguments\s*\}/g, "{ arguments: args }");
  }
  if (consoleHandlerSignature.test(normalized)) {
    failures.push(name + ": consoleHandler strict-mode parameter repair did not apply");
  }

  const breadcrumbSignature = /function addConsoleBreadcrumb\(level,\s*arguments\)/;
  if (breadcrumbSignature.test(normalized)) {
    normalized = normalized.replace(breadcrumbSignature, "function addConsoleBreadcrumb(level, args)");
    normalized = normalized.replace(/formatConsoleArgs\(arguments\)/g, "formatConsoleArgs(args)");
    normalized = normalized.replace(/\{\s*arguments\s*:\s*arguments\s*,\s*logger:/g, "{ arguments: args, logger:");
    normalized = normalized.replace(/if\s*\(arguments\[0\]\s*===\s*false\)/g, "if (args[0] === false)");
    normalized = normalized.replace(/arguments\.slice\(1\)/g, "args.slice(1)");
    normalized = normalized.replace(/\{\s*input:\s*arguments\s*,\s*level\s*\}/g, "{ input: args, level }");
  }
  if (breadcrumbSignature.test(normalized)) {
    failures.push(name + ": addConsoleBreadcrumb strict-mode parameter repair did not apply");
  }

  const sourceFile = ts.createSourceFile(name, normalized, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const positions = [];
  function visit(node, inAsyncNonGenerator) {
    let context = inAsyncNonGenerator;
    if (ts.isFunctionLike(node)) {
      context = !!node.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword) && !node.asteriskToken;
    }
    if (ts.isYieldExpression(node) && context) {
      if (node.asteriskToken) failures.push(name + ": cannot safely rewrite yield* inside async function");
      else positions.push(node.getStart(sourceFile));
    }
    ts.forEachChild(node, (child) => visit(child, context));
  }
  visit(sourceFile, false);
  let updated = normalized;
  for (const position of positions.sort((a, b) => b - a)) {
    if (updated.slice(position, position + 5) !== "yield") {
      failures.push(name + ": unexpected yield token at offset " + position);
      continue;
    }
    updated = updated.slice(0, position) + "await" + updated.slice(position + 5);
  }
  if (positions.length) { convertedYields += positions.length; yieldModules += 1; }

  const fragmentPattern = /< key=(\{[^}\n]*\})>(\{(?:items|tmp)\})<\/>/g;
  let fragmentCount = 0;
  updated = updated.replace(fragmentPattern, (_match, key, child) => {
    fragmentCount += 1;
    return "<Fragment key=" + key + ">" + child + "</Fragment>";
  });
  if (fragmentCount) {
    if (!/\b(?:import\s+Fragment\b|(?:let|const|var)\s+Fragment\b)/.test(updated)) {
      failures.push(name + ": keyed fragment repaired but Fragment binding is missing");
    }
    repairedFragments += fragmentCount;
    fragmentFiles.add(name);
  }
  if (updated !== original) fs.writeFileSync(file, updated);
}

if (failures.length) { console.error(failures.join("\n")); process.exit(1); }

const syntaxErrors = [];
for (const name of files) {
  const source = fs.readFileSync(path.join(root, name), "utf8");
  const result = ts.transpileModule(source, {
    fileName: name, reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.React, allowJs: true },
  });
  for (const diagnostic of result.diagnostics || []) {
    if (diagnostic.category !== ts.DiagnosticCategory.Error) continue;
    const loc = diagnostic.file && diagnostic.start !== undefined ? diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start) : null;
    const where = loc ? ":" + (loc.line + 1) + ":" + (loc.character + 1) : "";
    syntaxErrors.push(name + where + ": " + ts.flattenDiagnosticMessageText(diagnostic.messageText, " "));
  }
}
if (syntaxErrors.length) {
  console.error("Recovered module syntax check failed:");
  console.error(syntaxErrors.slice(0, 80).join("\n"));
  if (syntaxErrors.length > 80) console.error("... and " + (syntaxErrors.length - 80) + " more");
  process.exit(1);
}
console.log("Recovered module syntax: OK (" + files.length + " modules)");
console.log("Converted invalid yield to await: " + convertedYields + " in " + yieldModules + " modules");
console.log("Restored keyed JSX fragments: " + repairedFragments + " in " + fragmentFiles.size + " modules");
