import { cloudPixels } from "../grain";
import { forMatch } from "../../../match-resources";
// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale2-clouds.ts sha256 cbfda833fb29 (26/12/2026, approved r6).
// Source: Như Lai r7, Banks & billows. Orbit the eye in two layers.
import * as THREE from "three";
const QUAD = "varying vec2 at; void main() { at = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }", U = <T,>(value: T) => ({ value });
/** Billows: rounded heaps at three sizes (R 4, G 9, B 19 to a tile), 1 in the heart of a heap; made once. */
let heaps: THREE.Data3DTexture | null = null;
export function billows() { if (heaps) return forMatch(heaps); const S = 72, d = cloudPixels();
  const t = new THREE.Data3DTexture(d, S, S, S); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return forMatch(heaps = t); }
const inst = (n: number, base: THREE.BufferGeometry, a: Float32Array, b: Float32Array) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", base.getAttribute("position")); g.setIndex(base.index); g.setAttribute("i0", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("i1", new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n; return g; };
const ADD = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const h1 = (k: number) => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
/** Banks of white cloud round the court: they stand below its rim, open where the eye comes, are thrown outwards by the blow and close again. */
export class Banks {
  readonly mesh; readonly u;
  constructor(parent: THREE.Object3D, vol: { value: THREE.Data3DTexture }, sun: THREE.Vector3, place: readonly (readonly [number, number, number, number])[], order: number) {
    const n = place.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4); place.forEach((p, i) => { a.set(p, i * 4); b.set([h1(i * 7.3), h1(i * 1.9 + 5), h1(i * 9.1), h1(i * 3.3)], i * 4); });
    this.u = { uVol: vol, uHeap: U(billows()), uSunD: U(sun), uT: U(0), uK: U(0), uSpin:U(0),uGold: U(.5), uBlow: U(0), uDim: U(1) };
    this.mesh = new THREE.Mesh(inst(n, new THREE.PlaneGeometry(2, 2), a, b), new THREE.ShaderMaterial({ ...ADD, depthTest:false, uniforms: this.u, vertexShader: /* glsl */ `uniform float uT, uK, uBlow,uSpin; uniform vec3 uSunD; attribute vec4 i0, i1; varying vec2 vF; varying vec4 vK; varying vec3 vS; void main() { float angle=i0.x+uSpin; vec3 p=vec3(cos(angle)*i0.z,i0.y,sin(angle)*i0.z*.61); p.xz *= 1. + .55 * uBlow; p.z+= -5.+i0.y*.42; p.y += sin(uT * .35 + i1.x * 6.28) * .7 + 2.4 * uBlow * i1.y; vec3 e = p - cameraPosition; float near = length(e), R = i0.w * (1. + .25 * uBlow); e = normalize(e); p += (e - vec3(0., e.y, 0.)) * 9. * smoothstep(34., 8., near); near = length(p - cameraPosition);
        vec4 v = viewMatrix * vec4(p, 1.); v.xy += position.xy * R * vec2(1.35, .82); vF = position.xy * vec2(1.35, .82); vec3 s = mat3(viewMatrix) * uSunD; vS = vec3(normalize(s.xy + 1e-4) * length(s.xy), s.z); vK = vec4(i1.xyz, uK * smoothstep(R * .35 + 3., R * 1.0 + 11., near)); gl_Position = projectionMatrix * v; }`,
      fragmentShader: /* glsl */ `precision highp sampler3D; uniform sampler3D uVol, uHeap; uniform float uT, uGold, uDim; varying vec2 vF; varying vec4 vK; varying vec3 vS;
      float D(vec2 p, float fine) { float r = length(p * vec2(.72, 1.18 - .30 * step(p.y, 0.))); if (r > 1.) return 0.; vec3 q = vec3(p * .30 + vK.xy * 7., vK.z * 5. + uT * .008); vec3 h = textureLod(uHeap, q, 0.).rgb; float n = h.r * .52 + h.g * .26 + textureLod(uVol, q * 1.6 + vec3(uT * .006, 0., 0.), 0.).r * .30; if (fine > .5) { vec3 k = textureLod(uHeap, q * 3.3 + .2, 0.).rgb; n -= (1. - k.g) * .10 + (1. - k.b) * .07; } return max(0., n - .33 - r * r * r * .50); }
      void main() { if (vK.w < .01) discard; float d = D(vF, 1.); if (d < .004) discard; float a = 1. - exp(-d * 13.); vec2 s = vS.xy; float o = D(vF + s * .10, 1.) + 1.4 * D(vF + s * .26, 0.) + 1.8 * D(vF + s * .52, 0.), l = exp(-o * 2.6), back = smoothstep(.2, -.9, vS.z); vec3 c = mix(vec3(.28,.45,.68), vec3(1.02, 1.0, .955), l * (.80 + .2 * vF.y)) + vec3(1.0, .62, .22) * uGold * (l * (1. - a) * 1.1 * back + .52 * exp(-abs(o-.53)*2.6) + .32*smoothstep(.24,-.52,vF.y)); a *= vK.w*(1.-smoothstep(.60,.812,abs(vF.y)))*(1.-smoothstep(1.07,1.34,abs(vF.x))); gl_FragColor = vec4(c * a * uDim * mix(vec3(.93, .97, 1.04), vec3(1.), smoothstep(.6, 1., uDim)), a); }` }));
    this.mesh.material.forceSinglePass=true;this.mesh.frustumCulled = false; this.mesh.renderOrder = order; parent.add(this.mesh);
  }
}
