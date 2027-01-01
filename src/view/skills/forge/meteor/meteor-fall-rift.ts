// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-rift.ts sha256 eda3b94fede7 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** A crack that runs through the court in one stroke (Claude, 24/12/2026, r10): jagged, with side cracks, walls one can look down, melt at the bottom whose
 * light shoots along with the tip. It stays open and cools; the court never heals. */
import * as THREE from "three";
import { LIB, type Kit } from "./element-gather-kit";
import { STONE, type Mineral } from "./meteor-fall-stone";

export class Rift {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly u: Record<string, THREE.IUniform>; private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(8), 4); private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(8), 4); private n = 0;
  constructor(parent: THREE.Object3D, kit: Kit, rock: Mineral, order: number, bed: Record<string, THREE.IUniform>, span: number) {
    const q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(.5, 0, 0), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.instanceCount = 0;
    this.u = { uRamp: { value: kit.tone.ramp }, uNoise: kit.tone.grain, uVol: kit.vol, uTime: kit.tone.time, uRock: rock, uDay: { value: 1 }, uGone: { value: 0 }, uMan: { value: new THREE.Vector3() }, uPlan: bed.uPlan!, uState: bed.uState!, uFoot: bed.uFoot! };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: "attribute vec4 iA, iB; varying vec4 vK; varying vec3 vW, vX, vZ; varying vec2 vP; void main() { vec3 x = vec3(iA.z, 0., iA.w), z = vec3(-iA.w, 0., iA.z); vP = vec2(position.x * iB.x, position.z * 11.); vK = vec4(iB.x, iB.y, iB.z, iB.w); vX = x; vZ = z; vW = vec3(iA.x, .07, iA.y) + x * vP.x + z * vP.y; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }",
      fragmentShader: LIB + STONE + /* glsl */ `uniform mat4 projectionMatrix; uniform float uGone; uniform vec3 uMan, uFoot; uniform sampler2D uPlan, uState; varying vec4 vK; varying vec3 vW, vX, vZ; varying vec2 vP; // length, birth, seconds it runs, seed
      float jag(float x, float s) { float i = floor(x); return mix(h11(i * 1.73 + s), h11((i + 1.) * 1.73 + s), x - i) - .5; }
      float line(float u) { return smoothstep(-.2, 3., u) * (3.1 * jag(u * .19, vK.w) + 1.35 * jag(u * .57, vK.w + 3.) + .52 * jag(u * 1.7, vK.w + 7.) + .17 * jag(u * 5.1, vK.w + 11.)); }
      float gU;
      /** Metres to the edge of the crack, < 0 in it; gU how far along, tip where it has got to. */
      float rift(vec2 p, float tip) {
        float L = vK.x, u = p.x, wide = (.26 + .92 * (.5 + jag(u * .8, vK.w + 21.))) * pow(max(0., 1. - u / L), .42) * smoothstep(0., 2.2, tip - u) * smoothstep(-.4, .5, u); gU = u; float d = (abs(p.y - line(u)) - wide) * .72; if (u > tip) d = max(d, u - tip + .2);
        for (int i = 0; i < 6; i++) { float k = float(i), at = L * (.10 + .145 * k + .05 * h11(k + vK.w)); if (p.x < at - 1.6 || p.x > at + 4.6) continue; float side = mod(k, 2.) < .5 ? 1. : -1., len = 1.6 + 2.6 * h11(k * 3.1 + vK.w); vec2 o = p - vec2(at, line(at)), dir = normalize(vec2(.75, side)); float a = dot(o, dir), c = dot(o, vec2(-dir.y, dir.x)) - .55 * jag(a * 1.3, k * 9. + vK.w) - .20 * jag(a * 4., k * 5.), run = clamp((tip - at) * .9, 0., len), w = .30 * max(0., 1. - a / max(run, .01)); if (a > -.1 && a < run) d = min(d, abs(c) - w); }
        return d; }
      void main() {
        float age = uTime - vK.y; if (age <= 0.) discard; { vec4 pl = textureLod(uPlan, (vW.xz - uFoot.xz) / ${(2 * span).toFixed(1)} + .5, 0.); float id = floor(pl.r * 255. + .5) + 256. * floor(pl.g * 255. + .5); if (id > .5 && texelFetch(uState, ivec2(int(id), 0), 0).y > .5) discard; }/* where the slab is gone one looks down already */ float off = abs(vP.y - line(vP.x)); if (off > 4.4 || vP.x > vK.x + .5) discard; float tip = vK.x * 1.04 * (1. - pow(1. - clamp(age / vK.z, 0., 1.), 1.6)), d = rift(vP, tip), u0 = gU; if (d > 1.7) discard; float cool = clamp((age - .20) / 2.0, 0., 1.);
        vec3 v = normalize(vW - cameraPosition); vec2 slope = vec2(dot(v, vX), dot(v, vZ)) / max(.2, -v.y); float deep = 0., dd = d; if (d < 0.) for (int i = 0; i < 7; i++) { deep += .075; dd = rift(vP + slope * deep, tip); if (dd > 0.) break; }
        float flash = exp(-max(0., tip - u0) * .42) * exp(-age * 2.2), n = textureLod(uVol, vec3(vW.xz * .16 - vX.xz * age * .22, age * .06), 0.).r, n2 = textureLod(uVol, vec3(vW.xz * .55 - vX.xz * age * .3, age * .10), 0.).g, melt = min(.95, .22 + .24 * (1. - cool) + .62 * (n - .5) + .36 * (n2 - .5) + .46 * flash); vec3 tex = tri(vec3(vW.x, deep, vW.z) * .55, normalize(vec3(.4, .6, .4))), c; float g = dot(tex, vec3(.33)), al = 1.;
        if (d < 0.) { if (dd > 0.) { float down = deep / .525; c = vec3(.055, .046, .042) * (.35 + 1.3 * g) * (1. - .75 * down) + heat(.44 + .2 * flash) * down * down * (.30 + .9 * g) * (1. - .5 * cool); } else c = heat(melt) * smoothstep(.12, .5, melt) * (.35 + 1.0 * melt); }
        else { float chip = smoothstep(.10, .03, d + .10 * (n2 - .5)), soot = .80 * exp(-d * 3.6) * (.45 + n2), glow = exp(-d * 1.7) * (.10 * (1. - cool) + .85 * flash); al = clamp(max(soot, chip * .9), 0., .92) * smoothstep(1.7, 1.0, d); c = mix(vec3(.007, .006, .007), vec3(.17, .165, .165) * (.4 + 1.2 * g), chip) * al + heat(.40 + .22 * flash) * glow * .5 * (.35 + n2) * smoothstep(1.7, .9, d); }
        float man = smoothstep(1.2, 1.7, distance(vW.xz, uMan.xz)) * (1. - uGone); gl_FragColor = vec4(c, al) * man; if (man < .02 || (d > 0. && al < .02 && flash < .01)) discard; vec3 rd = vW - cameraPosition, h = cameraPosition + rd * (((d < .3 ? .58 : .10) - cameraPosition.y) / rd.y); vec4 z = projectionMatrix * viewMatrix * vec4(h, 1.); gl_FragDepth = .5 + .5 * z.z / z.w;
      }` })); this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-rift"; parent.add(this.mesh);
  }
  clear() { this.n = 0; this.mesh.visible = false; }
  /** From (x, z) along the bearing `turn`, `long` metres in `run` seconds. */
  add(x: number, z: number, turn: number, long: number, birth: number, run: number, seed: number) { if (this.n >= 2) return; this.a.setXYZW(this.n, x, z, Math.cos(turn), Math.sin(turn)); this.b.setXYZW(this.n++, long, birth, run, seed); this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; }
  show(on: boolean, day: number, gone: number, man: THREE.Vector3) { this.mesh.visible = on && this.n > 0 && gone < 1; this.u.uDay!.value = day; this.u.uGone!.value = gone; (this.u.uMan!.value as THREE.Vector3).copy(man); }
}
