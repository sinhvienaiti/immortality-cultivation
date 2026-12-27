import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const VIETNAMESE = /[ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúýĂăĐđĨĩŨũƠơƯư\u1ea0-\u1ef9]/u;

describe("English results and review interface", () => {
  for (const name of ["results", "review-card"]) {
    it(`${name} keeps Vietnamese out of interface literals; learning glosses come from word data`, () => {
      const source = readFileSync(new URL(`../../src/ui/${name}.ts`, import.meta.url), "utf8");
      const file = ts.createSourceFile(`${name}.ts`, source, ts.ScriptTarget.Latest, true);
      const violations: string[] = [];
      const visit = (node: ts.Node): void => {
        if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && VIETNAMESE.test(node.text)) {
          violations.push(node.text);
        }
        ts.forEachChild(node, visit);
      };
      visit(file);
      expect(violations).toEqual([]);
    });
  }
});

// Only CSS comments contain Vietnamese; this template is not interface text.
const EXCLUDED_FILES: Readonly<Record<string, string>> = {
  "styles/game-css.ts": "Vietnamese CSS comments inside templates, never displayed",
};
// Learning glosses currently come from data; any future literal exception must
// be listed by exact content here, never by excluding its whole UI file.
const ALLOWED_LITERALS: Readonly<Record<string, readonly string[]>> = {
  "hud.ts": ["Thiết Bối Lang Vương"],
};
const uiRoot = new URL("../../src/ui/", import.meta.url);
function uiFiles(dir: URL, prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? uiFiles(new URL(entry.name + "/", dir), prefix + entry.name + "/")
      : entry.name.endsWith(".ts") ? [prefix + entry.name] : []);
}

describe("English player interface across src/ui", () => {
  for (const name of uiFiles(uiRoot).filter(name => !(name in EXCLUDED_FILES)).sort()) {
    it(`${name} has only English interface literals or explicitly allowed glosses and proper names`, () => {
      const file = ts.createSourceFile(name, readFileSync(new URL(name, uiRoot), "utf8"), ts.ScriptTarget.Latest, true);
      const violations: string[] = [];
      const visit = (node: ts.Node): void => {
        if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node))
          && VIETNAMESE.test(node.text) && !ALLOWED_LITERALS[name]?.includes(node.text)) {
          violations.push(`${name}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}: ${node.text}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(file);
      expect(violations).toEqual([]);
    });
  }
});
