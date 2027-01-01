// Separate from heap sampling: count evaluated expressions, even if V8 can
// scalar-replace their result. Only transform skill modules in this Vitest run.
import ts from "typescript";
import { defineConfig } from "vitest/config";
import base from "../../../vitest.config";
import original from "./original.config";

export default defineConfig({
  test: base.test,
  plugins: [process.env.SKILL_ORIGINAL ? original.plugins : [], {
    name: "skill-expressions",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("/src/view/skills/")[1];
      if (!file?.endsWith(".ts")) return;
      const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
      const edits: [number, string][] = [];
      function visit(node: ts.Node) {
        const parent = node.parent;
        const array = ts.isArrayLiteralExpression(node) &&
          !(ts.isBinaryExpression(parent) && parent.left === node) && !(ts.isForOfStatement(parent) && parent.initializer === node);
        const vector = ts.isNewExpression(node) && /^(?:\w+\.)?(?:Vector[234]|V)$/.test(node.expression.getText(source));
        const template = ts.isTemplateExpression(node) && !ts.isTaggedTemplateExpression(parent);
        const call = ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
          /^(?:clone|map|flatMap|filter|slice|join|toFixed|toString|from|toArray)$/.test(node.expression.name.text);
        if (array || vector || template || call) {
          const start = node.getStart(source), line = source.getLineAndCharacterOfPosition(start).line + 1;
          edits.push([start, "__observeSkill("]);
          ts.forEachChild(node, visit);
          edits.push([node.end, ', "' + file + ':' + line + '")']);
        } else ts.forEachChild(node, visit);
      }
      visit(source);
      if (!edits.length) return;
      let result = "", at = 0;
      for (const [pos, text] of edits) { result += code.slice(at, pos) + text; at = pos; }
      return result + code.slice(at) + '\nfunction __observeSkill(v, site) { globalThis.__skillExpr?.(v, site); return v; }';
    },
  }],
});
