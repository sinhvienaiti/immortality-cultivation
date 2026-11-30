import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { FIELD } from "../../src/content/rules";
import type { FlowField } from "../../src/content/types";
import { HEART, STEPS, UNREACHABLE, cellCenterX, cellCenterZ, clearLine, open, type Grid } from "../../src/sim/field";
import { dist, dist2, mmToU } from "../../src/sim/fixed";

/** Observe the actual heap pop order without adding a production export/state field. */
export function probeFlow(grid: Grid): FlowField & { order: number[] } {
  const path = new URL("../../src/sim/field.ts", import.meta.url);
  const source = ts.createSourceFile(path.pathname, readFileSync(path, "utf8"), ts.ScriptTarget.ES2022, true);
  const build = source.statements.find((node): node is ts.FunctionDeclaration => ts.isFunctionDeclaration(node) && node.name?.text === "buildFlow");
  if (!build) throw new Error("field probe: buildFlow missing");
  const text = build.getText(source);
  const result = "return { steps, waypoint, pathU };";
  if (!text.includes(result)) throw new Error("field probe: return shape changed");
  const compiled = ts.transpileModule(text.replace(result, "return { steps, waypoint, pathU, order };"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  const run = runInNewContext(compiled + "\nbuildFlow", {
    HEART, STEPS, UNREACHABLE, heartEdgeU: () => mmToU(FIELD.heartEdgeMm),
    cellCenterX, cellCenterZ, clearLine, open, dist, dist2,
    Int32Array, Uint8Array,
  }) as (grid: Grid) => FlowField & { order: number[] };
  return run(grid);
}
