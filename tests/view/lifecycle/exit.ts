import * as T from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { readFileSync } from "node:fs";
import { backstage } from "../../../src/view/backstage";
import { BossArt } from "../../../src/view/boss-art";
import { gameImages, gameModels } from "../../../src/view/game-assets";
import { field, installFiles } from "./field";

export type Field = ReturnType<typeof field>;
export interface Load { ready: Promise<unknown>; close(): void; verify?(): void }
type Step = "art" | "file" | "turn" | "short";
let step = (_: Step) => {};
export function fixtures() {
  let restore: () => void;
  beforeAll(() => {
    restore = installFiles();
    vi.stubGlobal("cancelAnimationFrame", () => {});
    vi.spyOn(T.ImageLoader.prototype, "loadAsync").mockResolvedValue({} as HTMLImageElement);
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close() {} }));
    const load = GLTFLoader.prototype.loadAsync;
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation(async function (this: GLTFLoader, url) {
      // Keep the real boss geometry, morphs, bones and sockets.
      const model = url.includes("/beasts/kings/") ? await new GLTFLoader()
        .register(() => ({ name: "cpu", loadTexture: async () => new T.DataTexture(new Uint8Array(4), 1, 1) }))
        .parseAsync(new Uint8Array(readFileSync("public" + url)).buffer, "") : await load.call(this, url);
      step("file");
      return model;
    });
    const image = gameImages.loadAsync, model = gameModels.loadAsync, acquire = BossArt.prototype.acquire;
    // For one to three assets, distinguish request, pending read, delivery
    // and return to the builder instead of rounding all cuts to the same file.
    async function asset<T>(read: () => Promise<T>) {
      // Exit is an asynchronous event. Never re-enter a view constructor
      // before the caller has received its dispose handle.
      await Promise.resolve(); step("short");
      const request = read();
      await Promise.resolve(); step("short");
      const value = await request;
      step("short"); step("art");
      await Promise.resolve(); step("short");
      return value;
    }
    vi.spyOn(gameImages, "loadAsync").mockImplementation(path => asset(() => image(path)));
    vi.spyOn(gameModels, "loadAsync").mockImplementation(path => asset(() => model(path)));
    vi.spyOn(BossArt.prototype, "acquire").mockImplementation(async function (this: BossArt, path) {
      const t = await acquire.call(this, path); step("art"); return t;
    });
    const texture = T.TextureLoader.prototype.load;
    vi.spyOn(T.TextureLoader.prototype, "load").mockImplementation(function (this: T.TextureLoader, path, done, progress, fail) {
      return texture.call(this, path, t => { step("file"); done?.(t); }, progress, fail);
    });
    const turn = backstage.turn;
    vi.spyOn(backstage, "turn").mockImplementation(async first => { await turn(first); step("turn"); });
  });
  afterAll(() => { vi.restoreAllMocks(); restore(); });
}

export function arena() {
  const f = field();
  // The open field supplies the paving maps that enable the real slab
  // onBeforeCompile hooks (notably Meteor Fall's uPlan and uState).
  const map = new T.Texture(), normalMap = new T.Texture(), roughnessMap = new T.Texture();
  const floor = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial({ map, normalMap, roughnessMap }));
  floor.name = "ground-field";
  f.host.scene.add(floor);
  let freed = 0;
  const ground = [floor.geometry, floor.material, map, normalMap, roughnessMap];
  for (const item of ground) {
    f.gpu.borrowed.add(item);
    item.addEventListener("dispose", () => freed++);
  }
  const dispose = f.dispose;
  f.dispose = () => {
    dispose();
    expect(freed, "borrowed paving").toBe(0);
    for (const item of ground) item.dispose();
  };
  // Enter linkBehind too. Three compiles materials, not geometry for the synthetic cover quad.
  Object.setPrototypeOf(f.gl, T.WebGLRenderer.prototype);
  Object.assign(f.gl, {
    getContext: () => ({ getParameter: () => 1024 }),
    compile(o: T.Object3D) { o.traverse(q => {
      const m = (q as T.Mesh).material;
      if (m) for (const mat of Array.isArray(m) ? m : [m]) f.gpu.material(mat, q.name, true);
    }); },
  });
  return f;
}

export function baseline(f: Field) { return { ...f.gpu.counts(), programs: f.gpu.programCount }; }

// Measure delivered files, including cached samplers, on a complete load first.
// Single-file bosses also have asynchronous assembly turns. No-I/O views use
// their actual create / microtask / ready / handoff boundaries.
export function exits(name: string, open: (f: Field) => Load) {
  it(name + " exits during preload", async () => {
    let kind: Step | "phase" = "phase", total = 4;
    async function run(percent: number) {
      const start = { geometry: 0, texture: 0, material: 0, target: 0, programs: 0 };
      const f = arena();
      let load: Load | undefined, closed = false, late = 0;
      const close = () => {
        if (closed || !load) return;
        load.close(); closed = true;
      };
      const counts = { art: 0, file: 0, turn: 0, phase: 0, short: 0 };
      const progress = (key: keyof typeof counts) => {
        if (++counts[key] === Math.ceil(total * percent / 100) && key === kind) close();
      };
      step = progress;
      const warm = f.host.warm;
      f.host.warm = (...args) => {
        if (closed) late++;
        return warm(...args);
      };
      for (const method of ["initTexture", "initRenderTarget", "compile", "compileAsync", "render", "setRenderTarget"] as const) {
        const original = f.gl[method];
        Object.assign(f.gl, { [method]: (...args: unknown[]) => {
          if (closed) late++;
          return Reflect.apply(original, f.gl, args);
        } });
      }
      try {
        load = open(f);
        if (percent === 0) close();
        progress("phase");
        await Promise.resolve(); progress("phase");
        await load.ready; progress("phase");
        if (percent < 0) {
          kind = counts.art >= 4 ? "art" : counts.file >= 4 ? "file" : counts.turn >= 3 ? "turn" : counts.short ? "short" : "phase";
          // A small GLB has three guaranteed turns (bounds, animator, outline).
          // Extra time-slice yields depend on machine load.
          total = kind === "phase" || kind === "turn" ? 4 : counts[kind];
          if (process.env.SKILL_LOG) console.log("LOAD", name, kind, total, counts);
          close();
        }
        expect(closed, name + " missed " + percent + "% " + kind + " " + JSON.stringify(counts) + "/" + total).toBe(true);
      } finally {
        step = () => {};
        vi.clearAllMocks(); // Do not pin every decoded boss in spy history.
        close();
        await Promise.resolve(); // actors releases a resolved preload via its promise
        f.dispose();
      }
      await new Promise(resolve => setImmediate(resolve));
      load.verify?.();
      expect(late, name + " after close at " + percent).toBe(0);
      expect(baseline(f), name + " " + percent + "% " + f.gpu.details()).toEqual(start);
      expect(f.counts().passes).toBe(0);
    }
    await run(-1);
    for (const percent of [0, 25, 50, 75]) for (let i = 0; i < 5; i++) await run(percent);
  }, 60_000);
}
