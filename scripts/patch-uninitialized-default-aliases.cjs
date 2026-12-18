#!/usr/bin/env node
"use strict";

// Repair property reads that occur before the first assignment to local
// _default* aliases. Only simple identifier/property-chain initializers are
// eligible, and only receiver references are rewritten.
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const root = process.argv[2];
const reportPath = process.argv[3] || path.join(path.dirname(root || "."), "DEFAULT_ALIAS_REPAIR_REPORT.md");
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-uninitialized-default-aliases.cjs <modules-directory> [report-file]");
  process.exit(2);
}

const simpleAlias = /^[A-Za-z_$][\\w$]*(?:\\.[A-Za-z_$][\\w$]*)*$/;
const replacements = [];
const report = [];
let declarationsChecked = 0;
let aliasesRepaired = 0;
let receiverReadsRepaired = 0;
let skippedNonSimple = 0;
let skippedNonProperty = 0;

function nearestLexicalBlock(node) {
  let current = node.parent;
  while (current && !ts.isBlock(current) && !ts.isSourceFile(current)) current = current.parent;
  return current;
}

function collectWithinScope(scope, variableName, sourceFile) {
  const assignments = [];
  const references = [];
  function visit(node) {
    if (node !== scope && (ts.isFunctionLike(node) || ts.isBlock(node))) return;
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(node.left) &&
      node.left.text === variableName
    ) {
      assignments.push(node);
    }
    if (ts.isIdentifier(node) && node.text === variableName) references.push(node);
    ts.forEachChild(node, visit);
  }
  visit(scope);
  return { assignments, references };
}

for (const name of fs.readdirSync(root).filter((item) => item.endsWith(".js")).sort()) {
  const file = path.join(root, name);
  const source = fs.readFileSync(file, "utf8");
  const sourceFile = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);

  function inspect(node) {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      /^_default\\d*$/.test(node.name.text) &&
      !node.initializer
    ) {
      declarationsChecked += 1;
      const variableName = node.name.text;
      const scope = nearestLexicalBlock(node);
      if (!scope) return;

      const found = collectWithinScope(scope, variableName, sourceFile);
      const firstAssignment = found.assignments
        .filter((assignment) => assignment.getStart(sourceFile) > node.getEnd())
        .sort((a, b) => a.getStart(sourceFile) - b.getStart(sourceFile))[0];
      if (!firstAssignment) return;

      const rhs = firstAssignment.right.getText(sourceFile);
      if (!simpleAlias.test(rhs)) {
        skippedNonSimple += 1;
        return;
      }

      const firstAssignmentStart = firstAssignment.getStart(sourceFile);
      const earlyReferences = found.references.filter((reference) =>
        reference.getStart(sourceFile) > node.getEnd() &&
        reference.getStart(sourceFile) < firstAssignmentStart
      );
      if (!earlyReferences.length) return;

      const receiverReads = [];
      let unsupportedReference = false;
      for (const reference of earlyReferences) {
        const parent = reference.parent;
        if (
          (ts.isPropertyAccessExpression(parent) && parent.expression === reference) ||
          (ts.isElementAccessExpression(parent) && parent.expression === reference)
        ) {
          receiverReads.push(reference);
        } else {
          unsupportedReference = true;
          break;
        }
      }
      if (unsupportedReference || !receiverReads.length) {
        skippedNonProperty += 1;
        return;
      }

      for (const reference of receiverReads) {
        replacements.push({
          file,
          start: reference.getStart(sourceFile),
          end: reference.getEnd(),
          text: rhs,
        });
      }
      aliasesRepaired += 1;
      receiverReadsRepaired += receiverReads.length;
      const declarationLine = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
      const firstReadLine = sourceFile.getLineAndCharacterOfPosition(receiverReads[0].getStart(sourceFile)).line + 1;
      const assignmentLine = sourceFile.getLineAndCharacterOfPosition(firstAssignmentStart).line + 1;
      report.push({ file: name, variable: variableName, rhs, declarationLine, firstReadLine, assignmentLine, reads: receiverReads.length });
    }
    ts.forEachChild(node, inspect);
  }
  inspect(sourceFile);
}

const byFile = new Map();
for (const item of replacements) {
  if (!byFile.has(item.file)) byFile.set(item.file, []);
  byFile.get(item.file).push(item);
}
for (const [file, items] of byFile) {
  let source = fs.readFileSync(file, "utf8");
  for (const item of items.sort((a, b) => b.start - a.start)) {
    source = source.slice(0, item.start) + item.text + source.slice(item.end);
  }
  fs.writeFileSync(file, source);
}

const lines = [
  "# Recovered default-alias ordering repairs",
  "",
  "- Declarations inspected: " + declarationsChecked,
  "- Aliases repaired: " + aliasesRepaired,
  "- Property/element receiver reads rebound: " + receiverReadsRepaired,
  "- Skipped non-simple initializers: " + skippedNonSimple,
  "- Skipped non-property early references: " + skippedNonProperty,
  "",
  "Only reads before a first same-scope assignment are redirected to that assignment's simple right-hand alias. Other cases are left unchanged.",
  "",
  "| Module | Alias | Rebound to | First read | Assignment | Reads |",
  "|---|---|---|---:|---:|---:|",
];
for (const item of report) {
  lines.push("| " + item.file + " | " + item.variable + " | " + item.rhs +
    " | " + item.firstReadLine + " | " + item.assignmentLine + " | " + item.reads + " |");
}
lines.push("");
fs.writeFileSync(reportPath, lines.join("\\n"));

console.log(JSON.stringify({
  declarationsChecked,
  aliasesRepaired,
  receiverReadsRepaired,
  skippedNonSimple,
  skippedNonProperty,
  reportPath,
}, null, 2));
