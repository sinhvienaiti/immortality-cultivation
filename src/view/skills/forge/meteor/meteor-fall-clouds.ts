// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-clouds.ts sha256 2ad0a50c5da1 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The sky of the meteor fall (Claude, 24/12/2026, r11; two judges on r10: the flames at the top edge are "flat orange strokes, like stickers"). No flame is drawn any more: a low bank of
 * smoke cloud with volume, whose only light stands behind and inside it and comes through red where it is thick, amber where it is thin. It lies in front of the stones, so each has to break
 * through it. The same light falls on the court (`Skylight`) with the shadows of the cloud. */
import * as THREE from "three";
import { LIB, type Kit } from "./element-gather-kit";

export const TEARS = 8;
/** Metres of the picture's half height at the depth of the clouds; everything is measured from the top edge, `v` < 0 below it. */
const DEEP = 35;
export class Sky {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly u: Record<string, THREE.IUniform>; private half = 8.7; private readonly d = new THREE.Vector3();
  /** Across, below the edge, how wide torn, the light behind · the way the stone went on the picture, how far it has drawn the hole out, how much cloud hangs on to it. */
  readonly tears = Array.from({ length: TEARS }, () => new THREE.Vector4()); readonly drags = Array.from({ length: TEARS }, () => new THREE.Vector4());
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    this.u = { uRamp: { value: kit.tone.ramp }, uNoise: kit.tone.grain, uVol: kit.vol, uTime: kit.tone.time, uEye: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uF: { value: new THREE.Vector3() }, uTan: { value: new THREE.Vector2() }, uTears: { value: this.tears }, uDrags: { value: this.drags }, uUp: { value: 0 }, uLight: { value: 0 }, uBack: { value: 0 }, uDay: { value: 1 }, uFade: { value: 0 } };
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, .50, 0, 1, .50, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, vertexShader: "varying vec2 vS; void main() { vS = position.xy; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: LIB + /* glsl */ `
      uniform vec4 uTears[${TEARS}], uDrags[${TEARS}]; uniform vec3 uX, uU, uF; uniform vec2 uTan; uniform float uUp, uLight, uBack, uDay, uFade; varying vec2 vS; const float D0 = ${DEEP.toFixed(1)};
      float gHole, gBack; vec2 gPull;
      vec4 n3(vec3 p) { return textureLod(uVol, p, 0.); }
      /** What the stones do to the cloud at the place (across, below the edge) of the picture: light behind it, the bulge, the hole, the cloud that hangs on to the stone. */
      void torn(vec2 s) { gHole = -9.; gBack = 0.; gPull = vec2(0.); for (int i = 0; i < ${TEARS}; i++) { vec4 t = uTears[i], g = uDrags[i]; if (t.z < .02 && t.w < .004 && g.w < .01) continue; vec2 o = s - t.xy; float a = clamp(dot(o, g.xy), 0., max(g.z, .001)), r = length(o - g.xy * a), w = 1. + .62 * (textureLod(uNoise, o * .21 + float(i) * .37, 0.).r - .5) + .40 * (textureLod(uNoise, o * .63 + uTime * .2, 0.).g - .5); r *= w; gHole = max(gHole, t.z - r); gBack += t.w * exp(-r * r * .30); gPull += g.xy * g.w * smoothstep(t.z + 2.6, 0., r); } }
      float gCrease;
      /** Heads of cloud, a near and a far row: each a ball that rolls about its own long axis and drifts. */
      // A view ray and its short shadow rays usually visit the same two cells
      // of each row. Keep their centres, radii and angles until the cell changes.
      vec3 cells = vec3(1e9);
      vec4 spheres[6];
      float angles[6];
      float heads(vec3 p, out vec3 q) {
        vec3 nearest = p; float angle = 0., cell = 0.;
        float d = 9., best = 9., next = 9.;
        for (int row = 0; row < 3; row++) {
          float fr = float(row), w = row == 0 ? 1.45 : row == 1 ? 1.85 : 2.5;
          float x = p.x + uTime * (row == 0 ? 1.05 : row == 1 ? .74 : .46) + fr * 1.7;
          float c0 = floor(x / w) - step(fract(x / w), .5);
          if (cells[row] != c0) {
            cells[row] = c0;
            for (int i = 0; i < 2; i++) {
              float id = c0 + float(i) + fr * 61., h = h11(id * 1.37), h2 = h11(id * 2.91 + 3.), h3 = h11(id * 5.3 + 7.);
              vec3 c = vec3((c0 + float(i) + .5 + .28 * (h - .5)) * w,
                (row == 0 ? -.98 : row == 1 ? -.50 : -.02) + .62 * (h2 - .5) + .08 * sin(uTime * .8 + h * 9.),
                (row == 0 ? -1.7 : row == 1 ? -.3 : 1.3) + .9 * (h3 - .5));
              float r = (row == 0 ? .34 + .46 * h3 : row == 1 ? .52 + .48 * h3 : .85 + .5 * h3) * (1. + .06 * sin(uTime * 1.1 + h2 * 20.));
              spheres[row * 2 + i] = vec4(c, r);
              angles[row * 2 + i] = uTime * (.42 + .40 * h) + h2 * 6.;
            }
          }
          for (int i = 0; i < 2; i++) {
            vec4 sphere = spheres[row * 2 + i];
            vec3 o = vec3(x, p.yz) - sphere.xyz;
            float e = length(o * vec3(.90, 1.04, .94)) - sphere.w, k = max(.3 - abs(d - e), 0.) / .3;
            d = min(d, e) - k * k * .3 * .25;
            if (e < best) {
              next = best; best = e; nearest = o; cell = c0 + float(i) + fr * 61.; angle = angles[row * 2 + i];
            } else next = min(next, e);
          }
        }
        float ca = cos(angle), sa = sin(angle);
        q = best < 9. ? vec3(nearest.x * .9, ca * nearest.y - sa * nearest.z, sa * nearest.y + ca * nearest.z) + cell * 3.7 : p;
        gCrease = smoothstep(.0, .30, next - best); return d;
      }
      float gBump, gFine;
      vec3 gWarp; float cloud(vec3 p) { vec3 q, pb = p + gWarp * vec3(2.3, 1.15, 1.2); float d = heads(pb, q) + .42 * (gWarp.r + gWarp.g); gBump = .5; gFine = .5; if (d > .95) return d - .78; vec4 a = n3(q * .20), b = n3(q * .56 + a.rgb * .10); if (gCrease < .97 && d < .5) { vec3 pw = p + vec3(uTime * .4, 0., uTime * .2); vec4 a2 = n3(pw * .20), b2 = n3(pw * .56 + a2.rgb * .10); a = mix(a2, a, gCrease); b = mix(b2, b, gCrease); }
        gBump = a.g * .52 + b.g * .48; gFine = b.b; float crisp = 0.; if (d < .42) { vec4 e = n3(q * 1.62 + b.rgb * .06); crisp = .44 * (.5 - e.g); gFine = b.b * .5 + e.b * .5; } return d + crisp + .72 * (.80 - 1.52 * (a.g * .60 + b.g * .40)) + .8 * smoothstep(-1.15, -2.15, p.y) * max(0., 1.32 - 1.7 * (a.b * .45 + b.r * .55)); }
      /** Light that has to come through \`deep\` metres of smoke: white-gold, amber, deep red, nothing. */
      vec3 through(float deep, float power) { return vec3(1.75, 1.02, .46) * power * exp(-mix(vec3(2.3, 4.6, 9.), vec3(1.05, 1.6, 2.6), smoothstep(1.0, 3.6, power)) * deep); }
      void main() {
        vec3 ray = normalize(uF + uX * vS.x * uTan.x + uU * vS.y * uTan.y); float df = dot(ray, uF); vec2 s = vec2(vS.x * uTan.x, (vS.y - 1.) * uTan.y) * D0; s.y -= uUp;
        // The lower part of the quad never contributes. Reject it before the eight tears sample their noise.
        float low = -s.y; if (low > 2.75) discard;
        torn(s); float hole = smoothstep(-.16, .30, gHole); if (hole > .99 && gBack < .05) discard; vec4 acc = vec4(0.); vec2 sp = s - gPull;
        // Where the light stands behind the cloud: it wanders and swells, and is strongest where the next stone comes.
        float roam = n3(vec3(sp.x * .045 + uTime * .035, .3, uTime * .06)).g, far1 = n3(vec3(sp.x * .11 - uTime * .05, .7, uTime * .10)).r, G = uLight * (.015 + .42 * smoothstep(.50, .74, roam * .62 + far1 * .38)) + gBack + uBack * (.10 + .55 * smoothstep(.40, .66, roam * .5 + far1 * .5)); G *= mix(1. - .93 * smoothstep(-1.5, -.35, gHole), 1., smoothstep(.9, 2.6, gBack)); // torn edges are smoke, not embers: only the flash lights them
        // Loose smoke below the heads, thinning to nothing.
        vec2 w2 = sp * vec2(.12, .19) + vec2(uTime * .060, uTime * .03); vec4 z0 = n3(vec3(w2, uTime * .04)), z1 = n3(vec3(w2 * 2.6 + (z0.rg - .5) * .16, uTime * .08 + .3)), z2 = n3(vec3(w2 * 6.7 + (z1.rg - .5) * .13, uTime * .14 + .7)); float shred = z0.b * .34 + z1.g * .38 + z2.g * .28, streak = n3(vec3(sp.x * .10 + uTime * .11 + .8 * (z1.r - .5), sp.y * .62 - sp.x * .035, uTime * .05)).g, body = max(smoothstep(.50, .66, streak * .62 + z2.g * .38 - .07 * max(0., -sp.y - 1.1)) * .9, 1.) * smoothstep(.40, .74, shred + .34 * smoothstep(.52, .68, streak) - .16 * smoothstep(.8, 2.5, -sp.y)) * smoothstep(.55, 1.15, -sp.y) * smoothstep(2.7, 1.5, low + .9 * (z1.b - .5)) * (1. - smoothstep(-.7, .1, gHole)) * .62; acc = vec4(mix(vec3(.007, .006, .008), vec3(.026, .028, .038), z2.r * uDay) + through(.75 + .8 * (1. - z2.b), G) * smoothstep(1.7, .7, -sp.y) * .4, 1.) * body;
        gWarp = n3(vec3(sp.x * .085 + uTime * .02, sp.y * .19, uTime * .03)).rgb - .5; // no two heads alike: the whole bank is pulled out of shape
        // The heads. Round a hole they are worn away and grow again: smoke closes, it is not cut out.
        float worn = 1.9 * smoothstep(-1.0, .30, gHole);
        float t = 32.0 / df, end = 37.2 / df, st = .26, gr = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * floor(mod(uTime * 60. + .5, 64.)), vec2(.06711056, .00583715)))); t += st * gr; vec4 m = vec4(0.);
        if (hole < .98 && low < 2.6) for (int i = 0; i < 18; i++) {
          if (t > end || m.a > .97) break; vec3 r3 = ray * t, p = vec3(dot(r3, uX), dot(r3, uU) - dot(r3, uF) * uTan.y - uUp, dot(r3, uF) - D0); p.xy -= gPull; float c1 = cloud(p), d = c1 + worn; if (d > .02) { t += max(d * .78, st * .8); continue; }
          float bump = gBump, fine = gFine, crease = gCrease, sun = clamp(.14 + .95 * (cloud(p + vec3(-.44, .32, -.05)) - c1) / .55, 0., 1.), fold = smoothstep(.60, .34, bump) * (.35 + .65 * smoothstep(.70, .30, fine)), deep1 = mix(1.55, .16, fold * fold) - .45 * (1. - crease);
          vec3 e = through(max(.06, deep1), G) * (.35 + 1.1 * fine), sk = mix(vec3(.0030, .0027, .0038), vec3(.050, .056, .076), sun * sun * uDay) * (1. - .6 * fold) * (.40 + 1.0 * fine) * (.45 + .55 * crease);
          float al = 1. - exp(-mix(2.2, 13., smoothstep(.0, .42, -d)) * st * mix(1., .20, smoothstep(-1.25, -2.15, p.y))); m.rgb += (1. - m.a) * (e + sk) * al; m.a += (1. - m.a) * al; t += st * .9; }
        acc += (1. - acc.a) * m;
        // Behind them high smoke in which the light itself hangs.
        if (acc.a < .985) { vec2 f2 = sp * vec2(.085, .15) + vec2(uTime * .030, uTime * .012); vec4 f0 = n3(vec3(f2, uTime * .012 + .5)), f1 = n3(vec3(f2 * 2.7 + (f0.rg - .5) * .18, uTime * .02)), f3 = n3(vec3(f2 * 8.3 + (f1.rg - .5) * .14, uTime * .03)); float far = f0.g * .42 + f1.g * .34 + f3.g * .24, bar2 = mix(.18, .86, smoothstep(.35, 2.2, low)), fa = smoothstep(bar2, bar2 + .24, far) * (1. - hole); acc += (1. - acc.a) * vec4(vec3(.004, .0046, .008) + through(.30 + .75 * smoothstep(.62, .34, f1.r * .6 + f3.r * .4), G * .75 + uBack * .4) * .55, 1.) * fa; }
        acc.rgb *= mix(.30, 1., smoothstep(.0, 1.25, low)); gl_FragColor = acc * uFade;
      }` })); this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-sky"; parent.add(this.mesh);
  }
  /** Reads the camera; everything below is given in its picture. */
  look(camera: THREE.PerspectiveCamera) { const e = camera.matrixWorld.elements, u = this.u, tan = Math.tan(camera.fov * Math.PI / 360); (u.uX!.value as THREE.Vector3).set(e[0]!, e[1]!, e[2]!).normalize(); (u.uU!.value as THREE.Vector3).set(e[4]!, e[5]!, e[6]!).normalize(); (u.uF!.value as THREE.Vector3).set(-e[8]!, -e[9]!, -e[10]!).normalize(); (u.uEye!.value as THREE.Vector3).set(e[12]!, e[13]!, e[14]!); (u.uTan!.value as THREE.Vector2).set(tan * camera.aspect, tan); this.half = tan * DEEP; }
  /** Where the eye sees `w`: across, and below the top edge, m at the depth of the clouds. */
  see(w: THREE.Vector3): [number, number] { const u = this.u, d = this.d.copy(w).sub(u.uEye!.value as THREE.Vector3), f = DEEP / d.dot(u.uF!.value as THREE.Vector3); return [d.dot(u.uX!.value as THREE.Vector3) * f, d.dot(u.uU!.value as THREE.Vector3) * f - this.half]; }
  /** `up` how far it is still drawn up out of the picture, m; `light` the fire inside; `back` the light behind; `fade` the whole. */
  show(up: number, light: number, back: number, fade: number, day = 1) { this.u.uDay!.value = day; const u = this.u; u.uUp!.value = up; u.uLight!.value = light; u.uBack!.value = back; u.uFade!.value = fade; this.mesh.visible = fade > .004; }
  hide() { this.mesh.visible = false; }
}

/** Shadows of what flies above the cloud: large, soft, sliding over the court and growing. No outline: only light that is missing. */
export class Shades {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly rows = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(4 * 4), 4)); private n = 0;
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    const q = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.setAttribute("iA", this.rows[0]!); g.setAttribute("iB", this.rows[1]!); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uNoise: kit.tone.grain, uTime: kit.tone.time }, vertexShader: "attribute vec4 iA, iB; uniform float uTime; varying vec3 vP, vW; void main() { float u = (uTime - iB.x) / (iB.y - iB.x); if (u < 0. || u > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } float R = mix(iB.z, iB.w, u * (.4 + .6 * u)); vP = vec3(position.xz * 1.5, u); vW = vec3(mix(iA.x, iA.z, u) + position.x * 1.5 * R, .06, mix(iA.y, iA.w, u) + position.z * 1.5 * R); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }",
      fragmentShader: "uniform mat4 projectionMatrix; uniform sampler2D uNoise; varying vec3 vP, vW; void main() { float r = length(vP.xy), u = vP.z, a = u * 1.4; vec2 d = mat2(cos(a), sin(a), -sin(a), cos(a)) * vP.xy / max(r, .05); float n = textureLod(uNoise, d * .11 + .3, 0.).r - .5, m = textureLod(uNoise, d * .34 + .6, 0.).r - .5, q = r * (1. + .55 * n + .30 * m), al = smoothstep(1.18, .48, q) * .88 * smoothstep(0., .14, u) * smoothstep(1., .82, u); gl_FragColor = vec4(vec3(.004, .0035, .005) * al, al); vec3 rd = vW - cameraPosition, h = cameraPosition + rd * ((2.4 - cameraPosition.y) / rd.y); vec4 z = projectionMatrix * viewMatrix * vec4(h, 1.); gl_FragDepth = .5 + .5 * z.z / z.w; }" })); this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-shades"; parent.add(this.mesh);
  }
  clear() { this.n = 0; this.mesh.visible = false; }
  add(from: readonly [number, number], to: readonly [number, number], t0: number, t1: number, r0: number, r1: number) { if (this.n >= 4) return; this.rows[0]!.setXYZW(this.n, from[0], from[1], to[0], to[1]); this.rows[1]!.setXYZW(this.n++, t0, t1, r0, r1); for (const r of this.rows) r.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; }
  show(on: boolean) { this.mesh.visible = on && this.n > 0; }
}

/** The light on the court (r13; both judges: "muddy", one brown-orange wash over everything): cold and dark, blue-black, with the cloud's shadow drifting through it. Warm only in pools: round the shaft,
 * under a stone that comes down, wide and short where one strikes. It multiplies what stands there, so foes, trees and slabs keep their own matter; the melt in the gaps is drawn after it. */
export const POOLS = 8;
export class Skylight {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly u: Record<string, THREE.IUniform>; private readonly pools = Array.from({ length: POOLS }, () => new THREE.Vector4());
  constructor(parent: THREE.Object3D, kit: Kit, order: number, way: readonly [number, number]) {
    this.u = { uNoise: kit.tone.grain, uTime: kit.tone.time, uK: { value: 0 }, uPools: { value: this.pools }, uWay: { value: new THREE.Vector2(...way) } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: this.u,
      vertexShader: "varying vec3 vW; void main() { vW = vec3(position.x * 34., .05, -7. + position.z * 24.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }",
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uK; uniform vec4 uPools[${POOLS}]; uniform vec2 uWay; varying vec3 vW; void main() { vec2 w = vW.xz * vec2(1., 1.15) - uWay * uTime * 3.4; float n = textureLod(uNoise, w * .013, 3.).r * .6 + textureLod(uNoise, w * .031 + .37, 3.).g * .4; vec3 f = vec3(.80, .92, 1.16) * mix(.74, 1.06, smoothstep(.60, .38, n)), warm = vec3(0.); for (int i = 0; i < ${POOLS}; i++) { vec4 p = uPools[i]; if (p.w < .01) continue; vec2 d = vW.xz - p.xy; float q = dot(d, d) / (p.z * p.z); warm += p.w * exp(-q * 1.6) * mix(vec3(1.5, .46, .12), vec3(2.0, 1.25, .62), exp(-q * 7.)); } gl_FragColor = vec4(mix(vec3(1.), f, uK) + warm, 1.); }` }));
    this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-skylight"; parent.add(this.mesh);
  }
  hide() { this.mesh.visible = false; for (const p of this.pools) p.w = 0; }
  /** A pool of warm light at (x, z), `r` metres wide. */
  pool(i: number, x: number, z: number, r: number, power: number) { this.pools[i]?.set(x, z, r, power); }
  /** `k` how much the cold rules. */
  show(k: number) { this.u.uK!.value = k; this.mesh.visible = k > .01; }
}
