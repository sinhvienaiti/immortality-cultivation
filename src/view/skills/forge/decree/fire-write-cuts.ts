// Source: captures/tu-tien/fire-write-r5/r5-src/fire-write-cuts.ts sha256 132f16076eb8 @25/12/2026 (adapted for the game field and clock).
/** The four blows of Hoa Tu Quyet as light (round 2, 25/12/2026): behind the edge of the sword stands a curved blade of white-gold fire, a thick lens in the slanted plane of the blow. It comes
 * down out of the sky, goes through the stone along the stroke and leaves it again; three torn, redder after-images follow it. Built after the cuts of Tram Huyet Nguyet (blood-moon2-cuts.ts). */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { clamp } from "../light-skill-kit";
import { BLOWS, edgeAt, pace, plane, strokes } from "./fire-write-ink";
import { LONG } from "./fire-write-sword";

const LAYERS = 4, A = 84, R = 14;
export class Slashes {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly u;
  constructor(parent: THREE.Object3D, t: Tone, order: number) {
    const P: number[] = [], N: number[] = [], K: number[] = [], C: number[] = [], ix: number[] = [], p = new THREE.Vector3(), q = new THREE.Vector3(), T = new THREE.Vector3(), I = new THREE.Vector3(), B = new THREE.Vector3(), n = new THREE.Vector3(), at = new THREE.Vector3();
    BLOWS.forEach((b, i) => {
      const long = strokes[i]!.long, from = -b.lead, whole = b.lead + long + b.past;
      for (let l = 0; l < LAYERS; l++) {
        const first = P.length / 3;
        for (let a = 0; a <= A; a++) {
          const s = a / A, u = from + whole * s;
          edgeAt(i, u, p); edgeAt(i, u + 0.4, q); edgeAt(i, u - 0.4, T); T.subVectors(q, T).normalize();
          // Inwards from the edge: up the plane of the blow, square to its way.
          I.copy(plane[i]!).addScaledVector(T, -plane[i]!.dot(T)).normalize(); B.crossVectors(T, I);
          const w = b.wide * (1 - 0.16 * l) * Math.max(0, Math.sin(Math.PI * s ** b.belly)) ** 0.8, thick = (l ? 0.05 : 0.085) * w;
          for (let r = 0; r <= R; r++) {
            const o = (r / R) * Math.PI * 2, v = (1 - Math.cos(o)) / 2, bulge = Math.sin(o) * (1 - v) ** 0.35;
            // The after-images stand off it, up its plane and to its back.
            at.copy(p).addScaledVector(I, v * w + 0.42 * l * Math.sin(Math.PI * s)).addScaledVector(B, bulge * thick - 0.34 * l * Math.sin(Math.PI * s)).addScaledVector(T, -0.55 * v * w);
            n.copy(B).multiplyScalar(Math.sin(o)).addScaledVector(I, -Math.cos(o) * 0.35).normalize();
            P.push(at.x, at.y, at.z); N.push(n.x, n.y, n.z); K.push(u, v, w, s); C.push(i, l);
            if (a < A && r < R) { const k = first + a * (R + 1) + r; ix.push(k, k + 1, k + R + 1, k + 1, k + R + 2, k + R + 1); }
          }
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("aK", new THREE.Float32BufferAttribute(K, 4)); g.setAttribute("aC", new THREE.Float32BufferAttribute(C, 2)); g.setIndex(ix);
    // uHow: how far the edge has come (m), eaten 0…1, gain, seed
    this.u = { uNoise: t.grain, uTime: t.time, uHow: { value: BLOWS.map(() => new THREE.Vector4(-99, 0, 0, 0)) }, uWay: { value: BLOWS.map((b, i) => new THREE.Vector2(-b.lead, b.lead + strokes[i]!.long + b.past)) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u,
      vertexShader: /* glsl */ `
        uniform vec4 uHow[4]; attribute vec4 aK; attribute vec2 aC; varying vec4 vK, vH; varying vec3 vW, vN; varying float vL;
        void main() { vK=aK; vL=aC.y; vH=uHow[int(aC.x+.5)]; vN=normal; vec3 p=position; vW=p; gl_Position=vH.z<.01?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uNoise; uniform float uTime; varying vec4 vK, vH; varying vec3 vW, vN; varying float vL;
        void main() {
          float u=vK.x, v=vK.y, d=v*vK.z, l=vL, head=vH.x-l*2.6, back=head-u; if(back<0.) discard;
          float away=vH.y*(9.+4.*l), a=texture2D(uNoise,vec2((u+away)*.022+vH.w+l*.31,d*.17+l*.23)).r, b=texture2D(uNoise,vec2((u+away*1.4)*.060+l*.17,d*.52+vH.w)).r, c=texture2D(uNoise,vec2((u+away)*.19,d*1.5+l),.2).r, n=.42*a+.36*b+.22*c;
          // It is torn from its tail and from its back; the edge goes last.
          float late=vH.y*(1.15+.35*l)+.45*vH.y*(1.-vK.w)+.9*vH.y*smoothstep(.86,1.,vK.w), torn=smoothstep(late-.06,late+.10,n*1.05+.30*(1.-v)-.05), comb=smoothstep(.42,.60,n+.10*(1.-v)), tip=smoothstep(0.,1.2,back)*smoothstep(0.,.05,vK.w)*smoothstep(1.,.94,vK.w);
          float face=abs(dot(normalize(vN),normalize(cameraPosition-vW))), body=.55+.75*(1.-face)*(1.-face), old=clamp(vH.y*1.6,0.,1.); vec3 col;
          if(l<.5){
            float edge=exp(-d*3.0), lip=exp(-d*1.05), stone=exp(-abs(vW.y-.12)*3.2);
            col=mix(vec3(6.6,5.0,2.4),vec3(2.4,.62,.05),old)*edge+mix(vec3(2.5,1.30,.20),vec3(1.2,.19,.010),old)*lip*(.12+1.15*comb)+mix(vec3(1.30,.36,.022),vec3(.62,.070,.004),old)*comb*comb*smoothstep(1.02,.30,v)+vec3(5.4,3.6,1.2)*stone*(1.-old);
          } else col=(vec3(1.5,.36,.028)*exp(-d*1.7)*(.25+.9*comb)+vec3(.62,.080,.005)*exp(-d*.42)*comb*comb)*smoothstep(1.,.55,v)*(1.05-.2*l);
          gl_FragColor=vec4(col*body*torn*tip*vH.z,1.);
        }`,
    }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "fire-write-slashes"; parent.add(this.mesh);
  }
  /** All of them at tick `f`. */
  show(f: number, seed: number) {
    let any = false;
    BLOWS.forEach((b, i) => {
      const how = this.u.uHow.value[i]!, rest = f - b.cut - b.takes, stays = i === 3 ? 4 : 2, eaten = clamp((rest - stays) / (i === 3 ? 17 : i === 2 ? 14 : 11));
      if (f < b.cut || eaten >= 1) { how.set(-99, 0, 0, 0); return; }
      any = true;
      const long = strokes[i]!.long;
      how.set(-b.lead + (b.lead + long + b.past) * pace((f - b.cut) / b.takes) + 9 * clamp(rest / 3), eaten, 1 - 0.55 * eaten, (seed * 0.37 + i * 0.29) % 1);
    });
    this.mesh.visible = any;
  }
  hide() { this.mesh.visible = false; }
}

const S = 22, V = 8;
/** What the steel sweeps over within the last tick or two of a blow: one sheet from the middle of the blade to its point, combed along its way. It stands for the blur of the sword. */
export class Sweep {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly at = new THREE.BufferAttribute(new Float32Array((S + 1) * (V + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly u;
  private readonly h = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  constructor(parent: THREE.Object3D, t: Tone, order: number) {
    const g = new THREE.BufferGeometry(), K: number[] = [], ix: number[] = [];
    for (let a = 0; a <= S; a++) for (let b = 0; b <= V; b++) { K.push(a / S, b / V); if (a < S && b < V) { const k = a * (V + 1) + b; ix.push(k, k + 1, k + V + 1, k + 1, k + V + 2, k + V + 1); } }
    g.setAttribute("position", this.at); g.setAttribute("aK", new THREE.Float32BufferAttribute(K, 2)); g.setIndex(ix);
    this.u = { uNoise: t.grain, uK: { value: new THREE.Vector2() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u,
      vertexShader: "attribute vec2 aK; varying vec2 vK; void main() { vK=aK; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }",
      fragmentShader: /* glsl */ `
        uniform sampler2D uNoise; uniform vec2 uK; varying vec2 vK; // gain, seed
        void main() {
          float k=vK.x, v=vK.y, n=texture2D(uNoise,vec2(k*.10+uK.y,v*1.7)).r, m=texture2D(uNoise,vec2(k*.22,v*5.+uK.y)).g, comb=.35+1.1*smoothstep(.36,.62,.6*n+.4*m);
          float a=k*k*comb*smoothstep(0.,.35,v)*smoothstep(1.02,.93,v); gl_FragColor=vec4(mix(vec3(.85,.17,.012),vec3(2.3,1.25,.42),k*k*smoothstep(.25,.95,v))*a*uK.x,1.);
        }`,
    }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "fire-write-sweep"; parent.add(this.mesh);
  }
  /** From tick `f0` to `f1`, the sword as `pose` lays it. */
  show(f0: number, f1: number, gain: number, seed: number, pose: (f: number, hilt: THREE.Vector3, dir: THREE.Vector3) => void) {
    this.mesh.visible = gain > 0.01 && f1 > f0 + 0.05;
    if (!this.mesh.visible) return;
    const { at, h, d } = this;
    for (let a = 0, n = 0; a <= S; a++) { pose(f0 + ((f1 - f0) * a) / S, h, d); for (let b = 0; b <= V; b++, n++) { const l = LONG * (0.3 + 0.7 * (b / V)); at.setXYZ(n, h.x + d.x * l, h.y + d.y * l, h.z + d.z * l); } }
    at.needsUpdate = true;
    this.u.uK.value.set(gain, seed % 1);
  }
}
