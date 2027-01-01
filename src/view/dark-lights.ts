import * as THREE from "three";

const LOOP = /(for \( int i = 0; i < NUM_POINT_LIGHTS; i \+\+ \) \{\s+pointLight = pointLights\[ i \];)([\s\S]+?)(\s+\}\s+#pragma unroll_loop_end)/;
const MARK = "// dark lights cost nothing";

/**
 * Lamps that must never come or go (the light count is part of every lit material's program) stay in the scene at 0: the four
 * skill lamps, the impact light. three.js still works each of them out for every lit pixel. A branch on the lamp's colour, one
 * value for the whole frame, skips a dark one; it added nothing to the picture. Before the first material compiles; once is enough.
 */
export function skipDarkLights(): void {
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.includes(MARK)) return;
  if (!LOOP.test(chunk)) { console.warn("[dark-lights] three's light loop changed: dark lamps are drawn in full"); return; }
  THREE.ShaderChunk.lights_fragment_begin = chunk.replace(LOOP, (_, head: string, body: string, tail: string) =>
    head + "\n\t\tif ( pointLight.color.r + pointLight.color.g + pointLight.color.b > 0.0 ) { " + MARK + body + "\n\t\t}" + tail);
}
