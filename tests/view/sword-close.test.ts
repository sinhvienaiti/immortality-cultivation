import { setImmediate as nextTurn } from "node:timers/promises";
import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { HERO_ASSETS } from "../../src/content/hero-assets";
import { beginModelReads } from "../../src/view/game-assets";
import { createLineVolleyFx } from "../../src/view/line-volley-fx";
import { joinMatchResources } from "../../src/view/match-resources";
import { createPlayerView } from "../../src/view/player-view";
import { createRenderer } from "../../src/view/renderer";
import { SwordFxBridge } from "../../src/view/skills/sword-fx-bridge";
import { createSwords } from "../../src/view/swords";
import { waitForReady } from "../limits";
import { Canvas } from "./lifecycle/canvas";

// One triangle and a socket, parsed by the same GLTFLoader as a binary file.
function model(path: string) {
  const bytes = Buffer.from(new Float32Array([-.1, 0, 0, .1, 0, 0, 0, 1, 0]).buffer);
  return new Response(JSON.stringify({
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: path === HERO_ASSETS.model
      ? [{ mesh: 0, children: [1] }, { name: "sword_float" }]
      : [{ mesh: 0, name: path === HERO_ASSETS.sword ? "test_sword" : "other" }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: bytes.length, uri: "data:application/octet-stream;base64," + bytes.toString("base64") }],
    bufferViews: [{ buffer: 0, byteLength: bytes.length }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [-.1, 0, 0], max: [.1, 1, 0] }],
  }));
}

function open() {
  const r = createRenderer(new Canvas() as unknown as HTMLCanvasElement, "low");
  const release = beginModelReads(r), leave = joinMatchResources();
  const player = createPlayerView(r, { presence: false });
  const pool = createSwords(r, 5);
  const line = createLineVolleyFx(r.layers.fx, undefined, { gl: r.stage.renderer });
  const bridge = new SwordFxBridge(r, { seat: 0, reduced: () => false, shake() {}, hitStop() {} });
  const status = { ready: false, late: 0 };
  const ready = Promise.all([pool.ready, bridge.ready()]).then(() => { status.ready = true; });
  const actors = r.layers.actors;
  return {
    status, ready, actors, bridge,
    close() {
      release(); player.dispose(); pool.dispose(); line.dispose(); bridge.dispose(); leave(); r.dispose();
      for (const layer of [actors, r.layers.fx]) layer.addEventListener("childadded", () => status.late++);
    },
  };
}

afterEach(() => { vi.unstubAllGlobals(); });

it("settles only the closed stage while the shared sword response is still withheld", async () => {
  vi.stubGlobal("self", { URL, cancelAnimationFrame() {} });
  vi.stubGlobal("HTMLCanvasElement", Canvas);
  vi.stubGlobal("ProgressEvent", Event);
  vi.stubGlobal("document", { createElementNS: () => new class extends EventTarget {
    width = 1; height = 1;
    set src(_: string) { queueMicrotask(() => this.dispatchEvent(new Event("load"))); }
  }() });
  vi.stubGlobal("Request", class extends Request {
    constructor(url: string, init: RequestInit) { super(new URL(url, "http://test.invalid"), init); }
  });
  const local = fetch;
  let send!: () => void, requests = 0, built = 0, released = 0, grips = 0;
  const gate = new Promise<void>(resolve => { send = resolve; });
  vi.stubGlobal("fetch", async (input: Request | string) => {
    const url = new URL(typeof input === "string" ? input : input.url, "http://test.invalid");
    if (url.protocol === "data:") return local(input);
    if (url.pathname === HERO_ASSETS.sword) { requests++; await gate; }
    if (url.pathname.endsWith("/a3-gait.glb")) return new Response(null, { status: 404 });
    return model(url.pathname);
  });

  // Count ownership transitions without keeping a spy's list of receivers or results.
  const swordReturns: number[] = [];
  const seen = new WeakSet<T.BufferGeometry>();
  const add = T.Object3D.prototype.add;
  T.Object3D.prototype.add = function (...children) {
    if (this.name === "hero-a3") {
      built++;
      children[0]!.traverse(o => {
        if (o instanceof T.Mesh) o.geometry.addEventListener("dispose", () => released++);
      });
    }
    for (const child of children) {
      if (!(child instanceof T.Mesh) || child.name !== "test_sword" || seen.has(child.geometry)) continue;
      seen.add(child.geometry);
      const index = swordReturns.push(0) - 1;
      child.geometry.addEventListener("dispose", () => { swordReturns[index]!++; });
    }
    if (this.name === "sword_float") grips++;
    return add.apply(this, children);
  };
  try {
    let a: ReturnType<typeof open> | undefined = open();
    const b = open(), closed = a.status;
    await waitForReady(() => expect(built).toBe(2));
    await nextTurn();
    expect(requests).toBe(1);
    a.close();
    a = undefined;
    await nextTurn(); // Drain promise reactions only. No GC or timed collection assertion.
    expect.soft(closed.ready).toBe(true);
    expect.soft(released).toBe(1);
    expect(b.status.ready).toBe(false);
    expect(b.actors.getObjectByName("hero-a3")).toBeUndefined();
    send();
    await b.ready;
    await waitForReady(() => {
      expect(b.actors.getObjectByName("a3-sword-grip")).toBeDefined();
      expect(swordReturns).toHaveLength(3);
    });
    await nextTurn();
    expect(b.bridge.active).toBe(true);
    expect(closed.late).toBe(0);
    expect.soft(grips).toBe(1);
    expect(requests).toBe(1);
    // One cached source and two private hand parses. Only the late hand has been returned.
    expect([...swordReturns].sort()).toEqual([0, 0, 1]);
    b.close();
    expect([...swordReturns].sort()).toEqual([0, 1, 1]);
    expect(released).toBe(2);
  } finally {
    send();
    T.Object3D.prototype.add = add;
  }
});
