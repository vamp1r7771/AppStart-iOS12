const fs = require("fs");
const path = require("path");
const parser = require("@babel/parser");

const root = process.argv[2] || "output/modules";
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.endsWith(".js")) files.push(full);
  }
}
walk(root);
let failed = 0;
let recoveredErrors = 0;\nlet normalizedFragments = 0;
const report = [];
for (const file of files) {
  let source = fs.readFileSync(file, "utf8");\n  const matches = source.match(/<\\s+key=\\{/g);\n  if (matches) { normalizedFragments += matches.length; source = source.replace(/<\\s+key=\\{/g, "<>"); }
  try {
    const ast = parser.parse(source, {
      sourceType: "unambiguous",
      errorRecovery: true,
      allowAwaitOutsideFunction: true,
      allowReturnOutsideFunction: true,
      plugins: ["jsx", "decorators-legacy", "classProperties", "optionalChaining", "nullishCoalescingOperator", "dynamicImport", "topLevelAwait"]
    });
    const errors = ast.errors || [];
    if (errors.length) {
      recoveredErrors += errors.length;
      report.push(...errors.map(e => file + ":" + e.loc?.line + ":" + e.loc?.column + ": " + e.message));
    }
  } catch (e) {
    failed++;
    report.push(file + ": FATAL PARSE: " + e.message);
  }
}
fs.writeFileSync("output/js-parse-report.txt", report.join("\n") + "\n");
fs.writeFileSync("output/js-parse-summary.txt", [
  "Files parsed: " + files.length,
  "Fatal parse failures: " + failed,
  "Recoverable parser errors: " + recoveredErrors,\n  "Decompiler JSX fragment normalizations: " + normalizedFragments
].join("\n") + "\n");
console.log(fs.readFileSync("output/js-parse-summary.txt", "utf8"));
if (failed > 0) process.exitCode = 1;
