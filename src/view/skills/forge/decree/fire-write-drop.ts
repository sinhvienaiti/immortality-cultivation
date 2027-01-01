// Source: captures/tu-tien/fire-write-r5/r5-src/fire-write-drop.ts sha256 ad9b43b47863 @25/12/2026 (adapted for the game field and clock).
/** Hoa Tu Quyet, film (25/12/2026): the drop of fire that gathers at the point of the sword and falls as the first dot, and the ash that comes down
 * like black snow when the character has burnt out. */
import * as THREE from "three";
import { volumeNoise } from "../../volume-noise";
import { BLAZE } from "./fire-sword-ramp";
import { hash } from "../light-skill-kit";

const N3 = "precision highp sampler3D; uniform sampler3D grain; vec4 n3(vec3 p) { return textureLod(grain,p,0.); }";
/** A heavy drop of melt: round below, drawn out to a neck above. */
export class InkDrop {
  readonly mesh;
  private readonly u = { grain: { value: volumeNoise() }, uT: { value: 0 }, uAt: { value: new THREE.Vector3() }, uR: { value: 1 }, uNeck: { value: 1 }, uHeat: { value: 1 } };
  constructor(parent: THREE.Object3D) {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 40),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: /* glsl */ `
          ${N3}
          uniform float uT, uR, uNeck; uniform vec3 uAt; varying vec3 vN, vW, vL;
          vec3 shape(vec3 s) { float up=max(s.y,0.); vec3 p=vec3(s.x*mix(1.,pow(1.-up*.985,1.15),step(.0001,up)),s.y<0.?s.y:up*(1.+uNeck),s.z*mix(1.,pow(1.-up*.985,1.15),step(.0001,up)));
            p*=1.+.20*(n3(vec3(s*.16+vec3(0.,uT*.22,0.))).g-.5)*(1.-.6*up); return p; }
          void main() {
            vec3 s=normalize(position), a=normalize(cross(s,vec3(.31,.2,.93))), b=cross(s,a), p=shape(s), q=shape(normalize(s+a*.05)), r=shape(normalize(s+b*.05));
            vN=normalize(cross(q-p,r-p)); if(dot(vN,s)<0.) vN=-vN; vL=p; vW=uAt+p*uR; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
          }`,
        fragmentShader: /* glsl */ `
          ${N3}
          uniform float uT, uHeat; varying vec3 vN, vW, vL;
          ${BLAZE}
          void main() {
            vec3 v=normalize(cameraPosition-vW); float f=max(0.,dot(normalize(vN),v));
            vec4 a=n3(vL*vec3(.21,.12,.21)+vec3(0.,uT*.26,.1)), b=n3(vL*vec3(.55,.30,.55)+.25*(a.rgb-.5)+vec3(.2,uT*.42,0.));
            float skin=smoothstep(.47,.60,.6*a.g+.4*b.g), h=.40+.42*f*f+1.05*(a.r-.5)+.6*(b.r-.5)-.50*skin*(1.-.45*f)+.16*smoothstep(.2,-1.,vL.y);
            gl_FragColor=vec4(fire(h*uHeat),1.);
          }`,
      }),
    );
    this.mesh.name = "fire-write-drop";
    this.mesh.frustumCulled = this.mesh.visible = false;
    parent.add(this.mesh);
  }
  set(at: THREE.Vector3, r: number, neck: number, t: number, heat: number) {
    this.mesh.visible = r > 0.01;
    this.u.uAt.value.copy(at); this.u.uR.value = r; this.u.uNeck.value = neck; this.u.uT.value = t; this.u.uHeat.value = heat;
  }
}

/** Flakes of burnt fire that sink over the whole court, tumbling; black, their edges still alive for a while. */
export class BlackSnow {
  readonly mesh;
  private readonly u = { uT: { value: 0 }, uFade: { value: 0 }, uGlow: { value: 1 } };
  constructor(parent: THREE.Object3D, n: number) {
    const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4), b = new Float32Array(n * 4);
    // A torn flake: an uneven fan, folded a little.
    const p: number[] = [];
    for (let i = 0; i < 7; i++) {
      const at = (k: number) => { const w = (k % 7) / 7 * Math.PI * 2, r = 0.55 + 0.6 * hash((k % 7) * 3.7 + 2); return [Math.cos(w) * r, 0.22 * Math.sin(w * 2), Math.sin(w) * r * 0.75]; };
      p.push(0, 0.12, 0, ...at(i), ...at(i + 1));
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    for (let i = 0; i < n; i++) {
      const h = (k: number) => hash(i * 3.13 + k * 1.71);
      a.set([-19 + 38 * h(0), 3 + 25 * h(1), -17 + 25 * h(2), 0.06 + 0.24 * h(3) ** 3], i * 4);
      b.set([1.7 + 2.2 * h(4), h(5) * 6.28, 0.6 + 2.4 * h(6), h(7)], i * 4);
    }
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4));
    g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4));
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 iA, iB; uniform float uT; varying float vE, vK, vL, vY;
        void main() {
          float y=iA.y-iB.x*uT, e=length(position.xz); vec3 c=vec3(iA.x+.9*sin(uT*iB.z*.8+iB.y),max(y,.06),iA.z+.6*cos(uT*iB.z*.6+iB.y*2.));
          float w=y>.06?uT*iB.z*1.6+iB.y:iB.y, k=y>.06?1.:.12, s=sin(w*k+.4), o=cos(w*k+.4), q=sin(iB.y), r=cos(iB.y); vec3 p=position; p.yz=vec2(o*p.y-s*p.z,s*p.y+o*p.z); p.xz=vec2(r*p.x-q*p.z,q*p.x+r*p.z);
          vE=e; vK=iB.w; vL=abs(o); vY=c.y; gl_Position=projectionMatrix*viewMatrix*vec4(c+p*iA.w,1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFade, uGlow; varying float vE, vK, vL, vY;
        void main() {
          vec3 c=vec3(.070,.062,.060)*(.18+1.5*vL*vL)+vec3(.05,.013,.003)*exp(-vY*.35)*uGlow; c+=vec3(1.5,.24,.015)*step(.72,vK)*smoothstep(.55,.95,vE)*uGlow;
          gl_FragColor=vec4(c,uFade*.92);
        }`,
    }));
    this.mesh.name = "fire-write-ash";
    this.mesh.renderOrder = 6;
    this.mesh.frustumCulled = this.mesh.visible = false;
    parent.add(this.mesh);
  }
  set(t: number, fade: number, glow: number) {
    this.mesh.visible = fade > 0.01;
    this.u.uT.value = t; this.u.uFade.value = fade; this.u.uGlow.value = glow;
  }
}
