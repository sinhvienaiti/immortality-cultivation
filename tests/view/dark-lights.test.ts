import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { skipDarkLights } from "../../src/view/dark-lights";

it("skips a dark lamp in three's light loop, once, and leaves the rest of the chunk and its hooks alone", () => {
  const warn = vi.spyOn(console, "warn"), before = THREE.ShaderChunk.lights_fragment_begin;
  try {
    skipDarkLights();
    const after = THREE.ShaderChunk.lights_fragment_begin;
    expect(warn).not.toHaveBeenCalled(); expect(after).not.toBe(before);
    // Exactly the point lights' own work moved into the branch; three unrolls the loop up to the last brace before its pragma.
    const loop = after.match(/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*NUM_POINT_LIGHTS\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/)![2]!;
    expect(loop.split("{").length).toBe(loop.split("}").length);
    expect(loop).toMatch(/pointLight = pointLights\[ i \];\s+if \( pointLight\.color[^)]+> 0\.0 \) \{[\s\S]+getPointLightInfo\( pointLight, geometryPosition, directLight \);[\s\S]+RE_Direct\([^;]+;\s+\}\s*$/);
    expect(after.replace(/\n\t\tif \( pointLight\.color[^\n]+dark lights cost nothing/, "").replace("reflectedLight );\n\t\t}", "reflectedLight );")).toBe(before);
    skipDarkLights(); expect(THREE.ShaderChunk.lights_fragment_begin).toBe(after);
  } finally { THREE.ShaderChunk.lights_fragment_begin = before; warn.mockRestore(); }
});
