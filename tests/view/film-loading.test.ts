import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { buildNoise } from "../../src/view/skills/forge/sword-guard-v17-kit";
import { volumeNoise as meteor } from "../../src/view/skills/forge/meteor/element-gather-kit";
import { volumeNoise as palm } from "../../src/view/skills/forge/space/element-gather-kit";
import { volumeNoise as court } from "../../src/view/skills/volume-noise";
import { billows } from "../../src/view/skills/forge/palms/gale2-clouds";
import { bakeStones } from "../../src/view/skills/forge/meteor/stone-data";
import { prepareStones, stones, splitStones } from "../../src/view/skills/forge/meteor/stone-cache";
import { joinMatchResources } from "../../src/view/match-resources";

it("keeps the original film grain bytes and releases the shared volume once per match", () => {
  const leave = joinMatchResources();
  const cube = meteor(), plane = buildNoise();
  const released = vi.fn();
  cube.addEventListener("dispose", released);
  try {
    expect(palm()).toBe(cube);
    expect(court()).toBe(cube);
    const digest = (bytes: ArrayBufferView) => createHash("sha256")
      .update(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)).digest("hex");
    expect(digest(plane.image.data)).toBe("3a692e4cba8b46c49cc9185cdee451fd2e77ece9cade3cfa7b1ca84e3cca0198");
    expect(digest(billows().image.data)).toBe("716c830da748e1fbf161d51c52b088202fd7a21bb89f95c9f7fcad0631273622");
    expect(digest(cube.image.data)).toBe("2e7bee96a818c70ccf4cad7326679831c57148eb2ed5a69ec1f9c7e5fa99fb05");
  } finally { leave(); }
  expect(released).toHaveBeenCalledTimes(1);
  const again = joinMatchResources();
  try { expect(palm()).toBe(cube); } finally { again(); }
  expect(released).toHaveBeenCalledTimes(2);
  cube.removeEventListener("dispose", released);
});

it("transfers all seven Meteor Fall meshes unchanged, with the original shared attributes", async () => {
  const stop = vi.fn();
  vi.stubGlobal("Worker", class {
    terminate = stop;
    onmessage!: (event: { data: ReturnType<typeof bakeStones>["data"] }) => void;
    constructor() {
      queueMicrotask(() => {
        const { data, transfer } = bakeStones();
        this.onmessage({ data: structuredClone(data, { transfer }) });
      });
    }
  });
  try {
    await Promise.all([prepareStones(), prepareStones()]);
    expect(stop).toHaveBeenCalledTimes(1);
    const source = stones()[1]!, pieces = splitStones(source);
    const hash = createHash("sha256");
    for (const g of [...stones(), ...pieces]) {
      hash.update(g.index!.array);
      for (const [key, a] of Object.entries(g.attributes)) hash.update(key).update(a.array);
    }
    // Original r14 positions, normals, triangles, and split attributes in construction order.
    expect(hash.digest("hex")).toBe("3342615d9ea24bb14603dcda506cf1d4a01a68dc151ade71a8e41ad12fb54b7d");
    for (const g of pieces) {
      expect(g.index).toBe(source.index);
      expect(g.getAttribute("aO")).toBe(source.getAttribute("position"));
    }
  } finally { vi.unstubAllGlobals(); }
});
