// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale4-clouds.ts sha256 b8f601d28d97 (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r4: the cloud. `Heaps`: soft billows (matter of Như Lai r7) with places in metres, set anew every tick by gale4-storm.ts and drawn from far to near.
 * `Sea`: white cloud sea of real billows in clear light all round the court, so that no black ground is seen from above. */
import * as THREE from "three";
import { billows } from "./gale2-clouds";
import { COURT } from "./gale4-plan";
const PRE = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const, U = <T,>(value: T) => ({ value });
export class Heaps {
  readonly mesh; readonly u; private n = 0; private readonly rows: { d: number; v: number[] }[] = []; private readonly a: THREE.InstancedBufferAttribute; private readonly b: THREE.InstancedBufferAttribute; private readonly c: THREE.InstancedBufferAttribute;
  constructor(parent: THREE.Object3D, vol: THREE.IUniform, sun: THREE.Vector3, readonly max: number, order: number) {
    const at = (k: string) => { const x = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); x.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, x); return x; }, base = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", base.getAttribute("position")); g.setIndex(base.index); this.a = at("i0"); this.b = at("i1"); this.c = at("i2"); g.instanceCount = 0; for (let i = 0; i < max; i++) this.rows.push({ d: 0, v: new Array(12).fill(0) });
    this.u = { uVol: vol, uHeap: U(billows()), uSunD: U(sun), uT: U(0), uGold: U(.5) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, depthTest: false, uniforms: this.u, vertexShader: /* glsl */ `uniform vec3 uSunD; attribute vec4 i0, i1, i2; varying vec2 vF; varying vec4 vK, vL; varying vec3 vS;
        /* i0 place, radius · i1 seeds, how much of it · i2 gold in it, torn 0…1, turned, long */
        void main() { vec4 v = viewMatrix * vec4(i0.xyz, 1.); vec2 q = position.xy * vec2(1.35, .92); vF = q; float c = cos(i2.z), s = sin(i2.z); q.x *= i2.w; v.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * i0.w; vec3 l = mat3(viewMatrix) * uSunD; vec2 lp = vec2(l.x * c + l.y * s, l.y * c - l.x * s); vS = vec3(normalize(lp + 1e-4) * length(lp), l.z); vK = i1; vL = i2; gl_Position = i1.w > .004 ? projectionMatrix * v : vec4(2., 2., 2., 1.); }`,
      fragmentShader: /* glsl */ `precision highp sampler3D; uniform sampler3D uVol, uHeap; uniform float uT, uGold; varying vec2 vF; varying vec4 vK, vL; varying vec3 vS;
        float D(vec2 p, float fine) { float r = length(p * vec2(.76, 1.10)); if (r > 1.) return 0.; vec3 q = vec3(p * .30 + vK.xy * 7., vK.z * 5. + uT * .010); vec3 h = textureLod(uHeap, q, 0.).rgb; float w = textureLod(uVol, q * 1.6 + vec3(uT * .006, 0., 0.), 0.).r, n = h.r * .52 + h.g * .26 + w * .30; if (fine > .5) { vec3 k = textureLod(uHeap, q * 3.3 + .2, 0.).rgb; n -= (1. - k.g) * .10 + (1. - k.b) * .07 + vL.y * .34 * smoothstep(.30, .62, w); } return max(0., n - .33 - r * r * r * .80 - vL.y * .10); }
        void main() { float d = D(vF, 1.) - (1. - vK.w) * .30; if (d < .004) discard; float a = 1. - exp(-d * 13.); vec2 s = vS.xy; float o = D(vF + s * .12, 1.) + 1.6 * D(vF + s * .30, 0.), l = exp(-o * 3.0), back = smoothstep(.2, -.9, vS.z); vec3 c = mix(vec3(.47, .60, .77), vec3(1.05, 1.03, .985), l * (.82 + .18 * vF.y)) + vec3(1.0, .64, .24) * uGold * (l * (1. - a) * .9 * back + .30 * exp(-abs(o - .53) * 2.6)); c += vec3(1.5, .92, .34) * vL.x * (.35 + .9 * (1. - a) + .5 * l * l); a *= smoothstep(0., .35, vK.w); gl_FragColor = vec4(c * a, a); }` }));
    this.mesh.material.forceSinglePass = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(p: THREE.Vector3, r: number, seed: number, k: number, d: number, gold = 0, torn = 0, turned = 0, long = 1) { if (this.n >= this.max || k < .005) return; const o = this.rows[this.n++]!, v = o.v, h = (j: number) => { const x = Math.sin(seed * 127.1 + j * 3.7) * 43758.5453; return x - Math.floor(x); }; o.d = d; v[0] = p.x; v[1] = p.y; v[2] = p.z; v[3] = r; v[4] = h(1); v[5] = h(2); v[6] = h(3); v[7] = k; v[8] = gold; v[9] = torn; v[10] = turned; v[11] = long; }
  end(t: number) { const n = this.n, r = this.rows; for (let i = 1; i < n; i++) { const x = r[i]!; let j = i - 1; while (j >= 0 && r[j]!.d < x.d) { r[j + 1] = r[j]!; j--; } r[j + 1] = x; } for (let i = 0; i < n; i++) { const v = r[i]!.v;
      this.a.setXYZW(i, v[0]!, v[1]!, v[2]!, v[3]!);
      this.b.setXYZW(i, v[4]!, v[5]!, v[6]!, v[7]!);
      this.c.setXYZW(i, v[8]!, v[9]!, v[10]!, v[11]!);
    }
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; this.u.uT.value = t; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; }
}
/** Cloud sea on the ground outside the court. Some eight hundred of the same soft billows as in the ring, each with its own shadow on the ones below it, are heaped up once and looked at from above; every tick only that picture is laid out, turned slowly, with the shade of its shore on the paving. */
const SEA = { w: 96, d: 67, x: 0, z: COURT.z - 6.5, px: 3072, py: 2144 } as const;
export class Sea {
  readonly mesh; readonly u; private made = false; private readonly shot = new THREE.WebGLRenderTarget(SEA.px, SEA.py, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, anisotropy: 4 });
  constructor(parent: THREE.Object3D, private readonly vol: THREE.IUniform, private readonly sun: THREE.Vector3) {
    this.u = { uSea: U(this.shot.texture), uVol: vol, uSunD: U(sun), uT: U(0), uK: U(0), uGold: U(0), uSpin: U(0) };
    const g = new THREE.PlaneGeometry(190, 130).rotateX(-Math.PI / 2); this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10, uniforms: this.u, vertexShader: `varying vec2 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = position.xz + vec2(0., ${COURT.z.toFixed(1)}); /* the skill's own metres, not the world's */ gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `precision highp sampler3D; uniform sampler2D uSea; uniform sampler3D uVol; uniform vec3 uSunD; uniform float uT, uK, uGold, uSpin; varying vec2 vP;
        vec4 sea(vec2 p) { return texture2D(uSea, (p - vec2(${SEA.x.toFixed(1)}, ${SEA.z.toFixed(1)})) / vec2(${SEA.w.toFixed(1)}, -${SEA.d.toFixed(1)}) + .5); }
        void main() { vec2 e = abs(vP - vec2(0., ${COURT.z.toFixed(1)})) - vec2(${COURT.w.toFixed(1)}, ${COURT.d.toFixed(1)}); if (max(e.x, e.y) < -7.) discard; vec2 q = vP - vec2(0., ${COURT.z.toFixed(1)}); float c0 = cos(uSpin), s0 = sin(uSpin); q = vec2(q.x * c0 - q.y * s0, q.x * s0 + q.y * c0) + vec2(0., ${COURT.z.toFixed(1)});
          vec3 w = textureLod(uVol, vec3(vP * .012, uT * .05), 0.).rgb; q += (w.xy - .5) * 1.5; vec4 m = sea(q); float under = sea(q + uSunD.xz * 1.7).a, a = m.a; vec3 c = m.rgb * 1.6; float l = dot(m.rgb, vec3(.33)) * 1.6 / max(a, .05); c *= .93 + .16 * smoothstep(.35, .65, w.z); c += vec3(.50, .30, .10) * uGold * smoothstep(.72, 1.05, l) * a;
          float out_ = length(max(e, 0.)) + min(max(e.x, e.y), 0.), low = smoothstep(-.9, .7, out_ + (w.z - .5) * 3.4) * (1. - a); // under the billows lies haze, never bare ground
          c += mix(vec3(.50, .61, .76), vec3(.66, .75, .86), w.x) * low; a += low; float shade = under * .42 * (1. - a); gl_FragColor = vec4(c, a + shade) * uK; }` }));
    this.mesh.position.set(0, .06, COURT.z); this.mesh.frustumCulled = false; this.mesh.renderOrder = .4; this.mesh.visible = false; this.mesh.name = "gale4-sea"; this.mesh.onBeforeRender = r => this.bake(r); parent.add(this.mesh);
  }
  bake(r: THREE.WebGLRenderer) {
    if (this.made) return; this.made = true; const scene = new THREE.Scene(), heap = new Heaps(scene, this.vol, this.sun, 1900, 1), cam = new THREE.OrthographicCamera(-SEA.w / 2, SEA.w / 2, SEA.d / 2, -SEA.d / 2, 1, 200), h = (k: number) => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }, p = new THREE.Vector3(); let order = 1e5, k = 0;
    cam.up.set(0, 0, -1); cam.position.set(SEA.x, 90, SEA.z); cam.lookAt(SEA.x, 0, SEA.z); cam.updateMatrixWorld(); const mat = heap.mesh.material; // i2.x here: how high it lies, 0…1; below 0 it is the shadow of a billow
    mat.fragmentShader = mat.fragmentShader.replace("c += vec3(1.5, .92, .34) * vL.x * (.35 + .9 * (1. - a) + .5 * l * l);", "if (vL.x < 0.) { c = vec3(.35, .46, .63); a = min(1., d * 3.2) * .56; } else c *= mix(vec3(.68, .78, .91), vec3(1.05, 1.04, 1.02), vL.x);").replace("gl_FragColor = vec4(c * a, a);", "gl_FragColor = vec4(c * a / 1.6, a);");
    const out = (x: number, z: number) => { const ex = Math.abs(x) - COURT.w, ez = Math.abs(z - COURT.z) - COURT.d; return Math.hypot(Math.max(ex, 0), Math.max(ez, 0)) + Math.min(Math.max(ex, ez), 0); };
    const put = (x: number, z: number, R: number, high: number) => { const s = k++ * 1.37 + 5, turn = (h(s) - .5) * 1.1; heap.put(p.set(x - this.sun.x * R * .42, 0, z - this.sun.z * R * .42), R * 1.03, s, 1, order--, -1, 0, turn); heap.put(p.set(x, 0, z), R, s, 1, order--, high, 0, turn); };
    // from the bottom up: broad banks, heaps on them, small heads on the heaps; low and small along the shore
    const layer = (step: number, r0: number, r1: number, high0: number, high1: number, edge: number, some: number) => { const at: [number, number, number][] = []; for (let z = SEA.z - SEA.d / 2 - 4; z < SEA.z + SEA.d / 2 + 4; z += step) for (let x = -SEA.w / 2 - 4; x < SEA.w / 2 + 4; x += step) { const i = at.length * 3.1 + step * 91 + x * .37, X = x + (h(i) - .5) * step * 1.3, Z = z + (h(i + 1) - .5) * step * 1.3; if (out(X, Z) > edge && h(i + 2) < some) at.push([X, Z, h(i + 3)]); }
      at.sort((a, b) => h(a[0] * 3.3 + a[1]) - h(b[0] * 3.3 + b[1])); for (const [x, z, n] of at) { const near = Math.min(1, Math.max(0, out(x, z) - edge) / 9); put(x, z, (r0 + (r1 - r0) * n) * (.62 + .38 * near), high0 + (high1 - high0) * h(x + z * 7.7)); } };
    layer(5.2, 6.0, 8.5, .0, .35, .1, 1); layer(4.6, 4.2, 6.2, .30, .70, -.4, .85); layer(4.4, 2.6, 4.6, .60, 1, -.2, .62); heap.end(0); heap.mesh.visible = true;
    const old = r.getRenderTarget(), auto = r.autoClear, tone = r.toneMapping, clear = r.getClearColor(new THREE.Color()).clone(), alpha = r.getClearAlpha(); r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.setRenderTarget(this.shot); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); r.setClearColor(clear, alpha); r.setRenderTarget(old); r.autoClear = auto; r.toneMapping = tone; heap.mesh.geometry.dispose(); mat.dispose(); (globalThis as unknown as { seaHeaps: number }).seaHeaps = k;
  }
}
