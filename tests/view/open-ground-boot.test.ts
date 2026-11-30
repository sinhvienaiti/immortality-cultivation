import * as THREE from "three";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createMatchRunner } from "../../src/app/match";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { StageDef } from "../../src/content/types";
import { GROUND_TEXTURE_URLS } from "../../src/view/ground";
import { OPEN_PROP_URLS, OPEN_GROUND_URLS } from "../../src/view/open-ground";
import { createStageView, type StageView } from "../../src/view/stage";
import type { Renderer3D } from "../../src/view/renderer";
import { testHeader } from "../local/fakes";

// Execute the app's real scene initializer: a view-only test would miss the
// base-stage argument that used to defer open textures until frame().
const file = ts.createSourceFile("app.ts", readFileSync("src/app/app.ts", "utf8"), ts.ScriptTarget.Latest, true);
let initializer: ts.Expression | undefined;
function visit(node: ts.Node): void {
  if (ts.isVariableDeclaration(node) && node.name.getText(file) === "scene" && node.initializer &&
      ts.isCallExpression(node.initializer) && node.initializer.expression.getText(file) === "createGreyBoxView") initializer = node.initializer;
  ts.forEachChild(node, visit);
}
visit(file);
if (!initializer) throw new Error("App scene initializer missing");
const sceneSource = ts.transpile(`(${initializer.getText(file)})`, { target: ts.ScriptTarget.ESNext });

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function boot(arena?: "open" | "fan") {
  const runner = createMatchRunner(testHeader({ mode: "survival", ...(arena ? { arena } : {}) }), THANH_THACH_AI);
  const renderer = { layers: { ground: new THREE.Group() } } as unknown as Renderer3D;
  const view = runInNewContext(sceneSource, {
    runner, stage: THANH_THACH_AI, renderer, SEAT: 0, reduced: () => false, overlay: null, hudRef: null,
    createGreyBoxView: (host: Renderer3D, options: { stage: StageDef }) => createStageView(host, options.stage),
  }) as StageView;
  return { runner, view };
}

describe("615c arena ground at match creation", () => {
  it("starts all open texture loads before the first prep frame and retains them through every phase", () => {
    vi.stubGlobal("document", {});
    const textures: THREE.Texture[] = [];
    const load = vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => {
      const texture = new THREE.Texture(); textures.push(texture); return texture;
    });
    const { runner, view } = boot("open");
    try {
      expect(runner.world.phase).toBe("prep");
      expect(runner.world.tick).toBe(0);
      expect(load.mock.calls.map(([url]) => url)).toEqual([...Object.values(OPEN_GROUND_URLS), ...Object.values(OPEN_PROP_URLS)]);
      const ground = view.group.getObjectByName("ground")!;
      const floor = ground.getObjectByName("ground-field") as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
      expect(floor.material).toBeInstanceOf(THREE.MeshStandardMaterial);
      expect(ground.getObjectByName("open-organic-rim-a")).toBeUndefined();
      expect(ground.getObjectByName("open-scatter-a")).toBeDefined();
      expect(ground.getObjectByName("open-organic-rim-d")).toBeUndefined();
      expect(ground.getObjectByName("open-top-edge-strip")).toBeUndefined();
      expect(ground.getObjectByName("open-edge-cluster-0")).toBeUndefined();
      // Real image/network time can complete while virtual rAF is still at 0.
      for (const texture of textures) texture.image = { width: 2048, height: 2048, complete: true };
      for (const phase of ["prep", "warning", "wave", "break", "lull", "boss", "victory", "defeat"] as const) {
        view.frame({ ...runner.world, phase }, { dt: 1 / 60 } as FrameInfo);
        expect(view.group.getObjectByName("ground")).toBe(ground);
        expect(floor.material.map!.image.complete).toBe(true);
        expect(floor.material.normalMap!.image.complete).toBe(true);
        expect(load).toHaveBeenCalledTimes(Object.keys(OPEN_GROUND_URLS).length + Object.keys(OPEN_PROP_URLS).length);
      }
    } finally { view.dispose(); }
  });

  it.each([undefined, "fan"] as const)("preserves legacy ground at boot and first prep frame: %s", arena => {
    vi.stubGlobal("document", {});
    const load = vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation(() => new THREE.Texture());
    const { runner, view } = boot(arena);
    try {
      const ground = view.group.getObjectByName("ground")!;
      expect(ground.children.map(child => child.name)).toEqual(["ground-field", "ground-border"]);
      expect(load.mock.calls.map(([url]) => url)).toEqual(Object.values(GROUND_TEXTURE_URLS));
      view.frame(runner.world, { dt: 1 / 60 } as FrameInfo);
      expect(view.group.getObjectByName("ground")).toBe(ground);
      expect(ground.getObjectByName("open-ward-warm")).toBeUndefined();
      expect(load).toHaveBeenCalledTimes(Object.keys(GROUND_TEXTURE_URLS).length);
    } finally { view.dispose(); }
  });
});
