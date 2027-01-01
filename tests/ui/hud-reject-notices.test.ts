import ts from "typescript";
import { expect, it } from "vitest";
import type { SimCommandType } from "../../src/content/types";
import { noticeFor, TOLD } from "../../src/ui/hud";

function literals(node?: ts.Node): string[] {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  return [];
}

function walk(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node);
  ts.forEachChild(node, child => walk(child, visit));
}

function rejectionPairs() {
  const pairs = new Set<string>();
  function add(commands: string[], reasons: string[]) {
    for (const command of commands) for (const reason of reasons) pairs.add(command + ":" + reason);
  }

  for (const path of ts.sys.readDirectory("src/sim", [".ts"], undefined, ["**/*.ts"])) {
    const file = ts.createSourceFile(path, ts.sys.readFile(path)!, ts.ScriptTarget.Latest, true);
    const helpers = new Map<string, string[]>();
    const calls: ts.CallExpression[] = [];
    walk(file, node => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && /^(reject|rejected)$/.test(node.expression.text)) {
        calls.push(node);
      }
      // Inspect the payload itself so aliases such as out(world, ...) count too.
      if (!ts.isObjectLiteralExpression(node) || !ts.isCallExpression(node.parent)) return;
      function field(name: string) {
        for (const property of (node as ts.ObjectLiteralExpression).properties) {
          if (ts.isPropertyAssignment(property) && property.name.getText(file) === name) return property.initializer;
        }
      }
      if (!literals(field("type")).includes("rejected")) return;
      const commands = literals(field("command"));
      add(commands, literals(field("reason")));
      const owner = ts.findAncestor(node, n => ts.isFunctionDeclaration(n) || ts.isArrowFunction(n));
      const name = owner && ts.isFunctionDeclaration(owner) ? owner.name : owner && ts.isVariableDeclaration(owner.parent) ? owner.parent.name : undefined;
      if (name) helpers.set(name.getText(file), commands);
    });
    for (const call of calls) {
      const fixed = helpers.get(call.expression.getText(file));
      if (!fixed) throw new Error("Unresolved rejection helper in " + path);
      const args = call.arguments;
      // shop passes a literal command, world forwards a dynamic command.
      const commands = fixed.length ? fixed : literals(args[1]);
      add(commands.length ? commands : [...TOLD], literals(args[args.length - 1]));
    }
  }
  return pairs;
}

function notice(command: SimCommandType, reason: string) {
  return noticeFor({ type: "rejected", tick: 1, command, reason }, 0);
}

it("keeps simulation rejections silent or readable in English", () => {
  const pairs = rejectionPairs();
  for (const sample of ["start:no-waves", "buy:linh-sa", "consumable:slot", "card:pick", "auto:range", "ultimate:target"]) {
    expect(pairs.has(sample), sample).toBe(true);
  }
  for (const command of TOLD) {
    expect(pairs.has(command + ":realm")).toBe(true);
    for (const pair of pairs) {
      if (!pair.startsWith(command + ":")) continue;
      const result = notice(command, pair.slice(command.length + 1));
      if (result === null) continue;
      expect(result.text, pair).toMatch(/[A-Za-z]/);
      expect(result.text, pair).not.toMatch(/[a-z0-9]+-[a-z0-9]+|\?q=|[À-ỹ]|^Unavailable:/i);
    }
  }
});

it("explains actionable rejections and hides internal details", () => {
  for (const command of ["buy", "place", "upgrade", "sell"] as const) {
    expect(notice(command, "phase")?.text).toBe("Shop before each wave");
  }
  expect(notice("consumable", "slot")?.text).toBe("Use pouch slot 1 or 2");
  expect(notice("continue", "card-offer")?.text).toBe("Choose a card first");
  expect(notice("start", "no-waves")?.text).toBe("This run has no waves");
  expect(notice("place", "occupied")?.text).toBe("Try a free slot");
  expect(notice("buy", "item")?.text).toBe("Try a new item");
  expect(notice("card", "pick")).toBeNull();
  expect(notice("auto", "range")).toBeNull();
  for (const reason of ["internal-only", "trial-result", "realm"]) expect(notice("start", reason)).toBeNull();
  for (const reason of ["unknown-reason", "constructor"]) expect(notice("place", reason)?.text).toBe("Try again");
});
