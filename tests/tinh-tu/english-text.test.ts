import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { expect, it } from "vitest";

const root = "src/tinh-tu";
const files = [
  root + "/main.ts",
  ...readdirSync(root + "/ui").filter((name) => name.endsWith(".ts")).map((name) => root + "/ui/" + name),
];

it.each(files)("%s uses English UI text", (file) => {
  // Only runtime glosses may be Vietnamese: word.vi, gloss.vi (including
  // optional lookups) and topicGroup(...).vi. No literal is exempt.
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest);
  const violations: string[] = [];
  // The AST skips TS comments and visits expressions inside templates too.
  function check(node: ts.Node): void {
    if (ts.isStringLiteral(node) || ts.isTemplateLiteralToken(node)) {
      // TT_CSS has its own block comments inside the template.
      const text = file.endsWith("/styles.ts") ? node.text.replace(/\/\*[\s\S]*?\*\//g, "") : node.text;
      // The broad Vietnamese range also includes the math symbols × and ÷.
      if (/[À-ỹĐđ]/u.test(text.replace(/[×÷]/gu, ""))) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
        violations.push(file + ":" + (line + 1) + " " + text.trim());
      }
    }
    ts.forEachChild(node, check);
  }
  check(source);
  expect(violations).toEqual([]);
});
