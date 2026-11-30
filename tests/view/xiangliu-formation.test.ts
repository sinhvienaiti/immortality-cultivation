import { subscribeViewSound, type ViewSoundCue } from "../../src/audio/skill-cues";
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createXiangliuSkillFx, type XiangliuElement } from "../../src/view/xiangliu-fx/skill-fx";
import { BLAST_BOOK } from "../../src/view/xiangliu-fx/blast-table";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function setup() {
  vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((url, onLoad) => {
    const texture = new THREE.Texture(); texture.name = String(url);
    queueMicrotask(() => onLoad?.(texture)); return texture;
  });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ cols: 8, rows: 4, frames: 32, fps: 12 }) })));
  const fx = await createXiangliuSkillFx("", async () => new THREE.Texture(), new THREE.PerspectiveCamera());
  const forms = fx.group.children.filter(o => o.name.startsWith("xl-ground-formation-"));
  const mouth = new THREE.Vector3(0, 6, 0), dir = new THREE.Vector3(0, 1, 0);
  const look = (element: XiangliuElement) => {
    const colour = new THREE.Color(element === "shadow" ? .38 : 1, .2, element === "shadow" ? 1 : .1);
    fx.setLook({ element, colour, spark: colour, smoke: new THREE.Color(.1, .1, .1) });
  };
  const frame = (dt: number, run?: () => void) => { fx.begin(dt); run?.(); fx.end(); };
  const charge = (bite = false) => fx.charge(mouth, .3, 0, 1, bite);
  const glyph = (form: THREE.Object3D, name = "core") => form.getObjectByName("formation-" + name) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  return { fx, forms, mouth, dir, look, frame, charge, glyph };
}

describe("Xiangliu formation handoff (view only)", () => {
  it("closes the previous cast while immediately opening the next element in the other pooled formation", async () => {
    const { fx, forms, mouth, dir, look, frame, charge, glyph } = await setup();
    try {
      expect(forms).toHaveLength(2);
      look("fire"); frame(0, () => charge()); frame(.35, () => charge());
      const old = forms[0]!, next = forms[1]!, core = glyph(old), size = core.scale.x;
      const tint = core.material.uniforms.uTint!.value.clone();
      frame(0, () => fx.release(mouth, dir, 0, 1, "release-1"));
      look("shadow"); frame(0, () => charge()); frame(.075, () => charge());
      expect(old.visible).toBe(true); expect(core.scale.x).toBeLessThan(size);
      expect(core.material.uniforms.uTint!.value).toEqual(tint);
      expect(next.visible).toBe(true);
      expect(glyph(next, "grid").material.uniforms.uTex!.value.name).toContain("sigils/dark/dark-hex.png");
      expect(glyph(next).material.uniforms.uTint!.value.toArray()).toEqual([.38, .2, 1]);
      frame(.075, () => charge()); expect(old.visible).toBe(false); expect(next.visible).toBe(true);
      frame(.2, () => charge()); const openedSize = glyph(next).scale.x;
      frame(.3, () => charge()); expect(glyph(next).scale.x).toBeCloseTo(openedSize);
      frame(.01, () => { charge(); fx.impact(new THREE.Vector3(), 0, 7, "spit-1"); });
      frame(.3, () => charge()); expect(next.visible).toBe(true);
      // A bite is also a new attack; a third charge reuses slot zero.
      frame(0, () => fx.release(mouth, dir, 0, 1, "release-2"));
      look("ash"); frame(0, () => charge(true)); frame(.35, () => charge(true));
      expect(old.visible).toBe(true); expect(next.visible).toBe(false);
      const silver = glyph(old, "grid").material.uniforms.uTint!.value as THREE.Color;
      expect(silver.r).toBeLessThan(silver.b);
      expect(glyph(old).material.uniforms.uTint!.value.r).toBeCloseTo(.35);
      expect(glyph(old).material.uniforms.uCap!.value).toBe(.9);
      frame(0, () => fx.bite(mouth, 0, "bite-3", 7));
      const book = BLAST_BOOK.ash, duration = 2 / 60 + (book.frames - 1 - book.start) / (book.fps * book.speed);
      frame(duration - .01); expect(old.visible).toBe(true);
      frame(.42); expect(old.visible).toBe(false);
      fx.clear(); expect(forms.every(f => !f.visible)).toBe(true);
    } finally { fx.dispose(); }
  });

  it("closes within 0.4 seconds after the final blast and restores fire after ash reuse", async () => {
    const { fx, forms, mouth, dir, look, frame, charge, glyph } = await setup();
    const cues: ViewSoundCue[] = [], unsubscribe = subscribeViewSound(cue => cues.push(cue));
    try {
      for (const [i, element] of (["ash", "venom", "fire"] as const).entries()) {
        look(element); frame(0, () => charge()); frame(.35, () => charge());
        const form = forms[i % 2]!;
        if (element === "fire") {
          expect(glyph(form).material.uniforms.uCap!.value).toBe(2.3);
          expect(glyph(form).material.uniforms.uTint!.value.toArray()).toEqual([1, .2, .1]);
          expect(glyph(form, "grid").material.uniforms.uTex!.value.name).toContain("sigils/fire/fire-hex.png");
        }
        frame(0, () => fx.release(mouth, dir, 0, 1, "release-" + i));
        frame(.1, () => fx.impact(new THREE.Vector3(), 0, 7, "spit-" + i));
        const book = BLAST_BOOK[element], duration = 2 / 60 + (book.frames - 1 - book.start) / (book.fps * book.speed);
        frame(duration - .01); expect(form.visible).toBe(true);
        frame(.42); expect(form.visible).toBe(false);
      }
      expect(cues.filter(c => c.kind === "formation" && c.phase === "open").map(c => c.element)).toEqual(["ash", "poison", "fire"]);
      expect(cues.filter(c => c.kind === "formation" && c.phase === "close").map(c => c.element)).toEqual(["fire", "poison", "fire"]);
    } finally { unsubscribe(); fx.dispose(); }
  });

  it("accelerates an already closing formation without brightening or expanding it again", async () => {
    const { fx, forms, mouth, dir, look, frame, charge, glyph } = await setup();
    try {
      look("fire"); frame(0, () => charge()); frame(.35, () => charge());
      frame(0, () => fx.release(mouth, dir, 0, 1, "release-1"));
      frame(.1, () => fx.impact(new THREE.Vector3(), 0, 7, "spit-1"));
      const book = BLAST_BOOK.fire, duration = 2 / 60 + (book.frames - 1 - book.start) / (book.fps * book.speed);
      frame(duration + .2);
      const core = glyph(forms[0]!), intensity = core.material.uniforms.uI!.value, size = core.scale.x;
      look("shadow"); frame(0, () => charge());
      expect(core.material.uniforms.uI!.value).toBeCloseTo(intensity);
      expect(core.scale.x).toBeCloseTo(size);
      frame(.15, () => charge()); expect(forms[0]!.visible).toBe(false);
    } finally { fx.dispose(); }
  });
});
