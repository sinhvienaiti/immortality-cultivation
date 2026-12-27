import * as T from "three";
import { expect, it } from "vitest";
import { field } from "./lifecycle/field";

it("still observes replaced ShaderMaterial uniforms alongside compiled uniforms", () => {
  const f = field(), a = new T.Texture(), b = new T.Texture(), added = new T.Texture();
  const m = new T.ShaderMaterial({ uniforms: { tex: { value: a } } });
  m.onBeforeCompile = shader => { shader.uniforms.extra = { value: added }; };
  try {
    f.gpu.material(m, "first", true);
    expect(f.gpu.live.has(a)).toBe(true);
    m.uniforms = { tex: { value: b } };
    f.gpu.material(m, "next", true);
    expect(f.gpu.live.has(b)).toBe(true);
    expect(f.gpu.live.has(added)).toBe(true);
  } finally { m.dispose(); a.dispose(); b.dispose(); added.dispose(); f.dispose(); }
});
