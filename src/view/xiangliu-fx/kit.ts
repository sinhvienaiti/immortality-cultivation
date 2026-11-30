/*
 * MIT License
 *
 * Copyright (c) 2026 Majid Manzarpour
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
/**
 * Source: games/immortality-cultivation/src/lab/aaa-vfx/VfxGeometry.ts (createPolarRingGeometry, createRibbonTrail),
 * adapted from threejs-game-skills by Majid Manzarpour (MIT License), https://github.com/majidmanzarpour/threejs-game-skills,
 * skill threejs-aaa-vfx-builder. Copied 29/11/2026 for the Xiangliu boss skill VFX (view only).
 * Local edits: the ribbon takes a whole sampled path each frame (frame-rate independent, no ring buffer) with a width
 * profile; the polar ring's radial v can be squeezed onto a strip clip's filled band (lab r9 "clean ring").
 */
import * as THREE from "three";

/**
 * Polar-mapped flat ring. U = normalized angle [0..1] (seamless), V = normalized radius mapped onto [v0..v1] so a strip
 * clip's filled band spans the ring's whole width as one thick body (lab r9CleanRing).
 */
export function createPolarRingGeometry(innerR: number, outerR: number, thetaSegs = 128, radSegs = 4, v0 = 0, v1 = 1): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let ir = 0; ir <= radSegs; ir += 1) {
    const v = ir / radSegs;
    const r = innerR + (outerR - innerR) * v;
    for (let it = 0; it <= thetaSegs; it += 1) {
      const u = it / thetaSegs;
      const ang = u * Math.PI * 2;
      positions.push(Math.cos(ang) * r, 0, Math.sin(ang) * r);
      uvs.push(u, v0 + (v1 - v0) * v);
    }
  }
  const stride = thetaSegs + 1;
  for (let ir = 0; ir < radSegs; ir += 1) {
    for (let it = 0; it < thetaSegs; it += 1) {
      const a = ir * stride + it, b = a + 1, c = (ir + 1) * stride + it, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** A camera-facing strip through a sampled path: u 0 at the head, 1 at the tail; v across. */
export interface RibbonStrip {
  readonly mesh: THREE.Mesh;
  /** Lays the strip through `count` points from `sample(s)` (s 0 head → 1 tail), `width(s)` metres wide. `flat` lays it
   * on the ground plane (side vector horizontal) instead of facing the camera. */
  set(sample: (s: number, out: THREE.Vector3) => THREE.Vector3, width: (s: number) => number, cameraPos: THREE.Vector3, flat?: boolean): void;
  dispose(): void;
}

export function createRibbonStrip(points: number, material: THREE.Material): RibbonStrip {
  const count = Math.max(4, points);
  const positions = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const u = i / (count - 1);
    uvs.set([u, 0, u, 1], i * 4);
    if (i < count - 1) { const a = i * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const path = Array.from({ length: count }, () => new THREE.Vector3());
  const tan = new THREE.Vector3(), toCam = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return {
    mesh,
    set(sample, width, cameraPos, flat = false): void {
      for (let i = 0; i < count; i += 1) sample(i / (count - 1), path[i]!);
      for (let i = 0; i < count; i += 1) {
        const p = path[i]!;
        if (i === 0) tan.subVectors(path[0]!, path[1]!);
        else if (i === count - 1) tan.subVectors(path[count - 2]!, path[count - 1]!);
        else tan.subVectors(path[i - 1]!, path[i + 1]!);
        if (tan.lengthSq() < 1e-10) tan.set(0, 0, 1); else tan.normalize();
        if (flat) side.crossVectors(tan, up);
        else { toCam.subVectors(cameraPos, p); if (toCam.lengthSq() < 1e-8) toCam.set(0, 0, 1); else toCam.normalize(); side.crossVectors(tan, toCam); }
        if (side.lengthSq() < 1e-10) side.set(1, 0, 0); else side.normalize();
        const hw = width(i / (count - 1)) * 0.5, k = i * 6;
        positions[k] = p.x - side.x * hw; positions[k + 1] = p.y - side.y * hw; positions[k + 2] = p.z - side.z * hw;
        positions[k + 3] = p.x + side.x * hw; positions[k + 4] = p.y + side.y * hw; positions[k + 5] = p.z + side.z * hw;
      }
      posAttr.needsUpdate = true;
    },
    dispose(): void { geo.dispose(); },
  };
}
