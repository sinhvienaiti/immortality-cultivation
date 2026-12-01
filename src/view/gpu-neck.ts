import * as THREE from "three";

/** The existing CPU parallel-transport equations, evaluated per vertex on the GPU. */
export function neckVertexShader(samples: number): string {
  return `
uniform vec3 xlP[${samples + 1}], xlD[${samples + 1}], xlZ[${samples + 1}], xlT[${samples + 1}];
uniform float xlLength, xlSlide;
uniform float xlCuts[${samples - 1}];
vec3 xlPosition(vec3 p) {
  float f = clamp((p.y - xlSlide) / xlLength, 0.0, 1.0) * ${samples}.0;
  int k = min(${samples - 1}, int(floor(f))); float t = f - float(k);
  float excess = max(0.0, p.y - xlSlide - xlLength);
  return xlT[${samples}] * excess + xlP[k] + (xlP[k+1] - xlP[k]) * t
    + (xlD[k] + (xlD[k+1] - xlD[k]) * t) * p.x
    + (xlZ[k] + (xlZ[k+1] - xlZ[k]) * t) * p.z;
}
vec3 xlNormal(vec3 n, float y) {
  float f = clamp((y - xlSlide) / xlLength, 0.0, 1.0) * ${samples}.0;
  int k = min(${samples - 1}, int(floor(f)));
  // Preserve the CPU's discrete normal band at float32 boundaries.
  if (k > 0) { if (y < xlCuts[k-1]) k--; }
  if (k < ${samples - 1}) { if (y >= xlCuts[k]) k++; }
  return xlD[k] * n.x + xlT[k] * n.y + xlZ[k] * n.z;
}
`;
}

export interface GpuNeck {
  update(p: readonly THREE.Vector3[], d: readonly THREE.Vector3[], z: readonly THREE.Vector3[], t: readonly THREE.Vector3[], length: number, slide: number): void;
}

export function createGpuNeck(material: THREE.MeshStandardMaterial, samples: number): GpuNeck {
  const p = { value: new Float32Array((samples + 1) * 3) }, d = { value: new Float32Array((samples + 1) * 3) };
  const z = { value: new Float32Array((samples + 1) * 3) }, t = { value: new Float32Array((samples + 1) * 3) };
  const length = { value: 1 }, slide = { value: 0 }, cuts = { value: new Float32Array(samples - 1) };
  // A real straight rest pose also exercises nonzero uniform storage during the loading draw.
  for (let i = 0; i <= samples; i++) { p.value[i * 3 + 1] = i / samples; d.value[i * 3] = 1; z.value[i * 3 + 2] = 1; t.value[i * 3 + 1] = 1; }
  for (let i = 1; i < samples; i++) cuts.value[i - 1] = i / samples;
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${key.call(material)}:gpu-neck-${samples}`;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, { xlP: p, xlD: d, xlZ: z, xlT: t, xlLength: length, xlSlide: slide, xlCuts: cuts });
    shader.vertexShader = neckVertexShader(samples) + shader.vertexShader
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = xlNormal(normal, position.y);")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = xlPosition(position);")
      .replace("vRigRest = position;", "vRigRest = transformed;");
  };
  material.needsUpdate = true;
  const pack = (from: readonly THREE.Vector3[], into: Float32Array): void => {
    for (let i = 0; i <= samples; i++) { const v = from[i]!; into[i * 3] = v.x; into[i * 3 + 1] = v.y; into[i * 3 + 2] = v.z; }
  };
  const value = new Float32Array(1), bits = new Uint32Array(value.buffer);
  const adjacent = (v: number, up: boolean): number => {
    value[0] = v;
    if (v === 0) bits[0] = up ? 1 : 0x80000001;
    else bits[0] = bits[0]! + ((v > 0) === up ? 1 : -1);
    return value[0]!;
  };
  return {
    update(ps, ds, zs, ts, curveLength, shift): void {
      pack(ps, p.value); pack(ds, d.value); pack(zs, z.value); pack(ts, t.value);
      length.value = curveLength; slide.value = shift;
      // Smallest float32 rest-Y whose original double-precision fraction enters each band.
      for (let i = 1; i < samples; i++) {
        let cut = Math.fround(shift + curveLength * i / samples);
        while ((cut - shift) / curveLength * samples < i) cut = adjacent(cut, true);
        let previous = adjacent(cut, false);
        while ((previous - shift) / curveLength * samples >= i) { cut = previous; previous = adjacent(cut, false); }
        cuts.value[i - 1] = cut;
      }
    },
  };
}
