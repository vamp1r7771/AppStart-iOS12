#!/usr/bin/env node
"use strict";

// Repair a repeatable Hermes decompiler mis-assignment only when the returned
// wrapper function explicitly invokes the uninitialized closure variable.
const fs = require("fs");
const path = require("path");
const ts = require("typescript");

const root = process.argv[2];
if (!root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
  console.error("Usage: patch-async-closure-assignments.cjs <modules-directory>");
  process.exit(2);
}

let changedFiles = 0;
let changedAssignments = 0;
const skipped = [];

for (const name of fs.readdirSync(root).filter((item) => item.endsWith(".js")).sort()) {
  const file = path.join(root, name);
  const source = fs.readFileSync(file, "utf8");
  const sourceFile = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const replacements = [];

  function containsClosureCall(node, closureName) {
    let found = false;
    function visit(current) {
      if (found) return;
      if (ts.isCallExpression(current) && ts.isIdentifier(current.expression) && current.expression.text === closureName) {
        found = true;
        return;
      }
      // A returned wrapper may invoke the closure from a nested callback.
      ts.forEachChild(current, visit);
    }
    if (node) visit(node);
    return found;
  }

  function visit(node) {
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(node.left) &&
      node.left.text === "_asyncToGenerator" &&
      ts.isCallExpression(node.right) &&
      ts.isPropertyAccessExpression(node.right.expression) &&
      ts.isIdentifier(node.right.expression.expression) &&
      node.right.expression.expression.text === "_asyncToGenerator" &&
      node.right.expression.name.text === "default" &&
      node.right.arguments.length > 0 &&
      ts.isFunctionLike(node.right.arguments[0]) &&
      node.right.arguments[0].modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword)
    ) {
      let outer = node.parent;
      while (outer && !ts.isFunctionLike(outer)) outer = outer.parent;

      if (outer && outer.body && ts.isBlock(outer.body)) {
        const declaredClosures = [];
        for (const statement of outer.body.statements) {
          if (!ts.isVariableStatement(statement)) continue;
          for (const declaration of statement.declarationList.declarations) {
            if (
              ts.isIdentifier(declaration.name) &&
              /^closure_\d+(?:_\d+)?$/.test(declaration.name.text) &&
              !declaration.initializer
            ) {
              declaredClosures.push(declaration.name.text);
            }
          }
        }

        const returnedClosures = declaredClosures.filter((closureName) =>
          outer.body.statements.some((statement) =>
            ts.isReturnStatement(statement) &&
            statement.expression &&
            ts.isFunctionLike(statement.expression) &&
            containsClosureCall(statement.expression.body, closureName)
          )
        );

        if (returnedClosures.length === 1) {
          replacements.push({
            start: node.left.getStart(sourceFile),
            end: node.left.getEnd(),
            text: returnedClosures[0],
          });
        } else if (returnedClosures.length > 1) {
          skipped.push(name + ": ambiguous closure target at " + node.getStart(sourceFile));
        }
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  if (replacements.length) {
    let updated = source;
    for (const item of replacements.sort((a, b) => b.start - a.start)) {
      updated = updated.slice(0, item.start) + item.text + updated.slice(item.end);
    }
    fs.writeFileSync(file, updated);
    changedFiles += 1;
    changedAssignments += replacements.length;
  }
}

if (skipped.length) {
  console.error("Ambiguous async closure targets:");
  console.error(skipped.join("\n"));
  process.exit(1);
}

console.log("Repaired async closure assignments: " + changedAssignments + " in " + changedFiles + " modules");
