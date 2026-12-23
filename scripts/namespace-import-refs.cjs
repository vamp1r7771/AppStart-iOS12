#!/usr/bin/env node
"use strict";

// Resolve imported identifiers with TypeScript's binder, respecting lexical scopes.
// This avoids counting worklet closure destructuring as a reference to an outer import.
const fs = require("fs");
const path = require("path");
let ts;
try {
  ts = require(path.join(__dirname, "..", "tools", "typescript", "node_modules", "typescript"));
} catch (_) {
  ts = require("typescript");
}

const root = process.argv[2];
if (!root || !fs.existsSync(root)) {
  console.error("Usage: node namespace-import-refs.cjs <modules-directory>");
  process.exit(2);
}
const files = fs.readdirSync(root)
  .filter(name => name.endsWith(".js"))
  .sort()
  .map(name => path.join(root, name));
const options = {
  noResolve: true,
  noLib: true,
  allowJs: true,
  checkJs: false,
  target: ts.ScriptTarget.Latest,
  module: ts.ModuleKind.ESNext
};
const program = ts.createProgram(files, options);
const checker = program.getTypeChecker();
const results = {};
const importPattern = /^\s*import\s+([A-Za-z_$][\w$]*)\s+from\s+["']([^"']+)["']\s*\/\*\s*(\d+)\s*\*\//gm;

for (const file of files) {
  const sourceFile = program.getSourceFile(file);
  if (!sourceFile) continue;
  const source = fs.readFileSync(file, "utf8");
  for (const match of source.matchAll(importPattern)) {
    const localName = match[1];
    const localOffset = match.index + match[0].indexOf(localName);
    let declaration = null;

    function findImport(node) {
      if (
        ts.isImportDeclaration(node) &&
        node.importClause?.name?.text === localName &&
        Math.abs(node.importClause.name.getStart(sourceFile) - localOffset) < 4
      ) {
        declaration = node;
        return;
      }
      if (!declaration) ts.forEachChild(node, findImport);
    }
    findImport(sourceFile);
    if (!declaration) continue;

    const importedSymbol = checker.getSymbolAtLocation(declaration.importClause.name);
    if (!importedSymbol) continue;
    const offsets = [];
    function collectReferences(node) {
      if (
        ts.isIdentifier(node) &&
        node.text === localName &&
        checker.getSymbolAtLocation(node) === importedSymbol
      ) {
        offsets.push(node.getStart(sourceFile));
      }
      ts.forEachChild(node, collectReferences);
    }
    collectReferences(sourceFile);
    results[path.basename(file) + "|" + match.index] = offsets;
  }
}
process.stdout.write(JSON.stringify(results));
