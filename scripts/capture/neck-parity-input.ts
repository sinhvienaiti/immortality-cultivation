import * as THREE from "three";
import { writeFileSync } from "node:fs";
import { createGpuNeck, neckVertexShader } from "../../src/view/gpu-neck";

const out = process.env.PARITY_INPUT_OUT ?? "/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-11-30/tu-tien/perf-full-match/neck-parity-input.json";
const positions: number[] = [], normals: number[] = [], frames: unknown[] = [];
let seed = 1729;
const rand = (): number => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
const vertex = (y: number): void => {
  positions.push(Math.fround(rand() * 2 - 1), Math.fround(y), Math.fround(rand() * 2 - 1));
  normals.push(...new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize().toArray().map(Math.fround));
};
for (let i = 0; i < 4096; i++) vertex(rand() * 30 - 2);
for (const [length, slide, phase] of [[6.5, 0, 0], [11.3275, .231, 1.4], [21.2, -1.75, 2.9]]) {
  for (let k = 1; k < 48; k++) for (const epsilon of [-1e-6, 0, 1e-6]) vertex(slide! + length! * k / 48 + epsilon);
  const p: THREE.Vector3[] = [], d: THREE.Vector3[] = [], z: THREE.Vector3[] = [], t: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const u = i / 48, tangent = new THREE.Vector3(4 * Math.cos(u * 2 + phase!), length!, -3.3 * Math.sin(u * 3 + phase!)).normalize();
    const dorsal = new THREE.Vector3(1, 0, 0).addScaledVector(tangent, -tangent.x).normalize();
    dorsal.applyAxisAngle(tangent, .4 * u + phase!);
    p.push(new THREE.Vector3(2 * Math.sin(u * 2 + phase!), u * length!, 1.1 * Math.cos(u * 3 + phase!)));
    d.push(dorsal); z.push(new THREE.Vector3().crossVectors(dorsal, tangent).normalize()); t.push(tangent);
  }
  const material = new THREE.MeshStandardMaterial(), gpu = createGpuNeck(material, 48);
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "" } as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  gpu.update(p, d, z, t, length!, slide!);
  frames.push({ length, slide, p: p.flatMap(v => v.toArray()), d: d.flatMap(v => v.toArray()), z: z.flatMap(v => v.toArray()), t: t.flatMap(v => v.toArray()),
    uniforms: Object.fromEntries(Object.entries(shader.uniforms).map(([key, uniform]) => [key, uniform.value instanceof Float32Array ? Array.from(uniform.value) : uniform.value])) });
  material.dispose();
}
writeFileSync(out, JSON.stringify({ shader: neckVertexShader(48), positions, normals, frames }));
