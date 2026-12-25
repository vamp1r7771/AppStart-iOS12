#!/usr/bin/env node
'use strict';

// Hermes decompilation can split the Fetch Headers class into a constructor
// declaration (Headers) and a second declaration named "tmp" containing its
// methods. Reattach those methods to Headers.prototype by merging class bodies.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const dir = process.argv[2];
if (!dir) throw new Error('Usage: patch-headers-class-module.cjs <modules-dir>');
const file = path.join(dir, 'module_665.js');
if (!fs.existsSync(file)) throw new Error('Expected recovered module missing: ' + file);
let source = fs.readFileSync(file, 'utf8');
const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const classes = [];
function visit(node) {
  if (ts.isClassDeclaration(node)) {
    const name = node.name && node.name.text;
    if (name === 'Headers' || name === 'tmp') classes.push(node);
  }
  ts.forEachChild(node, visit);
}
visit(sf);
const headers = classes.find(node => node.name.text === 'Headers');
const fragment = classes.find(node => node.name.text === 'tmp');
if (!headers || !fragment) {
  if (headers && !fragment && /class Headers[\s\S]*append\(arg0, arg1\)/.test(source)) {
    console.log('Headers class already repaired; no change.');
    process.exit(0);
  }
  throw new Error('Expected split Headers/tmp class declarations were not found.');
}
const expected = ['append', 'delete', 'get', 'has', 'set', 'forEach', 'keys', 'values', 'entries'];
const methodNames = fragment.members
  .filter(ts.isMethodDeclaration)
  .map(member => member.name && member.name.getText(sf).replace(/^["']|["']$/g, ''));
for (const name of expected) {
  if (!methodNames.includes(name)) throw new Error('Split class is missing expected method: ' + name);
}
if (fragment.members.length !== expected.length) {
  throw new Error('Unexpected members in split class; refusing unsafe merge.');
}
const methods = fragment.members
  .map(member => source.slice(member.getStart(sf), member.end))
  .join('\n    ') + '\n  ';
const headersClose = headers.end - 1;
const fragmentStart = fragment.getFullStart();
const fragmentEnd = fragment.end;
source = source.slice(0, headersClose) + '\n  ' + methods + source.slice(headersClose);
const adjustedStart = fragmentStart >= headersClose ? fragmentStart + methods.length + 3 : fragmentStart;
const adjustedEnd = fragmentEnd >= headersClose ? fragmentEnd + methods.length + 3 : fragmentEnd;
source = source.slice(0, adjustedStart) + source.slice(adjustedEnd);
const check = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
if (check.parseDiagnostics.length) {
  throw new Error('Merged module has syntax errors: ' + check.parseDiagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('; '));
}
fs.writeFileSync(file, source);
console.log('Merged Headers methods into the original Headers class: ' + expected.join(', '));
