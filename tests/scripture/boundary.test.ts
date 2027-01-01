/** Scripture Ascent is a block of its own (CHE_DO_GO_THUONG.md section 2): what it may import, and who may import it. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";

const ROOT = resolve(__dirname, "../..");
const repo = (abs: string) => relative(ROOT, abs).split(sep).join("/");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const abs = join(dir, name);
  return statSync(abs).isDirectory() ? walk(abs) : /\.(ts|tsx|mts|js|mjs)$/.test(name) ? [abs] : [];
});
const importsOf = (text: string) => ts.preProcessFile(text, true, true).importedFiles.map((file) => file.fileName);
const HOME = "src/scripture/";

/** Why `from` may not import `spec`, or null. */
function problem(from: string, text: string, spec: string): string | null {
  const bad = from + " → " + spec;
  if (!spec.startsWith(".")) return bad;
  const to = repo(resolve(dirname(join(ROOT, from)), spec));
  if (to.startsWith(HOME)) return /^src\/scripture\/(ui|store|contract|data\/load)/.test(to) && from.startsWith(HOME + "sim/") && !typeOnly(text, spec) ? bad + " (sim must stay pure)" : null;
  if (to.startsWith("src/kit/")) return from.startsWith(HOME + "sim/") && to !== "src/kit/platform/rng" ? bad + " (sim must stay pure)" : null;
  if (to === "src/app/storage") return onlyGameStorage(text, spec) ? null : bad + " (only gameStorage)";
  return bad;
}
function declarations(text: string, spec: string): ts.Statement[] {
  return ts.createSourceFile("x.ts", text, ts.ScriptTarget.Latest, true).statements.filter((s) =>
    (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) && s.moduleSpecifier !== undefined && ts.isStringLiteral(s.moduleSpecifier) && s.moduleSpecifier.text === spec);
}
const typeOnly = (text: string, spec: string) => {
  const list = declarations(text, spec);
  return list.length > 0 && list.every((s) => ts.isImportDeclaration(s) && s.importClause?.isTypeOnly === true);
};
const onlyGameStorage = (text: string, spec: string) => {
  const list = declarations(text, spec);
  return list.length > 0 && list.every((s) => {
    const names = ts.isImportDeclaration(s) ? s.importClause?.namedBindings : undefined;
    return names !== undefined && ts.isNamedImports(names) && names.elements.every((e) => (e.propertyName ?? e.name).text === "gameStorage") && !(s as ts.ImportDeclaration).importClause?.name;
  });
};

const files = walk(join(ROOT, "src")).map((abs) => ({ path: repo(abs), text: readFileSync(abs, "utf8") }));

it("imports only itself, src/kit and gameStorage", () => {
  const mine = files.filter((file) => file.path.startsWith(HOME));
  expect(mine.length).toBeGreaterThan(5);
  expect(mine.flatMap((file) => importsOf(file.text).map((spec) => problem(file.path, file.text, spec)).filter((p) => p !== null))).toEqual([]);
});

it("nothing in the game imports it except through the contract", () => {
  const bad = files.filter((file) => !file.path.startsWith(HOME) && file.text.includes("scripture")).flatMap((file) =>
    importsOf(file.text).filter((spec) => spec.startsWith(".")).map((spec) => repo(resolve(dirname(join(ROOT, file.path)), spec)))
      .filter((to) => to.startsWith(HOME) && to !== HOME + "contract").map((to) => file.path + " → " + to));
  expect(bad).toEqual([]);
});

it("keeps sim free of the page, clocks and chance", () => {
  for (const file of files.filter((f) => f.path.startsWith(HOME + "sim/") || f.path === HOME + "rules.ts")) {
    const code = file.text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(code.match(/\b(window|document|Date|performance|localStorage|fetch|setTimeout|requestAnimationFrame|Math\.random)\b/g), file.path).toBeNull();
  }
});

it("catches what it should", () => {
  const check = (text: string, from = HOME + "ui/x.ts") => importsOf(text).map((spec) => problem(from, text, spec)).filter((p) => p !== null);
  expect(check('import { a } from "../../sim/world";')).toHaveLength(1);
  expect(check('import * as THREE from "three";')).toHaveLength(1);
  expect(check('import { gameStorage } from "../../app/storage";')).toEqual([]);
  expect(check('import { gameStorage, loadSave } from "../../app/storage";')).toHaveLength(1);
  expect(check('import { x } from "../ui/page";', HOME + "sim/x.ts")).toHaveLength(1);
  expect(check('import type { x } from "../contract";', HOME + "sim/x.ts")).toEqual([]);
});
