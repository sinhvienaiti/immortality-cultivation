// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-end.ts sha256 0b6ac898dc26 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, how it ends (Claude, 24/12/2026, round 6; blind judge: "nhịp khép phải là đòn lớn nhất, phủ gần hết sân… vết rách không gian khép lại chậm, bụi sao rơi, sân đu đưa về phẳng").
 * The last fold brings the other sky down on the court: it runs out to every edge, winding, and burns away from the middle. What it leaves is one long tear across the court,
 * deep, lit from below, that closes from its ends. World metres. */
import * as THREE from "three";
import { hash } from "../light-skill-kit";
import { shutAt } from "./element-space-mirror";
import { v3, type HoleFrame, type U } from "./element-space-hole";

export const OVER = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const COMMON = /* glsl */ `
uniform sampler2D uNoise, uClouds, uGalaxy; uniform float uTime;
float h12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 stars(vec2 p, float some, float sharp) { vec2 g = floor(p), f = fract(p) - .5; float h = h12(g), k = h12(g + 9.); f -= (vec2(h12(g + 3.), h12(g + 5.)) - .5) * .6; return step(1. - some, h) * mix(vec3(.75, .74, 1.4), vec3(1.6, 1.05, 1.0), step(.7, k)) * exp(-dot(f, f) * sharp) * (.4 + 2.4 * k * k); }
vec3 far(vec2 q) { vec3 c = textureLod(uClouds, q, 1.).rgb; return c * c * 8. + c * 1.0; }
vec3 vortex(vec2 g) { float r = length(g); vec3 a = textureLod(uGalaxy, clamp(g * vec2(.2905, .4358) + vec2(.493, .517), 0., 1.), .5).rgb * smoothstep(1.05, .80, r); a = vec3(a.r * .92, a.g * 1.12 + .02 * a.r, a.b * 1.25 + .30 * a.r); return a * a * 1.0 + a * .8; }`;

/** What the last blow burns into the court: char with violet still glowing along its edges. Read in the court's own metres (x, z from the middle), so pieces and floor match. */
export const BURN = /* glsl */ `
vec3 burnt(vec3 c, vec2 p, float k, float face) { vec3 a = texture2D(uNoise, p * .030 + .13).rgb, b = texture2D(uNoise, p * .125 + a.rg * .16).rgb; float r = length(p * vec2(1., 1.25)), m = a.g * .58 + b.r * .42 + .16 * exp(-r * r / 90.) - .10 * smoothstep(12., 20., r), hot = exp(-pow((m - .47) / .028, 2.)) * smoothstep(.50, .74, b.g) * smoothstep(13., 4., r), deep = smoothstep(.43, .58, m);
  c = mix(c, c * vec3(.30, .22, .42), deep * min(1., k * 1.3)); return c + (mix(vec3(.55, .13, 1.15), vec3(2.0, .50, 1.05), hot) * hot * (.55 + .45 * sin(uTime * 3. + a.b * 30.)) + vec3(.050, .012, .115) * deep * b.g) * k * k * face * .9; }`;

/** The other sky, spilled over the court. */
export class Nova {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, clouds: THREE.IUniform, galaxy: THREE.IUniform) {
    this.u = { uTime: f.time, uNoise: f.noise, uClouds: clouds, uGalaxy: galaxy, uAt: { value: f.centre }, uAge: { value: 0 }, uFront: { value: 1 }, uHollow: { value: 0 }, uGain: { value: 0 }, uHero: { value: v3(99, 0, 99) } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...OVER, uniforms: this.u, vertexShader: "uniform vec3 uAt; varying vec3 vW; void main() { vW = uAt + position + vec3(0., .22, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }", fragmentShader: COMMON + /* glsl */ `
      uniform vec3 uAt, uHero; uniform float uAge, uFront, uHollow, uGain; varying vec3 vW;
      void main() {
        vec3 d = normalize(vW - cameraPosition); vec2 p = vW.xz - uAt.xz, a1 = d.xz / max(-d.y, .3); float r = length(p), a = atan(p.y, p.x) * .15915494; if (r > uFront + 3.) discard;
        // Torn along its own way: long rays at the rim, whirling arms inside, nothing even.
        float n = textureLod(uNoise, vec2(a * 5. + .10 * r * .1, r * .030 - uAge * .9), 0.).g, m = textureLod(uNoise, vec2(a * 11., r * .055 - uAge * 1.5 + .3), 0.).r, w = textureLod(uNoise, p * .045 + uAge * .1, 0.).g, edge = uFront * (.70 + .42 * n) + 1.4 * (m - .5);
        float eat = uHollow * (.50 + .85 * w) + 2.6 * (m - .5) * step(.5, uHollow); float in0 = smoothstep(edge + .3, edge - 2.6, r), burn = smoothstep(eat - .8, eat + 4.2, r), k = in0 * burn * smoothstep(1.4, 3.6, distance(vW.xz, uHero.xz)), rim = exp(-pow((r - edge + .8) / 1.1, 2.)) * smoothstep(.25, .7, m + .25), ember = exp(-pow((r - eat - 2.0) / 2.0, 2.)) * step(.5, uHollow) * in0;
        if (k + rim * in0 < .004) discard;
        float turn = -uAge * 2.6 + 1.6 * log(r + 1.); mat2 M = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)); vec2 g = M * p / max(uFront * 1.02, 1.), g2 = M * (p + a1 * 3.) / max(uFront * 1.15, 1.);
        vec3 c = vortex(g) * 1.7 + vortex(g2 * .92) * vec3(.35, .45, 1.1) + far((p + a1 * 7.) * vec2(.030, .036) + .5) * .8 + stars(M * (p + a1 * 2.) * .85, .22, 60.) * 1.2 + stars(M * p * 1.6 + 7., .18, 40.) * .8;
        c = mix(c, vec3(dot(c, vec3(.34, .46, .20))) * vec3(1.35, .62, 1.0), .80 * smoothstep(.0, .6, c.g - c.b * .8)); float warm = max(0., c.r - .62 * c.b), rose = smoothstep(.62, .96, r / uFront) * smoothstep(.42, .74, w); c = mix(c, vec3(.42, .36, 1.35) * dot(c, vec3(.30, .50, .25)), (1. - rose) * smoothstep(-.05, .35, warm) * .92); c *= (.34 + .86 * smoothstep(.30, .78, w)) * (.50 + 1.25 * exp(-r * r / 20.)); c += mix(vec3(1.7, 1.8, 3.2), vec3(2.4, .62, 1.0), smoothstep(.35, .75, n)) * rim * 1.5 + vec3(1.4, .42, 1.05) * ember * .38 * smoothstep(.35, .75, m);
        gl_FragColor = vec4((c * k + (rim * in0) * vec3(.3, .2, .7)) * uGain, min(1., k * .86 * uGain));
      }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5; this.mesh.name = "space-nova"; parent.add(this.mesh);
  }
  set(age: number, front: number, hollow: number, gain: number, hero: THREE.Vector3) { const u = this.u; u.uAge!.value = age; u.uFront!.value = front; u.uHollow!.value = hollow; u.uGain!.value = gain; (u.uHero!.value as THREE.Vector3).copy(hero); this.mesh.visible = gain > .004; }
}

/** Where something on the court is while the tear swallows it, shared by dust and stones. iA: x and z from the middle, height, seed · iB: when it lets go, how long it flies, where on the tear, size.
 * uMid the middle, uAlong half the tear now, uC seconds since the last blow. Gives p, the way it is drawn, and e 0 → 1. */
export const SWALLOW = /* glsl */ `
uniform vec3 uMid, uAlong; uniform float uC, uDrop;
float swallow(vec4 a, vec4 b, float c, out vec3 p, out vec3 to) {
  float k = clamp((c - b.x) / b.y, 0., 1.), e = k * k * (.25 + .75 * k), lift = smoothstep(-.35, 0., c - b.x); vec3 from = uMid + vec3(a.x, a.z, a.y), aim = uMid + uAlong * b.z + vec3(0., .1, 0.);
  from.y = max(.12, a.z - 2.2 * max(0., c - .35) * step(1., a.z)) + .55 * lift * fract(a.w * 7.3) * (1. - e); vec3 d = aim - from, side = normalize(vec3(-d.z, 0., d.x) + 1e-4); p = from + d * e + side * length(d.xz) * .30 * sin(3.14159 * e) * (1. - .4 * e) + vec3(0., (.4 + 1.1 * fract(a.w * 3.7)) * sin(3.14159 * k) - uDrop * smoothstep(.70, 1., e), 0.);
  to = normalize(d * (.2 + e) + side * length(d.xz) * .9 * cos(3.14159 * e) * step(.001, e) * .5 + 1e-4); return e; }`;
/** Star dust over the whole court that hangs, lets go and is drawn out into the tear. */
export class Swallow {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly u: U; private readonly a: THREE.InstancedBufferAttribute; private readonly b: THREE.InstancedBufferAttribute;
  constructor(parent: THREE.Object3D, readonly n: number, mid: THREE.Vector3, along: THREE.Vector3) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.instanceCount = n; this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b);
    this.u = { uMid: { value: mid }, uAlong: { value: along }, uC: { value: -1 }, uGain: { value: 1 }, uThin: { value: 1 }, uDrop: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: "attribute vec4 iA, iB; uniform float uThin; varying vec2 vP; varying float vE, vH, vA;\n" + SWALLOW + /* glsl */ `
      void main() { vec3 p, to; float e = swallow(iA, iB, uC, p, to), run = sin(3.14159 * clamp(e * 1.15, 0., 1.)); if (e >= 1. || uC < .3) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec4 v = viewMatrix * vec4(p, 1.); vec2 d = (viewMatrix * vec4(to, 0.)).xy; d = normalize(d + vec2(1e-4, 0.)); float s = iB.w * (.8 + .35 * sin(uC * (5. + 6. * iA.w) + iA.w * 40.)), len = s * (1. + (2. + 9. * fract(iA.w * 5.1)) * run * min(1., .035 / s)); v.xy += d * position.x * len + vec2(-d.y, d.x) * position.y * s * (1. + .5 * run); vP = position.xy; vE = e; vH = fract(iA.w * 11.3); vA = smoothstep(.3 + .5 * vH, .55 + .5 * vH, uC) * (1. - smoothstep(.90, 1., e)) * (1. - uThin * step(.58, fract(iA.w * 17.7)) * smoothstep(.62, .85, uC)); gl_Position = projectionMatrix * v; }`,
      fragmentShader: "uniform float uGain; varying vec2 vP; varying float vE, vH, vA; void main() { float r = length(vP), a = 1. - smoothstep(.15, 1., r); gl_FragColor = vec4(mix(mix(vec3(.80, .62, 2.2), vec3(1.9, 1.6, 2.8), vH), vec3(1.7, 1.5, 2.3), smoothstep(.35, .95, vE)) * a * a * vA * uGain * (.8 + 1.1 * vE), 1.); }" }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 9; this.mesh.name = "space-swallow"; parent.add(this.mesh);
  }
  put(i: number, a: readonly [number, number, number, number], b: readonly [number, number, number, number]) { this.a.setXYZW(i, ...a); this.b.setXYZW(i, ...b); }
  done() { this.a.needsUpdate = this.b.needsUpdate = true; }
}

/** The broken edge of the opening and the walls that go down from it. The rim of the break is a ring of straight cuts; here a jagged lip of the court's own stone stands in from it, and under the lip two
 * uneven steps of rock run down into the dark, lit from below. */
export class Cliff {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, court: { u: U; outline: readonly THREE.Vector2[] }) {
    const pos: number[] = [], how: number[] = [], home: number[] = [], rows: { p: THREE.Vector2; at: [number, number, number][] }[] = []; let n = 0, run = 0;
    court.outline.forEach((a, i) => { const b = court.outline[(i + 1) % court.outline.length]!, m = Math.max(2, Math.round(a.distanceTo(b) / .42)); for (let j = 0; j < m; j++, n++) {
      const p = a.clone().lerp(b, j / m), inn = p.clone().normalize().multiplyScalar(-1), h = (k: number) => hash(n * 3.17 + k * 1.71 + 21), big = hash(Math.floor(n / 4) * 5.3 + 2), jag = .10 + .50 * h(0) ** 1.6 + .95 * big ** 2.2, at = (d: number, y: number): [number, number, number] => [p.x + inn.x * d, y, p.y + inn.y * d];
      rows.push({ p, at: [at(-.02, .012), at(jag, .012 - .05 * h(1)), at(jag + .07, -.13 - .06 * h(2)), at(jag + .20 + .25 * h(3), -1.0 - 1.1 * h(4)), at(jag + .55 + .65 * h(5), -1.2 - 1.1 * h(4)), at(jag + .80 + .85 * h(6), -4.2 - 1.6 * h(7)), at(jag + 1.2 + 1.2 * h(8), -9)] }); } });
    for (let i = 0; i < rows.length; i++) { const a = rows[i]!, b = rows[(i + 1) % rows.length]!, l = a.p.distanceTo(b.p); for (let k = 0; k < 6; k++) { const q = [a.at[k]!, a.at[k + 1]!, b.at[k + 1]!, b.at[k]!], e = [k / 6, (k + 1) / 6, (k + 1) / 6, k / 6], r = [run, run, run + l, run + l]; for (const v of [0, 1, 2, 0, 2, 3]) { pos.push(...q[v]!); how.push(k, e[v]!, r[v]!); home.push(shutAt(a.p.x, a.p.y)); } } run += l; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aHow", new THREE.Float32BufferAttribute(how, 3)); g.setAttribute("aHome", new THREE.Float32BufferAttribute(home, 1));
    this.u = { uTime: f.time, uNoise: f.noise, uAt: { value: f.centre }, uBack: court.u.uBack!, uAgain: { value: 0 }, uCutAt: { value: new THREE.Vector4(0, 0, 1, 0) }, uPrint: court.u.uPrint!, uVP: court.u.uVP!, uDim: court.u.uDim!, uGlow: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, uniforms: this.u, vertexShader: "attribute vec3 aHow; attribute float aHome; uniform vec3 uAt; uniform float uBack, uAgain; uniform vec4 uCutAt; uniform mat4 uVP; varying vec3 vW, vH, vP; varying vec4 vC; void main() { if (uAgain < .5 && uBack > aHome - .02 || uAgain > .5 && uAgain - 1. < .05 + .0215 * abs((position.x - uCutAt.x) * -uCutAt.w + (position.z - uCutAt.y) * uCutAt.z)) { gl_Position = vec4(2., 2., 2., 1.); return; } vP = position; vH = aHow; vW = uAt + position; vC = uVP * vec4(vW.x, 0., vW.z, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise, uPrint; uniform vec3 uAt; uniform float uDim, uGlow, uTime; varying vec3 vW, vH, vP; varying vec4 vC;
      void main() {
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.) n = -n; float d = clamp(-vP.y / 7., 0., 1.); vec3 t = texture2D(uNoise, vP.xz * .23 + vP.y * .11).rgb, s = texture2D(uNoise, vec2(vH.z * .19, vP.y * .55 + .3 * t.r)).rgb, c; float al = 1.;
        if (vH.x < .5) { float lip = clamp(vH.y * 6., 0., 1.); c = max(vec3(0.), texture2D(uPrint, vC.xy / vC.w * .5 + .5).rgb) * uDim * (1. - .30 * lip * t.g) ; }
        else { float up = max(dot(n, vec3(-.35, .80, .49)), 0.), below = max(dot(n, normalize(vec3(-vP.x, -5., -vP.z))), 0.);
          c = vec3(.150, .138, .190) * (.25 + 1.4 * s.g) * (.25 + 1.2 * up) * uDim * 3.4 * exp(-d * 2.6) + vec3(.42, .36, .74) * step(vH.x, 1.5) * (.15 + 1.5 * t.g * t.g) * uGlow * .42;
          c += (vec3(1.10, .30, .78) * (.10 + 1.2 * s.b * s.b) + vec3(.20, .12, .80) * .22) * uGlow * smoothstep(.06, .46, d) * (.22 + .8 * below) * .34; float vein = smoothstep(.66, .80, s.g * .6 + t.b * .5); c += vec3(2.0, .62, 1.25) * vein * uGlow * .55 * smoothstep(.0, .2, d) * exp(-d * 2.);
          al = 1. - smoothstep(.30, .82, d + .30 * (t.r - .5)); }
        gl_FragColor = vec4(c * al, al);
      }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 1; this.mesh.name = "space-cliff"; parent.add(this.mesh);
  }
}
/** What stays on the court after the last blow: char over the whole floor (the pieces of the break carry their own), and the nebula that lies on it as smoke, runs to the rift and thins out. */
export class Ash {
  readonly char: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly mist: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, clouds: THREE.IUniform) {
    this.u = { uTime: f.time, uNoise: f.noise, uClouds: clouds, uAt: { value: f.centre }, uChar: { value: 0 }, uMist: { value: 0 }, uFlow: { value: 0 }, uRun: { value: 0 }, uHalf: { value: 1 }, uRift: { value: new THREE.Vector4(-1, 0, 1, 0) }, uAge: { value: 0 }, uLift: { value: 0 }, uHero: { value: v3(99, 0, 99) } };
    const quad = (y: number, frag: string, order: number, name: string) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 26).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...OVER, uniforms: this.u, vertexShader: `uniform vec3 uAt; uniform float uLift; varying vec3 vW; void main() { vW = vec3(uAt.x, 0., uAt.z + 1.4) + position + vec3(0., ${y}, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); vec4 up = projectionMatrix * viewMatrix * vec4(vW + vec3(0., uLift, 0.), 1.); gl_Position.z = up.z / up.w * gl_Position.w; }`, fragmentShader: "uniform sampler2D uNoise, uClouds; uniform vec3 uAt, uHero; uniform vec4 uRift; uniform float uTime, uChar, uMist, uAge, uFlow, uRun, uHalf; varying vec3 vW;\n" + BURN + frag })); m.frustumCulled = false; m.visible = false; m.renderOrder = order; m.name = name; parent.add(m); return m; };
    this.char = quad(.05, "void main() { vec2 p = vW.xz - uAt.xz, e = smoothstep(vec2(20., 13.), vec2(18.6, 11.8), abs(p - vec2(0., 1.4))); float k = uChar * e.x * e.y; if (k < .01) discard; vec3 g = burnt(vec3(1.), p, k, 0.), l = burnt(vec3(0.), p, k, 1.); float a = 1. - dot(g, vec3(.3333)); gl_FragColor = vec4(l + vec3(.012, .006, .03) * a, a); }", 2.5, "space-char");
    this.mist = quad(.75, /* glsl */ `
      void main() { vec2 p = vW.xz - uAt.xz, e = smoothstep(vec2(20., 13.), vec2(14., 8.), abs(p - vec2(0., 1.4))); float r = length(p); vec2 q = p - normalize(p + 1e-3) * -uAge * 1.1; vec3 a = textureLod(uNoise, q * .040 + vec2(uTime * .012, 0.), .5).rgb, b = textureLod(uNoise, q * .085 + a.rb * .22 - uTime * .020, 1.8).rgb, c = textureLod(uClouds, q * vec2(.021, .028) + a.rg * .08 + .4, 1.).rgb;
        float m = smoothstep(.40 + .16 * (1. - uMist), .74, a.g * .60 + b.r * .50) * e.x * e.y * uMist * smoothstep(1.2, 3.8, distance(vW.xz, uHero.xz)); vec3 l = mix(vec3(.13, .055, .46), vec3(.42, .20, .95), smoothstep(.38, .72, b.g)) * (.60 + 1.5 * b.g * b.g) + c * c * 2.2; vec4 o = vec4(l * m * (.55 + .8 * exp(-r * r / 50.)), m * .62);
        if (uFlow > .01) { // wisps drawn over the floor to the lips, each straight in, brighter and warmer the nearer; as the rift shortens they all bend to its middle
          vec2 rd = uRift.zw - uRift.xy, o1 = p - (uRift.xy + uRift.zw) * .5; float L = length(rd) * .5; rd /= 2. * L; float al = dot(o1, rd), ac = dot(o1, vec2(-rd.y, rd.x)), dd = abs(ac), aim = al / mix(max(uHalf, .30), 1., smoothstep(0., 10., dd)) + .22 * dd * sin(al * .31 + 1.); vec3 s = textureLod(uNoise, vec2(aim * .062 + sign(ac) * .27, dd * .021 + uRun * .8), 1.).rgb, s2 = textureLod(uNoise, vec2(aim * .155, dd * .040 + uRun * 1.5), 1.).rgb;
          float st = smoothstep(.50, .86, s.g * .62 + s2.r * .48) * smoothstep(12., 6., dd) * smoothstep(L + 1.5, L - 5., abs(aim)) * smoothstep(2.4, 4.8, dd) * uFlow * smoothstep(1.4, 3.6, distance(vW.xz, uHero.xz)); vec3 h = mix(vec3(.10, .045, .42), vec3(.66, .34, 1.45), smoothstep(8.5, 1.5, dd)) + vec3(1.5, .62, .20) * exp(-al * al / 34.) * smoothstep(6.5, 1., dd); o += vec4(h * st * (.55 + 1.2 * s2.g), st * .42) * (1. - o.a); }
        gl_FragColor = o; }`, 10, "space-mist");
  }
  set(char: number, mist: number, age: number, hero: THREE.Vector3) { this.u.uChar!.value = char; this.u.uMist!.value = mist; this.u.uAge!.value = age; (this.u.uHero!.value as THREE.Vector3).copy(hero); this.char.visible = char > .01; this.mist.visible = mist > .01 || (this.u.uFlow!.value as number) > .01; }
  /** The wisps: how strong, how far they have run, how much of the rift is still open, and where it lies. */
  /** While the tear stands the char belongs to the floor: it is laid down before the hole is cut. */
  under(on: boolean) { this.char.material.transparent = !on; this.u.uLift!.value = on ? .30 : 0; }
  flow(gain: number, run: number, half: number, rift: THREE.Vector4) { const u = this.u; u.uFlow!.value = gain; u.uRun!.value = run; u.uHalf!.value = half; (u.uRift!.value as THREE.Vector4).copy(rift); }
  hide() { this.char.visible = this.mist.visible = false; }
}
