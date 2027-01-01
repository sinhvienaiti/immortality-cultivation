import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import { BACKLOG_SOUNDS, CALLOUT_SOUNDS, SOUNDS } from "../src/audio/catalog";
import { SKILL_AUDIO } from "../src/audio/skill-sounds";
import { BASE_SKILLS, visibleSkills } from "../src/content/data/skill-registry";
import { BOSS_ASSETS } from "../src/content/boss-assets";
import { CUTIN_IMAGES } from "../src/ui/skill-cutin";
import { LETTER_TATTOO_SOURCES } from "../src/ui/letter-tattoo";
import { previewStill } from "../src/ui/skill-book";
import { IC_CSS } from "../src/ui/styles/game-css";
import { RANKS } from "../src/ui/theme/rank";
import { THEME_ART_CSS } from "../src/ui/theme/art-css";
import { WORD_STYLE_CSS } from "../src/ui/word-style";
import { skillAuraStyle } from "../src/ui/slot-aura";
import { approvedMaps } from "../src/view/compressed-assets";
import { firstFrame, firstImages } from "../src/view/first-frame";
import { massArtPath } from "../src/view/skills/sword-rain-mass-fx";

// Follow the two player entries, including lazy imports and worker URLs. No bench or lab entry.
// The TS syntax tree drops comments (credits and lab instructions), but keeps CSS inside templates.
function gameFiles() {
  const files = new Map<string, ts.SourceFile>();
  function add(path: string) {
    if (files.has(path)) return;
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
    files.set(path, source);
    function visit(n: ts.Node) {
      const spec = ts.isImportDeclaration(n) || ts.isExportDeclaration(n) ? n.moduleSpecifier
        : ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword ? n.arguments[0]
        : ts.isNewExpression(n) && n.expression.getText(source) === "URL" ? n.arguments?.[0] : null;
      if (spec && ts.isStringLiteral(spec) && spec.text.startsWith(".")) {
        const base = resolve(dirname(path), spec.text);
        const file = [base + ".ts", join(base, "index.ts"), base].find(f => f.endsWith(".ts") && existsSync(f));
        if (file) add(file);
      }
      ts.forEachChild(n, visit);
    }
    visit(source);
  }
  for (const html of ["index.html", "tinh-tu.html"]) {
    const entry = readFileSync(html, "utf8").match(/src="\/(src\/[^"]+\.ts)"/);
    if (!entry) throw Error(html);
    add(resolve(entry[1]!));
  }
  return files;
}

// Exact non-request strings. The game overrides the weapon catalogue's lab models in sword-fx-bridge.
// The shared kit's Space manifest and audio defaults are not used by either entry.
const unused = new Set([
  "view/skills/weapons.ts:MODEL_DIR:/art-src/lab/models/weapons/",
  "view/skills/ice-meteor-rain-fx.ts:V:/art-src/lab/vfx/", // old lab, game uses ice-meteor-v13
  "kit/three/model-loader.ts:SPACE_MODEL_MANIFEST_URL:/assets/space-typing/models/manifest.json",
  "kit/audio/util.ts:DEFAULT_AUDIO_BASE:/assets/audio/",
]);

it("serves player assets from public, including Sword Command and the skill catalogues", () => {
  const issues = new Set<string>(), paths = new Set<string>();
  function check(path: string, file: string) {
    if (paths.has(path)) return;
    paths.add(path);
    const disk = join("public", path);
    if (!path.startsWith("/assets/") || !existsSync(disk) ||
        !(path.endsWith("/") ? statSync(disk).isDirectory() : statSync(disk).isFile())) issues.add(file + ": " + path);
  }
  for (const html of ["index.html", "tinh-tu.html"]) {
    const body = readFileSync(html, "utf8").replace(/<!--[\s\S]*?-->/g, "");
    for (const [, url] of body.matchAll(/(?:src|href)=["'](\/[^"'?#]*)/g)) {
      // Vite compiles these two module scripts into chunks.
      if (url !== (html === "index.html" ? "/src/main.ts" : "/src/tinh-tu/main.ts")) check(url!, html);
    }
  }
  const sources = gameFiles();
  for (const [path, source] of sources) {
    const file = relative("src", path);
    const constants = new Map<string, string>();
    function literal(n: ts.Node): string | undefined {
      if (ts.isStringLiteralLike(n)) return n.text;
      if (ts.isIdentifier(n)) return constants.get(n.text);
      if (ts.isTemplateExpression(n)) {
        let result = n.head.text;
        for (const part of n.templateSpans) {
          const value = literal(part.expression);
          if (value === undefined) return;
          result += value + part.literal.text;
        }
        return result;
      }
      if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        const a = literal(n.left), b = literal(n.right);
        if (a !== undefined && b !== undefined) return a + b;
      }
    }
    function visit(n: ts.Node) {
      if (ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name) && ts.isSourceFile(n.parent.parent.parent)) {
        const value = literal(n.initializer);
        if (value !== undefined) constants.set(n.name.text, value);
      }
      const text = ts.isStringLiteralLike(n) || ts.isTemplateLiteralToken(n) ? n.text : ts.isBinaryExpression(n) || ts.isTemplateExpression(n) ? literal(n) : null;
      if (text) {
        const parent = n.parent;
        const name = ts.isVariableDeclaration(parent) ? parent.name.getText(source) : "";
        if (unused.has([file, name, text].join(":"))) return;
        // Old platinum blade aliases are lookup keys, never a loader argument.
        if (["view/compressed-assets.ts", "view/texture-hashes.ts"].includes(file) &&
            ts.isPropertyAssignment(parent) && parent.name === n && text.startsWith("/art-src/")) return;
        // Keys of the duplicate-file table are relative to the game's asset root (public/.../vfx/buddha/art-src/).
        if (file === "view/shared-files.ts" && ts.isPropertyAssignment(parent) && parent.name === n &&
            existsSync(join("public/assets/immortality-cultivation", text))) return;
        // Local bases in the two metadata resolvers are for non-browser tests only.
        if (/https?:\/\/(?:localhost|127\.|0\.0\.0\.0|[^/]+\.local)/i.test(text) &&
            !(text === "http://localhost/" && ["view/vat.ts", "view/impostor.ts"].includes(file)) &&
            !(file === "kit/learning/contract.ts" && name === "PARENT_ORIGIN")) issues.add(file + ": " + text);
        const value = text.startsWith("assets/") ? "/" + text : text;
        for (const match of value.matchAll(/\/(?:assets|art-src|src|@fs)\/[\w./@%-]*/g)) {
          let url = match[0];
          if (url.startsWith("/art-src/")) {
            // Only this manifest and the rain lab's tex inputs go through massArtPath.
            const command = file === "view/skills/sword-command-fx.ts" && ts.isPropertyAssignment(parent) &&
              ts.isVariableDeclaration(parent.parent.parent.parent) && parent.parent.parent.parent.name.getText(source) === "ART";
            const rain = file === "view/skills/sword-rain-mass-fx.ts" &&
              (["V2", "MASS", "V3", "K_ULT", "TIP_GLOW"].includes(name) ||
                ["V2 +", "V3 +", "MASS +", "K_ULT +"].some(prefix => n.getText(source).startsWith(prefix)) ||
                ts.isArrayLiteralExpression(parent) && parent.parent.parent.getText(source).endsWith(".map(tex)") ||
                ts.isCallExpression(parent) && parent.expression.getText(source) === "tex" ||
                ts.isPropertyAssignment(parent) && parent.name.getText(source) === "path");
            if (command || rain) url = massArtPath(url);
          }
          // Dynamic stems are checked via their catalogues below and HTTP in packaged-xa212.
          const stem = ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isBinaryExpression(parent) ||
            (file === "view/skills/van-kiem-v13/kit.ts" && name === "CRACK"); // completed in CARDS
          if (!stem || url.endsWith("/") || !url.startsWith("/assets/") || /\.[a-z0-9]{2,6}$/i.test(url)) check(url, file);
        }
      }
      ts.forEachChild(n, visit);
    }
    visit(source);
  }
  for (const css of [IC_CSS, THEME_ART_CSS, WORD_STYLE_CSS]) {
    for (const [, url] of css.matchAll(/url\(["']?(\/assets\/[^"')]+)["']?\)/g)) check(url!, "CSS");
  }
  for (const rank of RANKS) check("/assets/immortality-cultivation/ui/icons-xu04/64/rarity-petals-" + rank + ".webp", "rank");
  for (const id of Object.values(LETTER_TATTOO_SOURCES)) check("/assets/immortality-cultivation/ui/letter-tattoo/" + id + "-mask.png", "letter");
  for (const id of Object.values(CUTIN_IMAGES)) check("/assets/immortality-cultivation/ui/cutins/" + id, "cutin");
  for (const skill of visibleSkills()) {
    const still = previewStill(skill.id);
    if (still) check(still, skill.id);
  }
  for (const sound of [...SOUNDS, ...BACKLOG_SOUNDS, ...CALLOUT_SOUNDS, ...Object.values(SKILL_AUDIO).flatMap(s => s.sounds)])
    for (const url of [...sound.files ?? [], ...sound.shortFiles ?? []]) check(url, sound.id);
  for (const skill of [...BASE_SKILLS, ...visibleSkills()]) {
    const { frame, icon, atlas, edge } = skillAuraStyle(skill);
    for (const url of [frame, icon, atlas, edge]) if (url) check(url, skill.id);
  }
  for (const boss of Object.values(BOSS_ASSETS)) for (const url of [boss.url, ...boss.extraUrls ?? []]) check(url, boss.id);
  for (const url of [...firstFrame, ...firstImages]) check(url, "preload");
  for (const url of approvedMaps) check("/assets/immortality-cultivation/" + url, "compressed");
  console.log("Player modules", sources.size, "unique paths", paths.size);
  expect([...issues]).toEqual([]);
});
