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

  // Hermes decompilation can incorrectly turn the implicit arguments object
  // into a named function parameter. That identifier is forbidden in strict
  // mode; rename only the affected parameter and its function-local uses.
  // Hermes extraction filenames are descriptive (for example,
  // 145_captureConsoleIntegration.js), while the Metro preparation step later
  // renumbers them to module_145.js. Match the actual function signature,
  // not the filename, so the repair cannot silently miss renamed modules.
  const consoleHandlerSignature = /consoleHandler\s*\(\s*arguments\s*,\s*arg1\s*,\s*arg2\s*\)/;
  if (consoleHandlerSignature.test(normalized)) {
    normalized = normalized.replace(consoleHandlerSignature, "consoleHandler(args, arg1, arg2)");
    normalized = normalized.replace(/_require\s*=\s*arguments\s*;/g, "_require = args;");
    normalized = normalized.replace(/\{\s*arguments\s*:\s*arguments\s*\}/g, "{ arguments: args }");
  }
  if (consoleHandlerSignature.test(normalized)) {
    failures.push(name + ": consoleHandler strict-mode parameter repair did not apply");
  }
  if (name === "module_391.js") {
    const before = normalized;
    normalized = normalized.replace("function addConsoleBreadcrumb(level, arguments)", "function addConsoleBreadcrumb(level, args)");
    normalized = normalized.replace("formatConsoleArgs(arguments)", "formatConsoleArgs(args)");
    normalized = normalized.replace("obj2 = { arguments: arguments, logger: \"console\" };", "obj2 = { arguments: args, logger: \"console\" };");
    normalized = normalized.replace("if (arguments[0] === false)", "if (args[0] === false)");
    normalized = normalized.replace("const substr = arguments.slice(1);", "const substr = args.slice(1);");
    normalized = normalized.replace("const obj5 = { input: arguments, level };", "const obj5 = { input: args, level };");
    if (normalized.includes("function addConsoleBreadcrumb(level, arguments")) {
      failures.push(name + ": addConsoleBreadcrumb strict-mode parameter repair did not apply");
    }
  }
  const sourceFile = ts.createSourceFile(name, normalized, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const positions = [];
  function visit(node, inAsyncNonGenerator) {
    let context = inAsyncNonGenerator;
    if (ts.isFunctionLike(node)) {
      // A nested function starts a new context; do not inherit its parent async status.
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

  // Restore the missing Fragment identifier in the exact malformed keyed JSX shape.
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

// Parse-check every module, including JSX. Transpiled output is discarded:
// this is a syntax gate, not proof that the recovered graph is executable.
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
