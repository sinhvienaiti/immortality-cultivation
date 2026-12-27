import { BufferAttribute, Group, Texture } from "three";
import { WebGLAttributes } from "three/src/renderers/webgl/WebGLAttributes.js";
import { describe, expect, it } from "vitest";
import { Sparks as Forge } from "../../src/view/skills/forge/sword-guard-v17-kit";
import { Sparks as Sky } from "../../src/view/skills/forge/light-sword-kit";
import { createLightKit, Sparks as Ward } from "../../src/view/skills/light-sword/kit";
import { createNoise } from "../../src/view/skills/light-sword/noise";

const factories = {
  forge: () => new Forge(new Group()),
  sky: () => new Sky(new Group()),
  ward: () => new Ward(createLightKit("gold", createNoise(() => new Texture())), new Group()),
};

for (const [name, make] of Object.entries(factories)) describe(name, () => {
  function setup() {
    const sparks = make(), geo = sparks.mesh.geometry;
    const attrs = ["iPos", "iVel", "iLife", "iKind"].map(key => geo.getAttribute(key) as BufferAttribute);
    const cap = geo.instanceCount;
    // Exercise the installed renderer's first upload, range merging and callbacks.
    const calls: number[][] = [];
    const buffers = new WebGLAttributes({
      createBuffer: () => ({}), bindBuffer() {}, bufferData() {},
      bufferSubData(_: number, offset: number, data: Float32Array, start = 0, count = data.length) {
        expect(offset).toBe(start * 4);
        calls.push([start, count]);
      },
    } as unknown as WebGL2RenderingContext);
    function draw(...ranges: [number, number][]) {
      for (const attr of attrs) {
        calls.length = 0;
        buffers.update(attr, 34962);
        expect(calls).toEqual(ranges.map(([i, n]) => [i * attr.itemSize, n * attr.itemSize]));
        expect(attr.updateRanges).toHaveLength(0);
      }
      expect(geo.instanceCount).toBe(cap);
    }
    function emit(n: number) {
      for (let i = 0; i < n; i++) sparks.emit(i, i, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13);
      sparks.flush();
    }
    return { sparks, attrs, cap, draw, emit };
  }

  it("sends only new rows after initial allocation and skips idle frames", () => {
    const { emit, draw } = setup();
    emit(13); draw();
    emit(4); draw([13, 4]);
    emit(0); draw();
  });

  it("splits at the end and keeps both spans while hidden", () => {
    const { cap, emit, draw } = setup();
    emit(cap - 3); draw();
    emit(2); emit(4); emit(0); emit(3);
    draw([0, 6], [cap - 3, 3]);
    emit(1); draw([6, 1]);
  });

  it("uploads one full ring on overflow or clear and resumes at the true cursor", () => {
    const { sparks, attrs, cap, emit, draw } = setup();
    emit(7); draw();
    emit(cap + 3); draw([0, cap]);
    emit(1); draw([10, 1]);
    emit(4); sparks.clear(); sparks.flush();
    expect(attrs[2]!.array.every(x => x === 0)).toBe(true);
    emit(2); draw([0, cap]);
    emit(1); draw([2, 1]);
  });

  it("bounds unconsumed ranges across thousands of frames without losing writes", () => {
    const { cap, attrs, emit, draw } = setup();
    draw();
    for (let i = 0; i < cap * 2 + 1; i++) {
      emit(1);
      if (attrs.some(a => a.updateRanges.length > 2)) throw Error("Unbounded ranges");
    }
    draw([0, cap]);
    emit(1); draw([1, 1]);
  });
});
