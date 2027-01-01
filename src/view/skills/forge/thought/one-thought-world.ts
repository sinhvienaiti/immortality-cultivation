import { releaseQuad } from "../../../match-resources";
// Source: captures/tu-tien/one-thought/r5-src/one-thought-world.ts sha256 e1f9aefc2ea3 (25/12/2026, adapted to the game stage).
/** Nhat Niem, the world as a picture that can be cut: the pass takes the still court, drains it to silver, parts it into great thick pieces along the cuts, lets them slide, and throws them apart as heavy shards
 * that fall on the stone and break. Everything here stands in the camera's own frame. Built after the splinters of the space sword (element-space-shatter.ts, r19). */
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { BURST, type Cell, CUTS, END, EYE, FALL, MARK, inPicture, fromPicture, heightOf, inEye, OPEN, type P2, pieces, type Shard, UPWARD } from "./one-thought-plan";
import { clamp, ease, hash } from "../light-skill-kit";
import { READ_BACK } from "../low-ink";
import { Plate } from "../space/void-plate";
import { disposeTree } from "../../../dispose-tree";
import { SLAB } from "./one-thought-ground";

const DEEP = 40, G = 31, ROWS = 3;
const SILVER = /* glsl */ `
  vec3 silver(vec3 c, float k, float dark) { float l = dot(c, vec3(.34, .54, .12)); l = pow(max(l, 0.) * 1.75, 1.22); vec3 m = mix(vec3(.50, .60, .86), vec3(1.02, 1.0, .95), smoothstep(.02, .55, l)) * l; return mix(c * dark, m, k); }`;

export class WorldPass extends Pass {
  /** Drawn over the court in the camera's frame: the pieces. */
  readonly near = new THREE.Scene(); /** Things of the world that stand behind the pieces: laid into the camera's frame each time it is drawn. */ readonly world = new THREE.Group(); readonly eye = new THREE.PerspectiveCamera();
  /** Drawn last, in the world: light and steel. */
  readonly over = new THREE.Scene();
  readonly picture = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false });
  take = false; readonly live = { value: null as THREE.Texture | null }; readonly u; private readonly quad: FullScreenQuad; private readonly copy: FullScreenQuad;
  private readonly sheet = new Plate(1, () => true);
  private readonly decode = this.screen("uniform float uLow; void main() { vec3 pic = texture2D(tDiffuse,vUv).rgb; " + READ_BACK + " gl_FragColor = vec4(pic / uLow, 1.); }");
  private readonly display = this.screen("void main() { gl_FragColor = texture2D(tDiffuse,vUv);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}");
  private screen(fragment: string) {
    return new FullScreenQuad(new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { tDiffuse: { value: null }, uLow: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy,0.,1.); }",
      fragmentShader: "varying vec2 vUv; uniform sampler2D tDiffuse; " + fragment,
    }));
  }
  private buffers?: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private room(w: number, h: number) {
    this.buffers ??= [new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,depthBuffer:false}),
      new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType})];
    for (const b of this.buffers) b.setSize(w,h);
    return this.buffers;
  }
  // Low: copy the canvas *before* the UI, recover linear light, then use
  // exactly the same geometry, still and live hero as the post chain.
  drawDirect(r: THREE.WebGLRenderer) {
    const sheet = this.sheet.room(r), prev = r.getRenderTarget();
    const [read,write] = this.room(sheet.image.width, sheet.image.height);
    const decode = (this.decode.material as THREE.ShaderMaterial).uniforms;
    const display = (this.display.material as THREE.ShaderMaterial).uniforms;
    const was = this.renderToScreen;
    try {
      r.setRenderTarget(null);
      r.copyFramebufferToTexture(sheet as THREE.FramebufferTexture);
      decode.tDiffuse!.value = sheet;
      decode.uLow!.value = r.toneMappingExposure;
      r.setRenderTarget(read);
      this.decode.render(r);
      this.renderToScreen = false;
      this.render(r,write,read);
      display.tDiffuse!.value = write.texture;
      r.setRenderTarget(null);
      this.display.render(r);
    } finally { r.setRenderTarget(prev); this.renderToScreen = was; }
  }
  warm(r: THREE.WebGLRenderer, low: boolean) {
    const prev = r.getRenderTarget(), screen = this.renderToScreen;
    const items = [...this.near.children, ...this.world.children, ...this.over.children];
    const visible = items.map(o => o.visible);
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    try {
      for (const item of items) item.visible = true;
      this.renderToScreen = false;
      this.take = true;
      if (low) this.drawDirect(r);
      else {
        const source = new THREE.WebGLRenderTarget(size.x,size.y,{type:THREE.HalfFloatType});
        const dest = source.clone();
        try { r.setRenderTarget(source); r.clear(); this.render(r,dest,source); }
        finally { source.dispose(); dest.dispose(); this.live.value = null; }
      }
    } finally {
      items.forEach((o,i) => o.visible = visible[i]!);
      this.renderToScreen = screen;
      r.setRenderTarget(prev);
    }
  }
  override dispose() {
    this.live.value = null;
    for (const quad of [this.quad, this.copy, this.decode, this.display]) {
      quad.material.dispose(); releaseQuad(quad);
    }
    this.picture.dispose();
    this.buffers?.forEach(b => b.dispose());
    this.sheet.dispose();
    disposeTree([this.over, this.near]);
  }
  constructor(private readonly camera: THREE.PerspectiveCamera, noise: THREE.IUniform) {
    super(); this.enabled = false; const line = (h: 0 | 1) => CUTS.map((c) => { const p = fromPicture(...(h ? c.b : c.a), 0); return new THREE.Vector4(p.x, p.z, 0, 0); });
    this.u = { tDiffuse: this.live, uNoise: noise, uK: { value: 0 }, uDark: { value: 1 }, uVoid: { value: 0 }, uGlow: { value: 0 }, uShake: { value: new THREE.Vector2() }, uInv: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uA: { value: line(0) }, uB: { value: line(1) }, uSpot: { value: new THREE.Vector4(0, 0, 0, 0) }, uWave: { value: new THREE.Vector4(0, 0, 0, 0) }, uTime: { value: 0 }, uAlbedo: { value: 1 }, uDrain: { value: new THREE.Vector2(-20, 0) }, uMid: { value: new THREE.Vector2(0.5, 0.45) } };
    const V = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tDiffuse: this.live }, vertexShader: V, fragmentShader: "uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }" }));
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u, vertexShader: V, fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse, uNoise; uniform float uK, uDark, uVoid, uGlow, uTime, uAlbedo; uniform vec2 uShake, uDrain, uMid; uniform mat4 uInv; uniform vec3 uEye; uniform vec4 uA[8], uB[8], uSpot, uWave; varying vec2 vUv; ${SILVER}
      void main() {
        vec2 uv = vUv + uShake; vec4 f = uInv * vec4(uv * 2. - 1., 1., 1.); vec3 ray = f.xyz / f.w - uEye, g = uEye - ray * (uEye.y / min(ray.y, -.001)); float lit = 0.;
        if (uWave.w > .01) { float r = length(g.xz - uWave.xy) - uWave.z; uv -= normalize(vUv - uMid + 1e-4) * .017 * uWave.w * exp(-r * r / 7.); } // the wall of pressed air bends the picture
        vec3 c = texture2D(tDiffuse, uv).rgb;
        // Light on the paving: from the passing cuts and the open clefts (segments), from the sword (a spot), from the blast (a ring that runs out).
        for (int i = 0; i < 8; i++) { vec4 a = uA[i], b = uB[i]; if (a.w <= 0.) continue; vec2 d = b.xy - a.xy; float t = clamp(dot(g.xz - a.xy, d) / dot(d, d), a.z, b.z); vec2 q = g.xz - a.xy - d * t; float r2 = b.w * b.w, l = r2 / (r2 + dot(q, q)); lit += a.w * l * l; }
        { vec2 q = g.xz - uSpot.xy; float r2 = uSpot.w * uSpot.w, l = r2 / (r2 + dot(q, q)); lit += uSpot.z * l * l; }
        if (uWave.w > .01) { float r = length(g.xz - uWave.xy); lit += uWave.w * smoothstep(uWave.z - 7., uWave.z - .5, r) * smoothstep(uWave.z + 1.5, uWave.z, r); }
        vec3 base = c / max(uAlbedo, .05); base = .30 * (1. - exp(-base / .30));
        float far = length(g.xz - uSpot.xy), kk = uK * smoothstep(uDrain.y, uDrain.y - 5., far) * smoothstep(uDrain.x - 9., uDrain.x, far), rim = uK * exp(-pow((far - uDrain.y + 2.) / 1.3, 2.)) * step(uDrain.y, 58.); c = silver(c, kk, uDark); c += base * rim * smoothstep(.45, .75, texture2D(uNoise, g.xz * .03).r) * .7 * vec3(.8, .92, 1.15); c += base * lit * mix(vec3(1.35, 1.0, .58), vec3(1.0, .96, .90), .5 * kk);
        vec2 e = (vUv - .5) * vec2(1.25, 1.); c *= 1. - kk * .62 * smoothstep(.22, .80, length(e));
        if (uVoid > .003) { float n = texture2D(uNoise, vUv * vec2(1.6, .9) + uTime * .02).r, m = texture2D(uNoise, vUv * vec2(5., 3.) - uTime * .05).g; c = mix(c, vec3(.006, .007, .014) + vec3(.05, .06, .10) * m * m + uGlow * mix(vec3(.12, .09, .06), vec3(3.2, 2.6, 1.6), pow(smoothstep(.34, .76, .5 * n + .5 * m), 1.6)), uVoid); }
        gl_FragColor = vec4(c, 1.);
      }` }));
    this.world.matrixAutoUpdate = false; this.near.add(this.world); this.eye.matrixAutoUpdate = false; this.eye.matrixWorldAutoUpdate = false; this.near.matrixWorldAutoUpdate = true;
  }
  // Dynamic resolution may change while the shards are airborne. Resizing
  // the still then would erase it. Allocate only on the next shutter tick.
  override setSize(_w: number, _h: number) {}
  override render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.live.value = read.texture; const auto = r.autoClear; r.autoClear = false;
    try {
      if (this.take) {
        this.take = false;
        if (this.picture.width !== read.width || this.picture.height !== read.height) this.picture.setSize(read.width, read.height);
        r.setRenderTarget(this.picture);
        this.copy.render(r);
      }
      this.u.uInv.value.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse);
      this.u.uEye.value.setFromMatrixPosition(this.camera.matrixWorld);
      this.world.matrix.copy(this.camera.matrixWorldInverse);
      this.world.matrixWorldNeedsUpdate = true;
      r.setRenderTarget(this.renderToScreen ? null : write);
      r.clear(false, true, false);
      this.quad.render(r);
      this.eye.projectionMatrix.copy(this.camera.projectionMatrix);
      this.eye.projectionMatrixInverse.copy(this.camera.projectionMatrixInverse);
      r.render(this.near, this.eye);
      r.clearDepth();
      r.render(this.over, this.camera);
    } finally { r.autoClear = auto; }
  }
}

const V3 = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
export const toWorld = (p: THREE.Vector3, out: THREE.Vector3) => out.set(p.x, EYE.y + p.y * EYE.cos + p.z * EYE.sin, EYE.z - p.y * EYE.sin + p.z * EYE.cos);
export const toEye = (w: THREE.Vector3, out: THREE.Vector3) => { const y = w.y - EYE.y, z = w.z - EYE.z; return out.set(w.x, y * EYE.cos - z * EYE.sin, y * EYE.sin + z * EYE.cos); };
interface Body { s: Shard; cell: Cell; p: THREE.Vector3; home: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; ax: THREE.Vector3; w: number; go: number; down: number; seed: number; /** r3: where it was thrown from (world); its place in the ring round the blade: angle, radius, height, turning (a second); when it falls. */ from: THREE.Vector3; ring: [number, number, number, number]; fall: number; /** its turn in the ring, evenly spread (rad); null: too small to be held. */ seat: number | null }
export class Pieces {
  readonly lamp = V3(); mesh!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly chips: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private bodies: Body[] = []; private data!: THREE.DataTexture; readonly u; private readonly t = V3(); private readonly q = Q(); private readonly z = V3(); private n = 0; private dirty = false;
  private readonly rows = [0, 1, 2].map(() => new THREE.InstancedBufferAttribute(new Float32Array(CHIPS * 4), 4).setUsage(THREE.DynamicDrawUsage));
  constructor(private readonly pass: WorldPass, noise: THREE.IUniform, rock: THREE.IUniform) {
    this.u = { /** r4: the stone of the court; how far the splinters have gone from picture to stone. */ uRock: rock, uPlain: { value: 0 }, uPicture: { value: pass.picture.texture }, uLive: pass.live, uNoise: noise, uK: pass.u.uK, uDark: pass.u.uDark, uHot: { value: 0 }, uT: { value: 0 }, uFade: { value: 0 }, uLit: { value: 0 }, /** Light of the falling blade on the still pieces: place in the picture, reach, gain. */ uFall: { value: new THREE.Vector4(0.5, 0.5, 0.1, 0) }, /** The blazing blade: its place in the camera's frame, its strength. */ uLamp: { value: new THREE.Vector4(0, 0, -45, 0) } };
    const g = new THREE.InstancedBufferGeometry(), v: number[] = [], nn: number[] = [], P = [[-0.75, -0.16], [0.12, -0.34], [0.8, 0.04], [-0.12, 0.28]] as const, put = (x: number, y: number, z: number, n: readonly number[]) => { v.push(x, y, z); nn.push(...n); };
    P.forEach((a, i) => { const b = P[(i + 1) % 4]!, n = [b[1] - a[1], a[0] - b[0], 0]; for (const s of [1, -1]) { put(0, 0, s * 0.24, [0, 0, s]); put(a[0], a[1], s * 0.13, [0, 0, s]); put(b[0], b[1], s * 0.13, [0, 0, s]); } put(a[0], a[1], 0.13, n); put(b[0], b[1], 0.13, n); put(a[0], a[1], -0.13, n); put(b[0], b[1], 0.13, n); put(b[0], b[1], -0.13, n); put(a[0], a[1], -0.13, n); });
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nn, 3)); this.rows.forEach((r, i) => g.setAttribute("i" + "PVS"[i], r)); g.instanceCount = 0;
    // Splinters: small thick pieces of the same picture; they fall, spring once from the stone and lie.
    this.chips = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 iP, iV, iS; uniform float uT, uFade; varying vec3 vN, vW; varying vec2 vUv; varying float vH, vSeed; vec3 turn(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); }
      void main() { float a = uT - iP.w, s = iS.x; if (a < 0. || iV.w <= 0. || uFade >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 U = vec3(0., ${EYE.cos}, ${EYE.sin}); float h = ${EYE.y} + dot(iP.xyz, U), vu = dot(iV.xyz, U), th = (vu + sqrt(max(vu * vu + 2. * ${G}. * max(h, 0.), 0.))) / ${G}., b = max(0., a - th), vb = .32 * abs(vu - ${G}. * th), tb = 2. * vb / ${G}., fly = min(a, th), hop = min(b, tb);
        vec3 p = iP.xyz + iV.xyz * (fly + .35 * hop) - U * .5 * ${G}. * fly * fly + U * (vb * hop - .5 * ${G}. * hop * hop); float rest = smoothstep(th, th + tb + .05, a), spin = (6. + 16. * s) * (fly + .5 * hop); vec3 ax = normalize(vec3(s - .5, fract(s * 7.) - .5, fract(s * 13.) - .5) + 1e-3);
        vec3 cut = vec3(position.x * (.45 + 1.1 * fract(s * 5.3)) + position.y * (fract(s * 17.) - .5) * 1.9, position.y * (.55 + 1.2 * fract(s * 9.1)) * (1. - .75 * smoothstep(-.2, .8, position.x) * fract(s * 23.)), position.z); vec3 l = turn(cut * iV.w, ax, spin), n = turn(normal, ax, spin); vN = normalize(n); vW = p + l; vUv = iS.yz; vH = iS.w * exp(-a * 2.6); vSeed = s; float k = smoothstep(1., .0, clamp(uFade * 1.6 - .6 * s, 0., 1.)); gl_Position = projectionMatrix * vec4(p + l * k, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uPicture; uniform float uK, uDark, uPlain; varying vec3 vN, vW; varying vec2 vUv; varying float vH, vSeed; ${SILVER}
      void main() { vec3 v = normalize(-vW), n = normalize(vN); if (dot(n, v) < 0.) n = -n; vec3 r = reflect(-v, n); float fr = pow(1. - max(dot(n, v), 0.), 2.), sp = pow(max(dot(r, normalize(vec3(-.35, .6, .7))), 0.), 26.); vec3 c = silver(textureLod(uPicture, vUv + r.xy * .05, 1.).rgb, max(uK, .35), uDark) * .9 + vec3(.20, .23, .32) * fr + vec3(1.1, 1.05, 1.0) * sp + vec3(1.1, .72, .28) * vH; c = mix(c, vec3(.150, .147, .140) * (.6 + .8 * vSeed) * (.35 + 1.5 * max(0., dot(n, normalize(vec3(-.35, .75, .55))))), uPlain); gl_FragColor = vec4(c, 1.); }` }));
    this.chips.frustumCulled = false; this.chips.visible = false; pass.near.add(this.chips);
  }
  /** Cuts the picture for a character who stands at `hero` (picture): his own piece stays whole and alive. */
  cut(hero: P2) {
    const { cells, shards } = pieces(hero), pos: number[] = [], nor: number[] = [], uv: number[] = [], k: number[] = [], tri: number[] = [], c = V3(), a = V3(), b = V3(), m = V3(), o = V3(), ai = V3(), bi = V3();
    this.bodies = shards.map((s, n) => {
      const cell = cells[s.cell]!, seed = hash(n * 2.71 + 5), T = cell.hero ? 0 : 0.9 + 1.0 * hash(n * 1.3 + s.cell); inEye(...s.c, DEEP, c);
      const put = (p: THREE.Vector3, z: number, n3: THREE.Vector3, kind: number, e: number, open: number, w: P2) => { pos.push(p.x - c.x, p.y - c.y, z); nor.push(n3.x, n3.y, n3.z); uv.push(w[0] / 1920, 1 - w[1] / 1080); k.push(kind, e, open, n); tri.push(o.x * 0.55, o.y * 0.55, hash(seed * 9 + k.length)); }, F = new THREE.Vector3(0, 0, 1), K = new THREE.Vector3(0, 0, -1), N = V3(), H = V3();
      s.p.forEach((pa, i) => { const pb = s.p[(i + 1) % s.p.length]!, open = s.open[i] ? 1 : 0; inEye(...pa, DEEP, a); inEye(...pb, DEEP, b); m.addVectors(a, b).multiplyScalar(0.5); o.subVectors(m, c); N.set(b.y - a.y, a.x - b.x, 0).normalize(); if (N.dot(o) < 0) N.negate(); const far = Math.max(0.2, N.dot(o)), I = Math.min(0.4, 0.16 / far); H.copy(F).add(N).normalize();
        ai.lerpVectors(a, c, I); bi.lerpVectors(b, c, I); const ia: P2 = [pa[0] + (s.c[0] - pa[0]) * I, pa[1] + (s.c[1] - pa[1]) * I], ib: P2 = [pb[0] + (s.c[0] - pb[0]) * I, pb[1] + (s.c[1] - pb[1]) * I];
        put(c, 0, F, 0, far, open, s.c); put(ai, 0, F, 0, 0, open, ia); put(bi, 0, F, 0, 0, open, ib); if (cell.hero) return;
        const q = [[ai, 0, 0, ia], [a, -0.13, 1, pa], [b, -0.13, 1, pb], [ai, 0, 0, ia], [b, -0.13, 1, pb], [bi, 0, 0, ib]] as const; for (const [p, z, e, w] of q) put(p, z, H, 1, e, open, w);
        const w = [[a, -0.13, 0, pa], [a, -T, 1, pa], [b, -0.13, 0, pb], [b, -0.13, 0, pb], [a, -T, 1, pa], [b, -T, 1, pb]] as const; for (const [p, z, e, x] of w) put(p, z, N, 2, e, open, x);
        put(c, -T, K, 3, far, open, s.c); put(b, -T, K, 3, 0, open, pb); put(a, -T, K, 3, 0, open, pa); });
      return { s, cell, p: c.clone(), home: c.clone(), v: V3(), q: Q(), ax: V3(), w: 0, go: 0, down: -1, seed, from: V3(), ring: [0, 0, 0, 0], fall: 0, seat: null };
    });
    { // the great ones are held, spread all round; the rest falls at once
      const w = V3(), big = this.bodies.filter((b) => !b.cell.hero).sort((x, y) => y.s.size - x.s.size).slice(0, HELD).map((b) => { toWorld(b.home, w); return { b, a: Math.atan2(w.x - MARK.x, w.z - MARK.z) }; }).sort((x, y) => x.a - y.a); big.forEach((e, n) => { const even = -Math.PI + ((n + 0.5) / big.length) * 2 * Math.PI; e.b.seat = e.a + (even - e.a) * 0.8; }); }
    const g = new THREE.BufferGeometry(), N = shards.length; g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aK", new THREE.Float32BufferAttribute(k, 4)); g.setAttribute("aT", new THREE.Float32BufferAttribute(tri, 3));
    this.data?.dispose(); this.data = new THREE.DataTexture(new Float32Array(N * ROWS * 4), ROWS, N, THREE.RGBAFormat, THREE.FloatType); this.data.needsUpdate = true;
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.material.uniforms.uData!.value = this.data; return; }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.u, uData: { value: this.data } }, vertexShader: /* glsl */ `
      attribute vec4 aK; attribute vec3 aT; uniform highp sampler2D uData; uniform float uLit; varying vec3 vN, vW; varying vec2 vUv; varying vec4 vK; varying vec4 vS;
      vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void main() { int i = int(aK.w + .5); vec4 A = texelFetch(uData, ivec2(0, i), 0), B = texelFetch(uData, ivec2(1, i), 0), C = texelFetch(uData, ivec2(2, i), 0); vK = aK; vUv = uv; vS = C; if (A.w <= .001) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 l = position, n = normal; float d = C.x; if (d > 0.) { // on the stone it breaks along its own spokes; every part slides out and lies down
          float g = 1. - exp(-d * 5.), s = aT.z; vec3 m = vec3(aT.xy, 0.), r = l - m; float w = g * (.7 * s - .3); r.z *= 1. - .82 * g; vec3 rr = r * cos(w) + cross(vec3(0., 0., 1.), r) * sin(w); float tip = g * (s - .5) * .35; rr = vec3(rr.x * cos(tip) + rr.z * sin(tip), rr.y, rr.z * cos(tip) - rr.x * sin(tip)); l = m * (1. + g * (.12 + .5 * s)) + rr * (1. - .05 * g) * (1. - smoothstep(.14, .62, d)); }
        vN = rot(B, n); vW = A.xyz + rot(B, l) * A.w; gl_Position = projectionMatrix * vec4(vW, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uPicture, uLive, uNoise, uRock; uniform float uK, uDark, uHot, uLit; uniform vec4 uFall, uLamp; varying vec3 vN, vW; varying vec2 vUv; varying vec4 vK, vS; ${SILVER} ${SLAB}
      void main() { // vS: broken for (s), loose 0..1, seed, own heat
        float loose = min(vS.y, 1.), ash = max(0., vS.y - 1.), open = max(vK.z, loose), kind = vK.x, raw = kind > 1.5 ? loose : max(ash, loose * smoothstep(0., .015, max(max(-vUv.x, vUv.x - 1.), max(-vUv.y, vUv.y - 1.)))); if (vS.x > 0.) { float n = textureLod(uNoise, vUv * 9. + vS.z, 0.).r; if (n < smoothstep(.45, .95, vS.x) * 1.02 - .02) discard; }
        if (vS.z < 0.) { gl_FragColor = vec4(silver(texture2D(uLive, gl_FragCoord.xy / vec2(textureSize(uLive, 0))).rgb, uK, uDark), 1.); return; }
        vec3 v = normalize(-vW), n = normalize(mix(vec3(0., 0., 1.), vN, kind < .5 ? loose : kind < 1.5 ? open : 1.)); if (dot(n, v) < 0.) n = -n; vec3 r = reflect(-v, n); float nv = max(dot(n, v), 0.), fr = pow(1. - nv, 3.), sp = pow(max(dot(r, normalize(vec3(-.35, .6, .7))), 0.), 40.);
        vec2 fd = (vUv - uFall.xy) * vec2(1.7778, 1.); float fall = uFall.w * exp(-dot(fd, fd) / uFall.z); float patchy = smoothstep(.34, .66, textureLod(uNoise, vUv * vec2(1.9, 1.1) + vK.z * .13 + 3.7, 1.).r); patchy = .12 + 1.55 * patchy * patchy; vec2 off = -n.xy * .045; vec3 t = textureLod(uNoise, vUv * vec2(3.6, 2.) + vS.z, 0.).rgb, c;
        if (kind < 1.5 || kind > 2.5) { vec3 q = vec3(textureLod(uPicture, vUv + off * 1.06, 0.).r, textureLod(uPicture, vUv + off, 0.).g, textureLod(uPicture, vUv + off * .94, 0.).b); c = silver(q, uK, uDark) * (kind > 2.5 ? mix(.35, .75, loose) : mix(1., .55 + .75 * max(dot(n, normalize(vec3(-.3, .5, .8))), 0.), loose));
          c += open * (vec3(.30, .34, .46) * fr + vec3(.9, .9, .88) * (vS.x > 0. ? .55 : 1.) * sp * loose * smoothstep(.35, .7, t.r));
          if (kind > .5 && kind < 1.5) c = mix(c, c * .7 + mix(vec3(.55, .60, .74), vec3(1.5, 1.45, 1.3), smoothstep(-.4, .9, dot(n, normalize(vec3(-.4, .75, .5))))) * (.12 + 1.1 * t.g * t.g) * (.35 + .9 * max(0., dot(n, normalize(vec3(-.4, .75, .5))))), open * .8) + vec3(3.4, 2.3, 1.0) * uHot * vK.z * patchy * (.10 + 2.6 * t.r * t.g * t.g);
          else c += vec3(2.4, 1.5, .55) * uHot * vK.z * patchy * exp(-vK.y * mix(9., 4., patchy * .6)) * step(kind, .5) * (.25 + 1.1 * t.g * t.g); c += c * fall * mix(vec3(1.5, 1.15, .70), vec3(1.), .3) * (1. - .7 * loose); }
        else { // the cut wall: dark glass of stopped time, veined, lit from the light it was cut with
          float y = vK.y, al = vUv.x * 7. + vUv.y * 4.5, s1 = textureLod(uNoise, vec2(al * .22, y * .40 + vS.z), 1.).r, s2 = textureLod(uNoise, vec2(al * .55, y * .9 + vS.z), 2.).g, s = smoothstep(.30, .80, .6 * s1 + .4 * s2); c = mix(vec3(.014, .018, .032), vec3(.20, .24, .34), s * s) * (.45 + 1.5 * max(dot(n, normalize(vec3(-.35, .75, .55))), 0.)) + vec3(.5, .55, .7) * (fr * .6 + .55 * exp(-y * 16.) * (.3 + s1)); c += (mix(vec3(1.5, .62, .12), vec3(4.6, 3.6, 2.1), exp(-(1. - y) * 2.2)) * (.10 + 1.0 * s * s) * uHot) * vK.z * (1. - .9 * loose); }
        // r4: broken stone. Its sides are the slab, the sand it lay in and the rock below, rough and grey; the picture of the world stays on the face while the piece hangs, and goes out as it falls.
        if (raw > 0.) { vec2 m = vUv * vec2(35.4, 19.9), rq = kind > 1.5 && kind < 2.5 ? vec2(m.x + m.y, vK.y * 1.35) : m; float g1 = dot(texture2D(uRock, rq * .19 + vS.z).rgb, vec3(.33)) / .062, g2 = dot(texture2D(uRock, rq * .55 + vS.z * 3.).rgb, vec3(.33)) / .062, gr = clamp(.55 * g1 + .45 * g2, .15, 2.4), y = vK.y * 1.35, top = kind < 1.5 ? 1. : kind < 2.5 ? smoothstep(.43, .36, y) : 0.;
          vec3 rn = normalize(n + (vec3(g2, g1, 1.) - 1.) * .22), lay3 = vec3(kind < 2.5 ? textureLod(uNoise, vec2(.13 + vS.z, y * .55 + .05 * g1), 0.).r : textureLod(uNoise, m * .035 + vS.z, 0.).r), al = mix(mix(vec3(.066, .065, .068), vec3(.122, .115, .106), smoothstep(.40, .62, lay3.x)), vec3(.178, .173, .165), top) * (.30 + .75 * gr); if (kind < 1.5) { /* the slabs it was cut out of, where they lay in the court */ float py = (vUv.y * 2. - 1.) / ${EYE.fy}, dy = min(-.05, -${EYE.sin} + py * ${EYE.cos}), far1 = -${EYE.y} / dy; vec2 w = vec2((vUv.x * 2. - 1.) / ${EYE.fx} * far1, ${EYE.z} + (-${EYE.cos} - py * ${EYE.sin}) * far1), o; al = slabStone(w, gr, textureLod(uNoise, w * .6, 0.).r, o) * 1.15; } if (kind > 1.5 && kind < 2.5) al *= 1. - .5 * exp(-pow((y - .41) / .035, 2.));
          c = mix(c, al * (.42 + 2.3 * max(0., dot(rn, normalize(vec3(-.35, .75, .55))))), raw); }
        if (uLamp.w > 0. && loose > 0.) { vec3 to = uLamp.xyz - vW; float d2 = dot(to, to); to /= sqrt(d2); float l = max(0., dot(n, to) * .75 + .25), g = uLamp.w * loose * 60. / (60. + d2), h = pow(max(0., dot(r, to)), 18.); c += (vec3(1.0, .72, .36) * l * l * (.10 + dot(c, vec3(.5))) * 2.6 + vec3(2.2, 1.6, .8) * h * (.25 + .9 * t.g) * (1. - .92 * raw)) * g; }
        gl_FragColor = vec4((kind < 1.5 ? c * vS.w : c) * uLit * mix(1., .46, smoothstep(0., .14, vS.x)), 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "one-thought-pieces"; this.pass.near.add(this.mesh);
  }
  /** Throws `n` splinters from a place of the camera's frame. */
  splinter(t: number, at: THREE.Vector3, n: number, size: number, fast: number, w: P2, hot: number, seed: number) {
    for (let j = 0; j < n; j++) { const i = this.n++ % CHIPS, h = (k: number) => hash(seed * 3.1 + j * 7.7 + k * 1.93), a = h(0) * 6.283, up = 2 + fast * 0.8 * h(1), o = fast * (0.25 + 0.9 * h(2)), r = this.rows; r[0]!.setXYZW(i, at.x + size * 2 * (h(3) - 0.5), at.y + size * 2 * (h(4) - 0.5), at.z, t);
      r[1]!.setXYZW(i, Math.cos(a) * o, Math.sin(a) * o * EYE.sin + UPWARD.y * up, UPWARD.z * up - Math.sin(a) * o * EYE.cos, size * (0.14 + 0.5 * h(5) ** 2)); r[2]!.setXYZW(i, h(6), w[0] / 1920 + 0.05 * (h(7) - 0.5), 1 - w[1] / 1080 + 0.05 * (h(8) - 0.5), hot * h(9)); }
    this.dirty = true;
  }
  start() { this.n = 0; (this.data.image.data as unknown as Float32Array).fill(0); this.data.needsUpdate = true; for (const r of this.rows) (r.array as Float32Array).fill(0); this.dirty = true; for (const b of this.bodies) { b.p.copy(b.home); b.v.set(0, 0, 0); b.q.identity(); b.go = 0; b.down = -1; } }
  /** Tick `f`; `heart` where the burst begins (picture). Returns the shards that struck the stone on this tick. */
  update(f: number, dt: number, heart: P2, few: boolean): Body[] {
    const on = f >= OPEN, fell: Body[] = []; this.mesh.visible = f < END - 2; this.chips.visible = true; /* both are drawn from the first tick, with nothing in them, so that their buffers are on the card before the click */ if (!on) { if (this.dirty) this.send(); return fell; }
    const d = this.data.image.data as unknown as Float32Array, s = f - OPEN, step = 0.30 * (1 - Math.exp(-s / 1.6)) + 0.70 * ease((s - 5) / 25) ** 0.9 + 0.05 * clamp((s - 34) / 12), t = f / 60; this.u.uT.value = t; this.u.uPlain.value = ease((f - FALL) / 24);
    this.bodies.forEach((b, i) => {
      const { s: S, cell: c, seed } = b, far = Math.hypot(S.c[0] - heart[0], S.c[1] - heart[1]), go = BURST + far / 105; let size = 1, loose = 0, since = -1;
      if (c.hero) size = f < BURST ? 1 : 0;
      else if (f < go) { const m = DEEP / 53.5 / 40; b.p.copy(b.home); b.p.x += c.shift[0] * step * m; b.p.y -= c.shift[1] * step * m; b.p.z += c.lift * step; if (f >= BURST) { const x = S.c[0] - heart[0], y = heart[1] - S.c[1], l = Math.hypot(x, y) || 1, j = 1.5 * ease((f - BURST + 1) / 5) * Math.exp(-far / 900); b.p.x += (x / l) * j; b.p.y += (y / l) * j; b.p.z += 0.8 * j; } b.q.setFromAxisAngle(this.t.set(c.turn[1], c.turn[0], 0.15).normalize(), 0.075 * step * Math.sign(seed - 0.5));
        // The whole piece turns about its own middle, not each shard about its.
        inEye(...c.c, DEEP, this.z); this.t.copy(b.home).sub(this.z); this.z.copy(this.t); this.t.applyQuaternion(b.q); b.p.add(this.t).sub(this.z); }
      else {
        const h = (k: number) => hash(seed * 31 + k * 1.77);
        if (!b.go) { b.go = f; this.place(b, i); const x = (S.c[0] - heart[0]) / 960, y = -(S.c[1] - heart[1]) / 960, l = Math.hypot(x, y) || 1, k = few ? 0.5 : 1, high = h(7) < 0.34 && S.size < 330, near1 = Math.exp(-((far / 520) ** 2)), F = (12 + 17 * h(0) + 15 * near1) * k * Math.min(1.25, 170 / S.size + 0.4) * (high ? 0.36 : 1); b.v.set((x / l) * F, (y / l) * F * 0.8, 0).addScaledVector(UPWARD, (high ? 13 + 7 * h(1) : 5 + 8 * h(1) + 15 * near1 * h(6)) * k); b.ax.set(-y / l + 0.7 * (h(2) - 0.5), x / l + 0.7 * (h(3) - 0.5), 0.5 * (h(4) - 0.5)).normalize(); b.w = (2.2 + 4.6 * h(5)) * Math.min(1.3, 150 / S.size); }
        loose = clamp((f - b.go) / 5);
        if (f < b.fall && !few) { // r3: thrown out hard, caught by the blade's light, it hangs and turns round it
          const t = (f - b.go) / 60, k = 1 - Math.exp(-4.4 * t), [a, r, y, om] = b.ring, w = a + om * t * k; this.z.copy(b.p); this.t.set(MARK.x + Math.sin(w) * r, y + 0.5 * Math.sin(t * 1.3 + seed * 6) + 0.5 * t, MARK.z + Math.cos(w) * r); this.t.lerpVectors(b.from, this.t, k); toEye(this.t, b.p); if (dt > 0) b.v.subVectors(b.p, this.z).divideScalar(dt); b.q.premultiply(this.q.setFromAxisAngle(b.ax, (b.w * Math.exp(-3 * t) + 0.34 * Math.sign(b.w)) * dt)); if (dt > 0 && f + 1.5 >= b.fall) b.w = (0.8 + 1.6 * h(9)) * Math.sign(b.w); }
        else if (b.down < 0) { { const up = b.v.dot(UPWARD), hold = Math.exp(-2.0 * dt); b.v.multiplyScalar(hold).addScaledVector(UPWARD, up * (1 - hold) - G * dt); } /* thrown out hard, held by the air, then it only falls */ b.p.addScaledVector(b.v, dt); b.q.premultiply(this.q.setFromAxisAngle(b.ax, b.w * dt)); if (heightOf(b.p) < 0.25 && b.v.dot(UPWARD) < 0) { b.down = f; fell.push(b); } }
        else { since = ((f - b.down) / 60) * (b.seat === null ? 3.4 : 2.3) /* r4: it goes to pieces, and the rubble stays (one-thought-ground.ts) */; // it lies down on the stone, face up
          b.v.multiplyScalar(0.86); b.v.addScaledVector(UPWARD, -b.v.dot(UPWARD)); b.p.addScaledVector(b.v, dt); this.z.set(0, 0, 1); this.q.setFromUnitVectors(this.z, UPWARD); b.q.slerp(this.q, 0.22); }
        if (f > END - 4) size = 0;
      }
      const at = i * ROWS * 4;
      b.p.toArray(d, at); d[at + 3] = size;
      b.q.toArray(d, at + 4);
      d[at + 8] = since;
      d[at + 9] = loose < 1 ? loose : 1 + clamp((f - (b.seat === null || few ? b.go + 8 : b.fall)) / 20);
      d[at + 10] = c.hero ? -1 : seed;
      d[at + 11] = 1 + step * (1 - loose) * (1.1 * hash(S.cell * 7.7 + 2) - 0.35) + 0.45 * loose;
    });
    this.data.needsUpdate = true; if (this.dirty) this.send(); return fell;
  }
  /** Its place in the ring: outwards from where it was, never before the hero or the blade. */
  private place(b: Body, i: number) {
    const h = (k: number) => hash(i * 5.3 + k * 2.17 + 40), w = V3(), at = V3(); toWorld(b.p, w); b.from.copy(w); if (b.seat === null) { b.fall = -1; return; } const a = b.seat + 0.12 * (h(1) - 0.5); let r = 9 + 9 * ((i * 0.618) % 1), y = 4.5 + 9.5 * ((i * 0.381 + 0.2 * h(3)) % 1); const om = 0.62 - 0.018 * r;
    for (let n = 0; n < 16; n++) { let bad = false; for (const s of [0.1, 0.5, 0.9]) { const g = a + om * s * 2; at.set(MARK.x + Math.sin(g) * r, y, MARK.z + Math.cos(g) * r); const [px, py] = inPicture(at), dx = (px - 1010) / (270 + b.s.size * 0.8), dy = (py - 650) / (270 + b.s.size * 0.8); if (dx * dx + dy * dy < 1) bad = true; } if (!bad) break; r += 1.1; y += 0.25; }
    b.ring = [a, r, y, om]; b.fall = FALL + 2 + 22 * clamp((r - 8) / 14) + 8 * h(4);
  }
  private send() { for (const r of this.rows) r.needsUpdate = true; this.chips.geometry.instanceCount = Math.max(1, Math.min(CHIPS, this.n)); this.dirty = false; }
  hide() { if (this.mesh) this.mesh.visible = false; this.chips.visible = false; }
}
const CHIPS = 520, HELD = 40;
