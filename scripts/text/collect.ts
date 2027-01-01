/** Run from the game root with tsx scripts/text/collect.ts [root]. No DOM or game imports. */
import { readFileSync, readdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

export type Copy = { file: string; line: number; screen: string; role: string; text: string };
const screens: [RegExp, string][] = [
  [/tinh-tu|trial-set/, "Meditation"], [/quick|settings|word-style|letter-tattoo|word-fx-effect|kits/, "Settings"],
  [/pass-lesson|bluestone/, "Bluestone Pass"], [/goals/, "Goals"], [/reward/, "Rewards"],
  [/run-event-input/, "Events"], [/mastery/, "Mastery"], [/pace/, "Typing speed"], [/menu/, "Pause"], [/shop|mechanisms|consumables/, "Shop"],
  [/run-cards|cards\.ts/, "Wave cards"], [/results/, "Results"], [/review/, "Review"],
  [/word-book/, "Word book"], [/learning-frame|speech/, "Learning"], [/realm|trial-templates|talismans/, "Realm of Insight"],
  [/skill-cutin|talisman-pouch/, "Talismans"], [/foes\.ts|beasts\.ts/, "Wave preview"],
  [/wave-card|beasts|boss\.ts|elites/, "Wave preview"], [/ban-quyet/, "Skill words"],
  [/short-modes/, "Twin Tide / Daily Trial"], [/paths|path-screen/, "Hidden Paths"], [/mode-map|mode-screen/, "Modes"], [/garden/, "Word Garden"], [/hunt/, "King Hunt"], [/app\.ts|index.html|stage-m0a/, "Game"], [/key-legend|skin/, "Controls"],
  [/skill-|slot4|school-kiem|forge|content\/data\//, "Skills"],
];
const dataModes = /\/(short-modes|paths|garden|hunt)\.ts$/;
export const vietnamese = /[àáâãèéêìíòóôõùúýăđĩũơư\u1ea0-\u1ef9\u0300-\u0303\u0309\u0323]/iu;
const nonCopy = /^(?:Arrow\w+|Digit\w*|Key[A-Z]|Numpad\w*|PageUp|PageDown|(?:Escape|Space|Enter|Backspace|Tab|Shift|Control|Meta|Alt)$|F\d+|[A-Z]\d+(-\w+)?|T-[A-Z]|M\d+ |IC |Be Vietnam Pro|(?:webkit|[a-z]+)[A-Z])/;
const assets = /(?:\.(?:png|webp|json|woff2?|ttf|webm|svg|css|ts)\b|^ic-|^tt-|^kit-|^data-|^aria-|^--|^#|^\.\S|^url\(|^var\(|^rgb|^[-\w]+\(|\bpx\b|font-family|^['"]?Cormorant|^Georgia,|^"Cinzel|^lining-nums|^color \d|^clip-path |^\[|^M\d+ |^\/|\dpx\b|var\(--|rgba?\(|^:root|^0 auto$|^.* ic-|^.*(?:data-word|alt)=")/;
const lower = /^(?:more|of|min|level|is|recovers|skill|skills|peaks,|groups|long,|free|limit reached|pass|renew|post|elite|foes|beasts|attacking|echoes?|cracked|empty|slots?|escort|range|radius|dash|long|wide|s|m|words|seconds|missed|left|unavailable|typed|off|new|and|with|fixed|slips|allowed|choose|submit|start|select|delete|close|release|confirm|scroll)$/;

function files(root: string, dir: string): string[] {
  return readdirSync(join(root, dir), {withFileTypes:true}).flatMap(e => {
    const file = dir + "/" + e.name;
    if (/\/(?:lab|debug|bench|lookdev)(?:[/.~-]|$)/.test(file)) return [];
    return e.isDirectory() ? files(root, file) : file.endsWith(".ts") ? [file] : [];
  });
}
function skip(n: ts.Node) {
  for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
    // The development handle is optional in builds without the debug tools.
    if (ts.isVariableDeclaration(p) && p.type) {
      const types = ts.isUnionTypeNode(p.type) ? p.type.types : [p.type];
      if (types.some(t => ts.isTypeReferenceNode(t) && t.typeName.getText() === "IcHandle")
          && types.every(t => t.kind === ts.SyntaxKind.UndefinedKeyword || t.getText() === "IcHandle")) return true;
    }
    // The optional feel playtest only enters the match header in dev (app.ts).
    if (ts.isVariableDeclaration(p) && p.name.getText() === "makeCamp") return true;
    if (ts.isIfStatement(p) && p.expression.getText() === "offer" &&
        p.thenStatement.getText().includes("makeCamp()")) return true;
    if (ts.isNewExpression(p) && p.expression.getText().endsWith("Error")) return true;
    if (ts.isCallExpression(p) && /\.(?:startsWith|endsWith|includes|indexOf|replace)$/.test(p.expression.getText()) && p.arguments[0] === n) return true;
    if (ts.isTypeNode(p) || ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isThrowStatement(p)
        || ts.isCaseClause(p) && p.expression === n || ts.isPropertyAssignment(p) && p.name === n) return true;
    if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
        && /^(?:import\.meta\.env\.DEV|dev|debug|options\.debug)\b/.test(p.left.getText()) && p.right.pos <= n.pos) return true;
    if (ts.isIfStatement(p) || ts.isConditionalExpression(p)) {
      const branch = ts.isIfStatement(p) ? p.thenStatement : p.whenTrue;
      const condition = (ts.isIfStatement(p) ? p.expression : p.condition).getText();
      if (/^(?:import\.meta\.env\.DEV|dev|debug|options\.debug|world\.feel)\b/.test(condition)
          && branch.pos <= n.pos && n.end <= branch.end) return true;
    }
    if (ts.isCallExpression(p) && /^(?:console\.|.*\.(?:closest|matches|querySelectorAll?|addEventListener|removeEventListener|createElement|classList\.)|import$)/.test(p.expression.getText())) return true;
    if (ts.isBinaryExpression(p) && /^(?:===?|!==?)$/.test(p.operatorToken.getText())) return true;
  }
  return false;
}
function pagePart(file: string, line: number, src: string) {
  if (file.endsWith("trial-set.ts")) return src.slice(0, src.indexOf("TRIAL_LESSONS")).split("\n").length > line
    ? "Skill words" : "Meditation";
  if (file.endsWith("topics.ts")) return "Meditation · session";
  if (file.endsWith("/ui/page.ts")) {
    const block = src.split("\n").slice(0,line).join("\n");
    if (block.includes('data-screen="loading"')) return "Meditation · loading";
    const part = [...block.matchAll(/screen = "(home|khau-quyet|session|end)"/g)].at(-1)?.[1];
    return part ? "Meditation · "+part : "Meditation";
  }
  return screens.find(([pattern]) => pattern.test(file))?.[1] ?? "HUD";
}
export function collect(root = process.cwd()): Copy[] {
  const out: Copy[] = [];
  const entries = readdirSync(root).filter(file => file === "index.html" || file === "tinh-tu.html");
  const app = files(root, "src/app").filter(file =>
    /\/(app|pace-card|quick|typing-pace|mastery|goals|pass-lesson|reward-catalog|reward-journal|rewards|run-event-input|word-book-model)\.ts$/.test(file) ||
    /\.(?:textContent|innerHTML|innerText|title|placeholder)\s*=|setAttribute\(["']aria-label/.test(readFileSync(join(root, file), "utf8")));
  const list = [...entries, ...files(root, "src/ui"), ...app,
    ...files(root,"src/tinh-tu/ui"), ...files(root,"src/content/data"), "src/tinh-tu/main.ts",
    "src/view/offscreen-foe-arrows.ts", "src/tinh-tu/sim/topics.ts",
    "src/kit/ui/quick-settings/quick-settings.ts", "src/kit/speech/speech.ts"];
  // The digest includes the original content. Only collect the wording that reaches the view.
  const currency = /CURRENCY_NAME = "([^"]+)"/.exec(readFileSync(join(root,"src/ui/currency.ts"),"utf8"))?.[1];
  const overrides = new Set<string>();
  for (const [name,marker] of [["skill-book","descriptions"],["run-cards-art","trialCopy"]] as const) {
    const code = readFileSync(join(root,"src/ui/"+name+".ts"),"utf8");
    const table = code.split("const "+marker+":")[1]?.split("};")[0] ?? "";
    for (const m of table.matchAll(/"([a-z0-9-]+)":\s*"/g)) overrides.add(m[1]!);
  }
  for (const file of list.sort()) {
    if (/\/(?:sender|word-fx-images)\.ts$|\/ornaments\//.test(file)) continue;
    const src = readFileSync(join(root,file),"utf8");
    const add = (line:number, text:string, role = "UI") => {
      const value = text.trim();
      if (!value || value.startsWith("(prefers-reduced-motion:")) return;
      out.push({file,line,screen:pagePart(file,line,src),role,text:value});
    };
    if (file.endsWith(".html")) {
      const html = src.replace(/<!--[\s\S]*?-->/g, s=>s.replace(/[^\n]/g," "));
      for (const m of html.matchAll(/>([^<>]*\p{L}[^<>]*)<|(?:content="(?!width=)|(?:alt|title|aria-label)=")([^"]+)"/gu))
        add(html.slice(0,m.index).split("\n").length, m[1] ?? m[2]!);
      continue;
    }
    const sf = ts.createSourceFile(file,src,ts.ScriptTarget.Latest,true);
    const visit = (n:ts.Node):void => {
      if (!ts.isStringLiteralLike(n) && !ts.isTemplateExpression(n)) { ts.forEachChild(n,visit); return; }
      if (skip(n)) return;
      const line = sf.getLineAndCharacterOfPosition(n.getStart()).line+1;
      const parent = n.parent;
      // A WebGL [stage, source] pair contains shader code, not a label.
      if (ts.isArrayLiteralExpression(parent) && parent.elements[1] === n) {
        const stage = parent.elements[0]!;
        if (ts.isPropertyAccessExpression(stage) && /^(VERTEX|FRAGMENT)_SHADER$/.test(stage.name.text)) return;
      }
      const key = ts.isPropertyAssignment(parent) ? parent.name.getText() : "";
      const t = ts.isTemplateExpression(n)
        ? n.head.text+n.templateSpans.map(s=>"{"+s.expression.getText()+"}"+s.literal.text).join("") : n.text;
      if (file.endsWith("/app/goals.ts")) {
        if (ts.findAncestor(n, ts.isFunctionDeclaration)?.name?.text === "displayGoal") add(line,t);
        return;
      }
      if (file.endsWith("/word-book-model.ts")) {
        // Omit keyboard rows, sample sentences and shelf IDs.
        const fn = ts.findAncestor(n, ts.isFunctionDeclaration)?.name?.text;
        if (fn !== "advice" && fn !== "wordBookModel") return;
      }
      if (file.endsWith("/app/mastery.ts")) {
        if (/^[A-Z]/.test(t) || vietnamese.test(t)) add(line,t);
        return;
      }
      if (file.endsWith("/sim/topics.ts")) {
        if (key==="vi") add(line,t,"learning-note");
        return;
      }
      if (file.endsWith("trial-set.ts")) {
        const i = ts.isArrayLiteralExpression(parent) ? parent.elements.indexOf(n) : -1;
        if (key==="vi" || i===1) add(line,t,"gloss");
        else if (key==="ipa" || i===2) add(line,t,"IPA");
        else if (key==="text" || i===0) add(line,t,"word");
        else if (key==="name" || key==="topicLabel") add(line,t);
        return;
      }
      if (file.endsWith("trial-templates.ts")) { if(key==="text") add(line,t,"exercise"); return; }
      if (file.includes("content/data/")) {
        if (file.endsWith("/goals.ts") && /^[AWD]\d{2}$/.test(key)) { add(line,t,"reward"); return; }
        if (file.endsWith("/bluestone.ts") && ["before", "after", "lesson"].includes(key)) { add(line,t); return; }
        if (key==="blurb" || key==="description") {
          const obj = parent.parent;
          const id = ts.isPropertyAssignment(obj.parent) ? obj.parent.name.getText().replaceAll('"',"") : /id: "([^"]+)"/.exec(obj.getText())?.[1];
          if (id && overrides.has(id)) return;
        }
        if (key==="name" && /\/(?:boss|stage-m0a)\.ts$/.test(file)) { add(line,t,"proper-name"); return; }
        if (dataModes.test(file)) {
          if (ts.isArrayLiteralExpression(parent) && ts.isPropertyAssignment(parent.parent)
              && ["commands","sample"].includes(parent.parent.name.getText())) add(line,t,"word");
          else if (/^[A-Z]/.test(t) || vietnamese.test(t) || t.includes("{good}")) add(line,t,"catalogue");
        } else if (["name","shortName","blurb","description","rarity"].includes(key) || basename(file)==="forge.ts" && /^[A-Z].* Dragon$/.test(t))
          add(line,t,key==="name"||!key ? "name" : key);
        return;
      }
      if (file.endsWith("quick-settings.ts") && key==="pending") { add(line,t); return; }
      if (file.endsWith("speech.ts") && !parent.getText().startsWith("speechNotice(")) return;
      if (currency && ts.isBinaryExpression(parent) && parent.left === n && parent.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        const suffix = parent.right.getText();
        if (suffix === "CURRENCY_NAME" || suffix === "CURRENCY_NAME.toLowerCase()") {
          add(line, t + (suffix === "CURRENCY_NAME" ? currency : currency.toLowerCase()));
          return;
        }
      }
      if (file.endsWith("/app.ts") && /^(?:off|slots|Arrow)$/.test(t)) return;
      if (file.endsWith("typing-pace.ts") && t.includes(":pace:")) return;
      if (file.endsWith("page.ts") && /^(?:Page|Up|off)$/.test(t)) return;
      if (file.endsWith("mode-map.ts") && ts.isCallExpression(parent) && parent.expression.getText() === "best" && parent.arguments[1] === n) { add(line,t); return; }
      if (file.endsWith("run-event-input.ts") && /^ (?:gold|energy|Qi)$/i.test(t)) { add(line,t); return; }
      if (file.endsWith("run-cards.ts") && t === " gold") { add(line,t); return; }
      if (file.endsWith("run-cards.ts") && /^(renew|pass)$/.test(t) && !ts.isBinaryExpression(parent)) return;
      if (file.endsWith("realm-of-insight.ts") && t==="Restore the word: ") return;
      if (file.endsWith("wave-card.ts") && t==="elite" && ts.isArrayLiteralExpression(parent)) { add(line,t); return; }
      if (file.endsWith("key-legend.ts") && ts.isArrayLiteralExpression(parent) && t.includes(" ")) {
        add(line,t.replace(/^(?:(?:left|right|up|down|enter|upgrade|sell|escape|shop|backspace|item-[123]) )+/,""));
        return;
      }
      if (/[;{}]\s*[\w.-]+:\s*[^}]*;|\/\*/.test(t)) {
        for (const m of t.matchAll(/\bcontent:\s*["']([^'"]+)["']/g)) if (/\p{L}/u.test(m[1]!)) add(line,m[1]!);
        return;
      }
      if (ts.isTemplateExpression(n)) {
        for (const span of n.templateSpans) visit(span.expression);
        if (file.endsWith("run-cards.ts") && t.includes("renewState.available")) return;
      }
      if (/<\/?[a-z]|^["']? *>/i.test(t) && file.includes("tinh-tu")) {
        for(const m of t.matchAll(/(?:aria-label|title|alt)="([^"]+)"/g)) add(line,m[1]!);
        for(const part of t.replace(/<[^>]*(?:>|$)|^[^<>]*>/g,"\n").split("\n"))
          if (/\p{L}/u.test(part) && !/^(?:tt-|look-|[a-z]+=")/.test(part)) add(line,part.replace(/^"\. /, ""));
        return;
      }
      const v = ts.isTemplateExpression(n)
        ? [n.head.text, ...n.templateSpans.map(span => span.literal.text)].join(" ").trim()
        : t.trim();
      if (file.endsWith("skin.ts") && ts.isPropertyAssignment(parent) && ts.isVariableDeclaration(parent.parent.parent) && parent.parent.parent.name.getText() === "named") {
        add(line,t,"key");
        return;
      }
      // Read text arguments before filtering CSS, key codes or lower-case identifiers.
      const shown = ts.isCallExpression(parent) && (
        (parent.expression.getText() === "text" && file.endsWith("realm-of-insight.ts") && parent.arguments[2] === n) ||
        (parent.expression.getText() === "el" && parent.arguments[3] === n) ||
        (parent.expression.getText() === "setText" && parent.arguments[1] === n) ||
        (parent.expression.getText().endsWith(".setAttribute") && parent.arguments[1] === n
          && /^["'](?:aria-label|alt|title|placeholder)["']$/.test(parent.arguments[0]!.getText()))
      );
      if (shown || ["label","hint","section","description"].includes(key) ||
          ts.isBinaryExpression(parent) && parent.right === n && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          /\.(?:textContent|title|alt|placeholder)$/.test(parent.left.getText()) && !assets.test(v)) {
        if (/[\p{L}\d]/u.test(v)) add(line,t);
        return;
      }
      // Shader fragments can be assembled from several template literals.
      // Keep explicit UI text above, even if it quotes a GLSL declaration.
      if ((ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) &&
          (/^(?:(?:uniform|in|out)\s+\w+\s+[\w, ]+;|(?:float|vec[234])\s+\w+\([^)]*\)\s*\{)/.test(v) ||
           /^(?:vec[234]\s+\w+\s*=\s*[^;\n]+;\s*){2}/.test(v))) return;
      if (file.endsWith("skill-book.ts") && ts.isArrayLiteralExpression(parent) &&
          ts.isVariableDeclaration(parent.parent.parent) && parent.parent.parent.name.getText() === "elements") {
        add(line, t);
        add(line, t.charAt(0).toUpperCase() + t.slice(1), "filter");
        return;
      }
      if (file.endsWith("skin.ts") && t === "Num ") { add(line,t,"key"); return; }
      if (/^(alt|off|confirm|new|Key|:root)$/.test(v) || t.startsWith(":root") || v==="range" && !file.endsWith("skill-range.ts")) return;
      if (vietnamese.test(v)) { add(line,t); return; }
      if (!v || assets.test(v) || nonCopy.test(v) || !/\p{L}/u.test(v)) return;
      const direct = /(?:\.textContent|\.title|\.alt|\.placeholder)\s*=|setAttribute\(["'](?:aria-label|title|alt|placeholder)["'],|createTextNode\(/.test(parent.getText());
      if (direct || /[A-Z]|\w[ ,:;·]+[a-z]|^[+−]\d|^.{0,3} [a-z]/.test(v)
          || (lower.test(v) || /^(?:matches|requires|contains|replaced|echo|upgrade,|sell|elite|post)$/.test(v)) &&
            (t!==t.trim() || ts.isConditionalExpression(parent) || ts.isBinaryExpression(parent) || file.endsWith("shop-mode.ts") && key==="post")
          || /^(?:boss group|elite group|ground strip|any escort slot)$/.test(v)
          || file.endsWith("skill-book.ts") && ts.isArrayLiteralExpression(parent)) add(line,t);
    };
    visit(sf);
  }
  return out;
}
if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  console.log(JSON.stringify(collect(process.argv[2])));
