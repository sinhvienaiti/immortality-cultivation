// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale6-stones.ts sha256 1e8ffb5ba029 (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r6: the stones of the last blow and the cloud sea that is thrown back by it. */
import * as THREE from "three";
import { COURT, eyeAt, hash, soft } from "./gale6-plan";
import type { Rims } from "./gale6-slabs";
import type { Sea } from "./gale4-clouds";
const SEA = { w: 96, d: 67, x: 0, z: COURT.z - 6.5, px: 3072, py: 2144 } as const; // as in gale4-clouds
interface Rock { m: number; s: THREE.Vector3; p: THREE.Vector3; v: THREE.Vector3; g: number; wait: number; axis: THREE.Vector3; spin: number; turn: number; life: number }
/** Fifty-two real rocks (the lab's own models): six great ones past the sides of the eye, sixteen middling, thirty small. They leave from the rims, away from the hands, and lie beneath them on the picture. */
export class Boulders {
  private meshes: THREE.InstancedMesh[] = []; private rocks: Rock[] = []; private live = false; private readonly o = new THREE.Object3D(); private readonly q = new THREE.Quaternion();
  find(root: THREE.Object3D) { this.meshes = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"].map(n => root.getObjectByName("aegis17-" + n)).filter((m): m is THREE.InstancedMesh => m instanceof THREE.InstancedMesh); if (this.meshes.length < 3) console.error("[gale6] no rocks"); }
  plan(rims: Rims, hero: { x: number; z: number }, few: boolean) {
    this.rocks = []; const c = new THREE.Color(), eye = eyeAt(430, hero), left = [0, 0, 0], add = (size: number, p: THREE.Vector3, v: THREE.Vector3, g: number, wait: number, life: number) => { const n = this.rocks.length, h = (k: number) => hash(n * 7.7 + k), m = n % 3; this.meshes[m]?.setColorAt(left[m]!++, c.setHSL(.09, .10 * h(12), .62 + .30 * h(11)).multiplyScalar(1.7)); this.rocks.push({ m, s: new THREE.Vector3(size * (.85 + .35 * h(1)), size * (.55 + .30 * h(2)), size * (.75 + .35 * h(3))), p, v, g, wait, axis: new THREE.Vector3(h(4) - .5, h(5) - .5, h(6) - .5).normalize(), spin: (h(7) < .5 ? -1 : 1) * (3 + 7 * h(8)) / Math.sqrt(size), turn: 6.28 * h(9), life }); };
    if (!few) for (const [x, z, ex, ey, d, size, secs, wait] of [ // the great ones: from a rim, in one straight line past an edge of the picture that no hand covers. x z, where the picture is left (half pictures), how deep it is then, size, seconds, wait
      [-3.2, 4.6, -.24, -1.5, 9, 2.3, .56, 0], [4.4, 5.4, .30, -1.5, 12, 1.9, .52, .03], [.6, 6.6, .03, -1.5, 22, 1.6, .62, .06],
      [-2.6, -15.2, -.20, 1.5, 12, 2.2, .58, .01], [3.4, -16.0, .24, 1.5, 17, 1.8, .54, .04], [.2, -12.5, .02, 1.7, 15, 1.5, .66, .07]] as const) { const from = new THREE.Vector3(x, -.6, z), to = eye.place(ex, ey, d); add(size, from, to.sub(from).divideScalar(secs), 0, wait, secs); }
    for (let i = 0, k = 0; k < (few ? 16 : 46) && i < 4000; i++) { const h = (q: number) => hash(i * 3.9 + q), x = (h(1) - .5) * 2 * (COURT.w + 1), z = COURT.z + (h(2) - .5) * 2 * (COURT.d + 1), d = rims.at(x, z); if (d < .1 || d > 1.3) continue; const mid = k < 16; k++; const o = rims.out(x, z), size = mid ? .75 + .55 * h(3) : .28 + .34 * h(3), u = (mid ? 5 : 6) + 11 * h(4), up = (mid ? 14 : 11) + 13 * h(5) ** 1.5; // away from the hand, more up than out
      add(size, new THREE.Vector3(x, -.3, z), new THREE.Vector3(o[0] * u + 3 * (h(6) - .5), up, o[1] * u + 3 * (h(7) - .5) + (z > COURT.z + 6 ? 5 : z < COURT.z - 8 ? -5 : 0)), 25, .10 * h(8), 3.2); }
    for (const m of this.meshes) if (m.instanceColor) m.instanceColor.needsUpdate = true; this.live = false;
  }
  start() { this.live = true; } stop() { this.live = false; this.hide(); } hide() { for (const m of this.meshes) m.visible = false; }
  /** `s` seconds since the contact. */
  update(s: number) {
    if (!this.live || s < 0) return; const n = [0, 0, 0], { o } = this; let any = false; for (const r of this.rocks) { const m = this.meshes[r.m]; if (!m) return; const a = s - r.wait, i = n[r.m]!++; o.scale.setScalar(0);
      if (a >= 0 && a < r.life) { any = true; let y = r.p.y + r.v.y * a - .5 * r.g * a * a, x = r.p.x + r.v.x * a, z = r.p.z + r.v.z * a, turn = r.turn + r.spin * a, size = 1;
        if (r.g) { const T = (r.v.y + Math.sqrt(Math.max(0, r.v.y * r.v.y + 2 * r.g * r.p.y))) / r.g, X = r.p.x + r.v.x * T, Z = r.p.z + r.v.z * T, on = Math.abs(X) < COURT.w && Math.abs(Z - COURT.z) < COURT.d; if (a > T && on) { const b = a - T, hop = .22 * r.v.y, up = 2 * hop / r.g, c = Math.min(b, up), roll = 1 - Math.exp(-b * 4); x = X + r.v.x * .10 * roll; z = Z + r.v.z * .10 * roll; y = Math.max(0, hop * c - .5 * r.g * c * c) + r.s.y * .22; turn = r.turn + r.spin * (T + .16 * roll); size = 1 - soft((a - r.life + .5) / .5); } else if (y < -9) size = 0; }
        o.position.set(x, y, z); o.quaternion.setFromAxisAngle(r.axis, turn); o.scale.copy(r.s).multiplyScalar(size); }
      o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    this.meshes.forEach((m, i) => { m.count = n[i]!; m.visible = any; m.renderOrder = 0; m.instanceMatrix.needsUpdate = true; }); if (!any) this.live = false;
  }
}
/** The sea of r5 with one thing added: `part` metres of it round the court are thrown back in a ring. In the hole one looks down on a second sea, as bright as the first (the owner, 26/12: never dark blue). */
/** The mist between the clouds of the lower sea: pale blue-white. */
const LOW = "vec3(.62, .74, .88)";
export function openSea(sea: Sea, part: { value: number }) {
  const m = sea.mesh.material, r = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) throw new Error("gale6: the sea shader has changed: " + a); m.fragmentShader = m.fragmentShader.replace(a, b); };
  (sea.u as Record<string, THREE.IUniform>).uPart = part; m.uniforms.uPart = part; const z = COURT.z.toFixed(1), W = COURT.w.toFixed(1), D = COURT.d.toFixed(1);
  r("uniform float uT, uK,", "uniform float uPart, uT, uK,");
  r(`vec2 q = vP - vec2(0., ${z});`, `vec2 q = vP - vec2(0., ${z}); float hole = 0., bank = 0.; if (uPart > 0.) { float o = length(max(e, 0.)) + min(max(e.x, e.y), 0.); vec2 to = max(e, 0.) * sign(q); vec2 dir = normalize(to + q * .06); vec3 n0 = textureLod(uVol, vec3(vP * .021, .31), 0.).rgb, n1 = textureLod(uVol, vec3(vP * .075, .62), 0.).rgb; float R = uPart * (.80 + .42 * n0.y), x = o - R + (n1.x - .5) * 4.6 + (n0.x - .5) * 3.; hole = smoothstep(.9, -1.2, x) * smoothstep(0., 1.5, uPart); bank = exp(-max(x, 0.) / 3.4) * uPart / 17.; q -= dir * R * exp(-max(o - R, 0.) / 13.); }`);
  r("gl_FragColor = vec4(c, a + shade) * uK;", `if (uPart > 0.) { c *= 1. + .34 * bank; c += vec3(.16, .12, .05) * bank; vec4 far_ = textureLod(uSea, (vP * vec2(.80, .62) + vec2(9., -28.5) - vec2(${SEA.x.toFixed(1)}, ${SEA.z.toFixed(1)})) / vec2(${SEA.w.toFixed(1)}, -${SEA.d.toFixed(1)}) + .5, 1.6); vec3 deep = mix(${LOW}, far_.rgb * 1.6 * mix(vec3(.86, .93, 1.02), vec3(.97, 1.00, 1.04), w.x), far_.a * .92); deep *= 1. - .10 * smoothstep(5., 0., out_); float rough = 1.1 * sin(vP.x * .83 + vP.y * .41) + .9 * sin(vP.y * 1.27 - vP.x * .52 + 1.) + .8 * sin(vP.x * .31 - vP.y * .37 + 2.), open = hole * smoothstep(-.9, .5, out_ + 1.7 + .75 * rough + (w.z - .5) * 1.4); vec4 up = vec4(c, a + shade); up *= 1. - hole; gl_FragColor = vec4(mix(up.rgb, deep, open), mix(up.a, 1., open)) * uK; } else gl_FragColor = vec4(c, a + shade) * uK;`);
}
