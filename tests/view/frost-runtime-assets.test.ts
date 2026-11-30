import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { TYPING_FX_ART } from "../../src/ui/typing-fx-sprites";
import { WORD_GLINT_URL } from "../../src/ui/styles/word-fx-css";

describe("Frost and word glint shipped assets", () => {
  it("loads the word glint from the shipped typing art table", () => {
    expect(WORD_GLINT_URL).toBe(TYPING_FX_ART.glint);
    expect(WORD_GLINT_URL).toContain("assets/immortality-cultivation/ui/typing-fx/glint.png");
  });

  it("has no runtime art-src URL in Frost sources or word-fx-css, ignoring comments", () => {
    const skills = new URL("../../src/view/skills/", import.meta.url);
    const files = readdirSync(skills).filter(name => /^frost-.*\.ts$/.test(name)).map(name => new URL(name, skills));
    files.push(new URL("../../src/ui/styles/word-fx-css.ts", import.meta.url));
    expect(files.length).toBeGreaterThan(1);
    for (const file of files) {
      const source = ts.createSourceFile(file.pathname, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
      const urls: string[] = [];
      const visit = (node: ts.Node): void => {
        // The AST excludes comments, including source-credit paths in Frost's headers.
        if (ts.isStringLiteralLike(node)) urls.push(node.text);
        else if (ts.isTemplateExpression(node)) {
          urls.push(node.head.text);
          for (const span of node.templateSpans) urls.push(span.literal.text);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
      expect(urls.filter(url => url.includes("/art-src/")), file.pathname).toEqual([]);
    }
  });
});
