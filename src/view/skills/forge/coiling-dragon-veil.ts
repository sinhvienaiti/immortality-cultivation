// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon-veil.ts sha256 13662257963e @24/12/2026
/** Silk of the element (Claude, 23/12/2026; owner: "năng lượng đậm dày xung quanh nó đang che mất khá nhiều, nó cần mỏng và mềm hơn"): thin ribbons
 * of light that stream off the mane, the back and the tail. The strands are the owner's own silk-wind paintings and the real flame and metal
 * strips; code only bends, tints and moves them. Every ribbon lies on the far side of the body from the lens, so it can never cover the dragon. */
import * as THREE from "three";
import { FLIGHT_GLSL, LONG } from "./coiling-dragon-body";
import { MATTER } from "./coiling-dragon-sea";
import { four, steps, type Element } from "./coiling-dragon-elements";
import { LINES } from "./coiling-dragon-path";

const TAU = Math.PI * 2, hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
/** The paintings (library silk-wind, chosen 03/12): file and the part of it that holds the strands. */
const SILK = [["silk-wind/demo-2d-v2/G1.v1-try1-alpha.png", .07, .25, .86, .46], ["silk-wind/demo-2d-v3/G12.v1-try1-alpha.png", .06, .28, .92, .34], ["silk-wind/demo-2d-v3/G7.v1-try1-alpha.png", .06, .34, .88, .30], ["silk-wind/demo-2d-v3/G8.v1-try1-alpha.png", .06, .27, .92, .44]] as const;
const picture = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(url)); i.src = url; });
const canvasOf = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, w, h); return [c, g] as const; };
const sheet = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.flipY = false; return t; };

export interface VeilPose { line: number; d: number; scale: number; seed: number; from: number; to: number; gain: number; dust: number; sway: THREE.Vector3; surge: number; swell: number; kin: boolean }

export class ElementVeil {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly rows: THREE.InstancedBufferAttribute[];
  private readonly silk = { value: null as THREE.Texture | null };
  private readonly strip = { value: null as THREE.Texture | null };
  private readonly e: Element;
  private n = 0;
  /** `ring`: the same silk as a few low streams that turn round the middle, instead of along a flight. */
  constructor(parent: THREE.Object3D, path: THREE.Texture, noise: { value: THREE.Texture | null }, time: { value: number }, e: Element, private readonly ring = false, cap = LINES) {
    this.e = e; const g = new THREE.InstancedBufferGeometry(), at: number[] = [], v1: number[] = [], v2: number[] = [], index: number[] = [], M = 46, K = 4;
    // Where each begins (metres behind the nose), how long, where round the body, seed · width, how far it drifts off, how it winds, which painting.
    const [many, width, off] = e.veil, plan: [number, number, number, number, number, number, number, number][] = [];
    if (ring) for (let i = 0; i < 6; i++) plan.push([1.9 + .92 * i, 2.0 + 1.3 * hash(i + 3), i * 2.399, hash(i + 40), .75 + .55 * hash(i + 9), .35 + 1.0 * hash(i + 21), 0, i % 4]);
    else for (let i = 0; i < many; i++) {
      const k = i / many, h = hash(i * 1.9 + 7), q = hash(i * 3.3 + 1), tail = i % 3 === 2, mane = i % 3 === 0;
      const s0 = tail ? LONG - 4.6 + 4.4 * q : mane ? 7.4 + 4.6 * q : 12.5 + 14.5 * ((k * 3.7 + .13) % 1);
      plan.push([s0, tail ? 11 + 6 * h : mane ? 10 + 4 * h : 8.5 + 4 * h, (h - .5) * (tail ? TAU : 2.6), hash(i + 40), width * (tail ? 1.25 : mane ? 1.15 : .9) * (.75 + .5 * q), off * (tail ? .55 : mane ? 1.45 : 1) * (.7 + .6 * h), (q - .5) * 3.4, e.strip && i % 2 === 0 ? 4 : i % 4]);
    }
    for (const [i, p] of plan.entries()) for (let j = 0; j <= M; j++) for (let k = 0; k <= K; k++) { at.push(j / M, k / K * 2 - 1, i); v1.push(p[0], p[1], p[2], p[3]); v2.push(p[4], p[5], p[6], p[7]); if (j && k) { const q = (i * (M + 1) + j) * (K + 1) + k; index.push(q - K - 2, q - K - 1, q - 1, q - 1, q - K - 1, q); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("aVeil", new THREE.Float32BufferAttribute(v1, 4)); g.setAttribute("aCut", new THREE.Float32BufferAttribute(v2, 4)); g.setIndex(index); g.instanceCount = 0;
    this.rows = ["iA", "iB", "iC", "iD"].map(name => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; });
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, defines: ring ? { RING: "" } : {},
      // Laid over each other like cloth against light: however many cross, they never add up to more than full light, so silk stays silk.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uPath: { value: path }, uNoise: noise, uTime: time, uSilk: this.silk, uStrip: this.strip, uMatter: steps(e.matter), uFlow: four(e.stream), uTone: four(e.sheen) },
      vertexShader: /* glsl */`
      attribute vec4 aVeil, aCut; attribute vec4 iA, iB, iC, iD; // line, nose, scale, seed · from, to, gain, dust · sway, surge · surge at, kin
      uniform float uTime; uniform vec4 uFlow; varying vec2 vQ; varying vec4 vK, vM; // vK: metres along, seed, painting, room · vM: strength, surge, turn to the lens
      ${FLIGHT_GLSL}
      float girth(float s) { return mix(.80, 1.08, smoothstep(4., 11., s)) * (1. - .95 * smoothstep(17.5, 34.8, s)); }
      void main() {
        float a = position.x, b = position.y, ph = aVeil.w * 6.2831853 + iA.w * 3.; vec3 world; vQ = vec2(a, b);
        #ifdef RING
        // iA: middle, how wide; iB.z strength; iC.x lift. Low streams that wind in and turn with the dragon.
        float r = aVeil.x * iA.w * (1.06 - .24 * a), w = aVeil.z + uTime * (.62 + 1.9 / (1.2 + aVeil.x)) - a * aVeil.y; vec2 d = vec2(cos(w), sin(w)); float y = .25 + aCut.y * iC.x + .30 * sin(a * 5. - uTime * 2.1 + ph) * a;
        vec3 c = iA.xyz + vec3(d.x * r, y, d.y * r * .96), e = normalize(vec3(d.x, .55, d.y)); world = c + e * b * aCut.x * .5 * (.3 + .7 * sin(3.14159 * min(1., a * .92 + .06))); vK = vec4(a * aVeil.y * r, aVeil.w, aCut.w, 9.); vM = vec4(iB.z * .55, 0., 1., 0.);
        #else
        float sc = iA.z, s = aVeil.x + a * aVeil.y, dd = iA.y - s * sc; vec3 p, t, u; int line = int(iA.x + .5); flight(line, dd, p, t, u);
        // Beside the body as the lens sees it (e), and behind it (f): what winds round goes under it, never over it.
        vec3 V = normalize(p - cameraPosition), e = cross(t, V); float le = length(e); e /= max(le, .02); vec3 f = normalize(V - t * dot(V, t) + 1e-4);
        float k = (s - iD.x) / 3.6, swell = iC.w * exp(-k * k), out1 = clamp(dot(e, u) * 2.2, -1., 1.), th = aVeil.z + a * aCut.z + .28 * sin(uTime * .9 + ph), g = girth(s);
        float R = mix(girth(aVeil.x) * .75, aCut.y, pow(a, .62)) * (1. + .5 * swell), way = cos(th), side = (out1 * (.62 + .38 * way) + (way < 0. ? out1 * way * .75 * (1. - smoothstep(${(LONG - 5).toFixed(1)}, ${LONG.toFixed(1)}, aVeil.x)) : 0.)) * R + (.12 + .55 * a) * sin(a * 6.2 - uTime * 2.7 + ph) * a;
        vec3 c = p + (e * side + f * (g * 1.04 + .22 + .35 * abs(sin(th)) * R * .5)) * sc + iC.xyz * a * a * 1.15 * sc + vec3(0., uFlow.w * a * a * smoothstep(${(LONG - 2).toFixed(1)}, ${(LONG + 7).toFixed(1)}, s), 0.) * sc;
        float tw = .55 * sin(a * 4.2 - uTime * 1.5 + ph * 2.) + .25, W = aCut.x * .5 * (.30 + .70 * sin(3.14159 * min(1., a * .90 + .07))) * (1. + .45 * swell) * (iD.y > .5 ? 1.25 : 1.); world = c + (e * cos(tw) + f * sin(tw)) * b * W * sc;
        if (world.y < .12) world.y = .12 + .02 * aVeil.w;
        vec3 head, ht, hu; flight(line, iA.y - 1.8 * sc, head, ht, hu); float clear = smoothstep(2.6, 6.2, distance(world, head) / sc);
        vK = vec4(a * aVeil.y, aVeil.w, aCut.w, min(dd - iB.x, iB.y - dd) / sc); vM = vec4(iB.z * (1. - iB.w) * clear * smoothstep(.12, .45, le), swell, cos(tw), 0.);
        if (iD.y > .5 && position.z > 8.5) world = vec3(0., -99., 0.);
        #endif
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
      fragmentShader: /* glsl */`
      uniform sampler2D uSilk, uStrip, uNoise; uniform float uTime; uniform vec4 uFlow, uTone; varying vec2 vQ; varying vec4 vK, vM; // uFlow: pace, waver, tear, climb · uTone: light, deep to bright, body, sparkle
      ${MATTER}
      // One painting out of the sheet, repeated along the ribbon; its own ends fade out, so there is no seam.
      float silk(float row, vec2 q) { vec2 dx = vec2(dFdx(q.x), dFdx(q.y) * .25), dy = vec2(dFdy(q.x), dFdy(q.y) * .25); if (q.y < 0. || q.y > 1.) return 0.; vec2 uv = vec2(fract(q.x), (row + .03 + .94 * q.y) * .25); return dot(textureGrad(uSilk, uv, dx, dy).rgb, vec3(.33)); }
      // The living strip (48 frames, seamless along its length).
      float flame(vec2 q, float seed) { vec2 dx = dFdx(q) * .125, dy = dFdy(q) * .125; if (q.y < 0. || q.y > 1.) return 0.; float n = mod(uTime * 24. + seed * 48., 48.), i = floor(n), j = mod(i + 1., 48.); vec2 c = vec2(fract(q.x) * .985 + .0075, .22 + .60 * q.y);
        vec3 a = textureGrad(uStrip, (vec2(mod(i, 8.), floor(i / 8.)) + c) * .125, dx, dy).rgb, b = textureGrad(uStrip, (vec2(mod(j, 8.), floor(j / 8.)) + c) * .125, dx, dy).rgb; return dot(mix(a, b, n - i), vec3(.42, .42, .16)); }
      void main() {
        if (vK.w < 0.) discard; float a = vQ.x, v = vQ.y * .5 + .5, sd = vK.y, row = floor(vK.z + .5), m = vK.x;
        vec2 bend = vec2(texture2D(uNoise, vec2(m * .035 - uTime * .10 * uFlow.x, v * .25 + sd)).r, texture2D(uNoise, vec2(m * .075 - uTime * .22 * uFlow.x, v * .5 + sd * 3.)).g) - .5; float y = v + (bend.x * .55 + bend.y * .30) * uFlow.y;
        // Two runs of strands at their own pace, so light keeps flowing off the body and there are always gaps between.
        float I; if (row > 3.5) I = flame(vec2(m / 4.6 - uTime * .62 * uFlow.x + sd, y), sd) * 1.05 + .55 * silk(mod(floor(sd * 40.), 4.), vec2(m / 9. - uTime * .42 * uFlow.x + sd * 5., y * 1.1 - .05)); else I = 1.9 * silk(row, vec2(m / 7.4 - uTime * .50 * uFlow.x + sd, y)) + 1.4 * silk(mod(row + 1., 4.), vec2(m / 9.6 - uTime * .36 * uFlow.x + sd * 5. + .5, 1. - y)) + 1.0 * silk(0., vec2(m / 5.6 - uTime * .66 * uFlow.x + sd * 9., y * 1.25 - .12));
        // The body of the silk between the strands: hardly there, a little more where the ribbon turns its edge to the lens.
        float cloth = smoothstep(0., .30, v) * smoothstep(1., .70, v) * (.35 + .65 * smoothstep(.35, .7, bend.x + .5)) * uTone.z * (1.15 - .6 * abs(vM.z));
        float worn = smoothstep(.0, .30, texture2D(uNoise, vec2(m * .06 - uTime * .16 * uFlow.x, v * .7 + sd * 2.)).b + .62 - uFlow.z * a * 1.25), env = smoothstep(0., .13, a) * pow(1. - a, 1.15) * worn * smoothstep(0., 1.6, vK.w), run = pow(.5 + .5 * sin(m * .62 - uTime * 5.2 * uFlow.x + sd * 20.), 5.);
        float hot = pow(clamp(I, 0., 1.4), .82), light = hot * (.85 + .75 * run + .15 * vM.y) * uTone.x, star = step(.986, texture2D(uNoise, vec2(m * .9 - uTime * .7, v * 3.1 + sd)).r + .30 * run) * uTone.w;
        vec3 c = matter(mix(uTone.y, .98, clamp(hot * .78 + .14 * run, 0., 1.))) * light / (1. + .45 * hot * light) + matter(uTone.y + .06) * cloth + uMatter[6] * star * hot * .5;
        float g = env * vM.x; if (g * (light + cloth) < .003) discard; gl_FragColor = vec4(min(c * g, vec3(.88)), 1.);
      }` }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = ring ? 5 : 7; this.mesh.name = ring ? "dragon-ring-silk" : "dragon-veil"; parent.add(this.mesh);
  }
  /** The paintings are packed into one small sheet; `share` takes them from another veil that has them. */
  async load(base: string, upload: ((t: THREE.Texture) => void) | undefined) {
    const [c, g] = canvasOf(1024, 1024), pics = await Promise.all(SILK.map(s => picture(base + s[0])));
    pics.forEach((p, i) => { const [, x, y, w, h] = SILK[i]!; g.drawImage(p, x * p.width, y * p.height, w * p.width, h * p.height, 0, i * 256 + 8, 1024, 240); }); this.silk.value = sheet(c); upload?.(this.silk.value);
    if (this.e.strip) { const p = await picture(base + this.e.strip), [d, k] = canvasOf(2048, 1152); k.drawImage(p, 0, 0, 2048, 1152); this.strip.value = sheet(d); upload?.(this.strip.value); } else this.strip.value = this.silk.value;
  }
  share(from: ElementVeil) { this.silk.value = from.silk.value; this.strip.value = from.strip.value; }
  begin() { this.n = 0; }
  add(o: VeilPose) {
    const i = this.n++, [a, b, c, d] = this.rows as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    a.setXYZW(i, o.line, o.d, o.scale, o.seed); b.setXYZW(i, o.from, o.to, o.gain, o.dust); c.setXYZW(i, o.sway.x, o.sway.y, o.sway.z, o.swell); d.setXYZW(i, o.surge, o.kin ? 1 : 0, 0, 0);
  }
  /** The streams of the ring: middle, width against the plan's 7 m, strength, how high. */
  turn(at: THREE.Vector3, wide: number, gain: number, lift: number) { if (gain <= .004) return; const i = this.n++; this.rows[0]!.setXYZW(i, at.x, at.y, at.z, wide); this.rows[1]!.setXYZW(i, 0, 0, gain, 0); this.rows[2]!.setXYZW(i, lift, 0, 0, 0); this.rows[3]!.setXYZW(i, 0, 0, 0, 0); }
  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const r of this.rows) r.needsUpdate = true; }
}
