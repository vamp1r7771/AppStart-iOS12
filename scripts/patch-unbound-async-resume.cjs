#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-unbound-async-resume.cjs <modules-directory>");
  process.exit(2);
}

let changedFiles = 0;
let changedBranches = 0;
let skippedBound = 0;
let skippedOtherShapes = 0;

function isObjBindingName(name) {
  return ts.isIdentifier(name) && name.text === "obj";
}

function hasObjBindingInFunction(fn) {
  if (fn.parameters && fn.parameters.some((parameter) => isObjBindingName(parameter.name))) return true;
  let found = false;
  function scan(node) {
    if (found) return;
    if (node !== fn.body && ts.isFunctionLike(node)) return;
    if (ts.isVariableDeclaration(node) && isObjBindingName(node.name)) {
      found = true;
      return;
    }
    if (ts.isFunctionDeclaration(node) && node.name && node.name.text === "obj") {
      found = true;
      return;
    }
    if (ts.isClassDeclaration(node) && node.name && node.name.text === "obj") {
      found = true;
      return;
    }
    if (ts.isCatchClause(node) && node.variableDeclaration && isObjBindingName(node.variableDeclaration.name)) {
      found = true;
      return;
    }
    ts.forEachChild(node, scan);
  }
  if (fn.body) scan(fn.body);
  return found;
}

function hasTopLevelObjBinding(sourceFile) {
  for (const statement of sourceFile.statements) {
    if (ts.isVariableStatement(statement) &&
        statement.declarationList.declarations.some((declaration) => isObjBindingName(declaration.name))) return true;
    if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
        statement.name && statement.name.text === "obj") return true;
    if (ts.isImportDeclaration(statement) && statement.importClause &&
        statement.importClause.name && statement.importClause.name.text === "obj") return true;
  }
  return false;
}

for (const name of fs.readdirSync(root).filter((item) => item.endsWith(".js")).sort()) {
  const file = path.join(root, name);
  const source = fs.readFileSync(file, "utf8");
  const sourceFile = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const replacements = [];
  const topLevelBinding = hasTopLevelObjBinding(sourceFile);

  function visit(node) {
    if (ts.isIfStatement(node) && ts.isIdentifier(node.expression) &&
        node.expression.text === "obj" && node.elseStatement) {
      const thenBranch = node.thenStatement;
      let exactResumeBranch = false;

      if (ts.isBlock(thenBranch) && thenBranch.statements.length === 1 &&
          ts.isReturnStatement(thenBranch.statements[0]) &&
          thenBranch.statements[0].expression &&
          ts.isCallExpression(thenBranch.statements[0].expression)) {
        const call = thenBranch.statements[0].expression;
        exactResumeBranch =
          ts.isPropertyAccessExpression(call.expression) &&
          ts.isIdentifier(call.expression.expression) &&
          call.expression.expression.text === "obj" &&
          call.expression.name.text === "resume" &&
          call.arguments.length === 0;
      }

      if (!exactResumeBranch) {
        skippedOtherShapes += 1;
      } else {
        let scope = node.parent;
        let bound = topLevelBinding;
        while (scope && !bound) {
          if (ts.isFunctionLike(scope)) bound = hasObjBindingInFunction(scope);
          scope = scope.parent;
        }
        if (bound) {
          skippedBound += 1;
        } else {
          // Remove the condition and return placeholder but keep the existing
          // else block and every surrounding function delimiter untouched.
          replacements.push({ start: node.getStart(sourceFile), end: node.elseStatement.getStart(sourceFile) });
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  if (replacements.length) {
    let updated = source;
    for (const item of replacements.sort((left, right) => right.start - left.start)) {
      updated = updated.slice(0, item.start) + updated.slice(item.end);
    }
    fs.writeFileSync(file, updated);
    changedFiles += 1;
    changedBranches += replacements.length;
  }
}

console.log(
  "Removed unbound obj.resume branches: " + changedBranches + " in " + changedFiles +
  " modules; skipped bound=" + skippedBound + ", other shapes=" + skippedOtherShapes
);
