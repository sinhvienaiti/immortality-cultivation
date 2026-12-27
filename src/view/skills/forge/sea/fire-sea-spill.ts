// Source: captures/tu-tien/fire-sea-r10/r10-src/fire-sea-spill.ts sha256 78d7978f5113 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** What the eruption leaves on the court (round 10, 24/12/2026): the melt that runs over the lip of the hole. It goes outwards only, in uneven lobes that
 * follow the joints; the raised slabs stand out of it like islands; it slows down, grows a black skin and stays where it lies until the court shuts and it
 * sinks away. One sheet, a hand high, with real thickness at its edge. */
import * as THREE from "three";
import { volumeNoise } from "../../volume-noise";
import { crackMap, CRACKS } from "./fire-sea-court";
import { HEAT } from "./fire-sea-sun";
import { clamp, ease } from "../light-skill-kit";

const shape = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D grain; uniform sampler2D crack; uniform vec3 uFoot; uniform vec2 uVent, uHero; uniform float uK, uFar, uSink;
  vec4 n3(vec3 p) { return textureLod(grain,p,0.); }
  /** Metres inside its edge at p (from the hole): a ragged pool round the lip and a few streams, each with its own width and reach, that bend on their way. */
  float inside(vec2 p) {
    float r=length(p); vec2 w=p/max(r,.05); float bend=1.5*(n3(vec3(p*.055,.83)).b-.5)*smoothstep(3.,9.,r); w=vec2(w.x-w.y*bend,w.y+w.x*bend); w/=length(w);
    float joint=textureLod(crack,.5+(p+uVent)/${CRACKS.toFixed(1)},0.).r, a=n3(vec3(w*.74+.31,.19)).r, b=n3(vec3(w*.33+.12,.55)).b, rough=n3(vec3(p*.17,.37)).r-.5;
    float pool=.62*uFar+1.5*(b-.4), stream=(smoothstep(.50,.66,a)*(.55+1.5*smoothstep(.35,.62,b)))*uFar;
    return pool+stream-r+mix(1.25,.7,smoothstep(5.,9.,r))*(joint-.5)+1.5*rough-4.*smoothstep(2.9,1.6,length(p+uVent-uHero));
  }
  float high(float e,vec2 p) { float x=clamp(e/.9,0.,1.); return (.12+.40*sqrt(x*(2.-x)))*(.65+.8*n3(vec3(p*.11,.7+uK*.08)).g); }
`;
export class FireSpill {
  private readonly u = {
    grain: { value: volumeNoise() },
    crack: { value: crackMap() },
    uFoot: { value: new THREE.Vector3() },
    uVent: { value: new THREE.Vector2() },
    uHero: { value: new THREE.Vector2() },
    /** Seconds since it broke out; how far it has run (m, times the form of the lobe); 0…1 it has sunk away; its heat. */
    uK: { value: 0 },
    uFar: { value: 0 },
    uSink: { value: 0 },
    uHot: { value: 1 },
  };
  private readonly mesh;
  constructor(parent: THREE.Object3D) {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 25, 130, 108).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: /* glsl */ `
          ${shape}
          varying vec2 vP; varying vec3 vW; varying float vUp;
          void main() {
            vec2 p=position.xz; float e=inside(p); vUp=high(max(e,.05),p); vP=p; // cut by the pixel, not by the mesh
            vW=vec3(uFoot.x+uVent.x+p.x,.03+vUp-.75*uSink,uFoot.z+uVent.y+p.y); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);
          }`,
        fragmentShader: /* glsl */ `
          ${shape}
          uniform float uHot; varying vec2 vP; varying vec3 vW; varying float vUp;
          ${HEAT}
          void main() {
            float r=length(vP), e=inside(vP); if(e<0. || vW.y<.03 || r<2.3+2.6*n3(vec3(vP*.13,.11)).r+.7*(n3(vec3(vP*.5,.77)).g-.5)) discard; vec2 w=vP/max(r,.05);
            // It runs outwards, slower and slower, drawn into threads along its way: two copies of the grain take turns.
            float run=2.6*exp(-uK*.70), a1=fract(uK*.55), a2=fract(uK*.55+.5), m=abs(2.*a1-1.); vec2 q1=w*(7.+.42*r-a1*run), q2=w*(7.+.42*r-a2*run);
            vec4 A=mix(n3(vec3(q1*.105,.21)),n3(vec3(q2*.105,.63)),m), B=mix(n3(vec3(q1*.33+.2*(A.rg-.5),.47)),n3(vec3(q2*.33+.2*(A.rg-.5),.91)),m), C=n3(vec3(vP*.80+.25*(B.rb-.5),.33+uK*.03));
            // A hot channel in the middle of every stream, dark levees at its sides, a glowing toe while it still moves.
            float s=.16, dx=inside(vP+vec2(s,0.))-e, dy=inside(vP+vec2(0.,s))-e; vec2 out1=-vec2(dx,dy)/max(length(vec2(dx,dy)),1e-3); float front=clamp(dot(out1,w),0.,1.);
            float wide=smoothstep(.15,1.5,e), young=exp(-max(0.,uK-.55-.07*r)*1.15), moving=exp(-max(0.,uK-.9)*1.3);
            float raft=smoothstep(.44,.58,.50*A.g+.34*B.g+.16*C.r+.10*(1.-wide)+.20*(1.-young)+.10*(1.-uHot)-.05*smoothstep(4.,9.,r));
            float h=.24+.60*uHot*(.30+.70*young)*(.45+.55*wide)+.80*(A.r-.5)+.62*(B.r-.5)+.34*(C.r-.5)+.36*smoothstep(.50,.88,B.a)*uHot*(.35+.65*young)+.30*front*exp(-e*2.2)*moving-raft*(.34+.42*(1.-young));
            // Its own relief: a rounded edge, ropes across the flow.
            float up0=high(e,vP)+.10*B.g*uHot+.07*C.g; vec2 g=vec2(high(e+dx,vP)-high(e,vP),high(e+dy,vP)-high(e,vP))/s; vec3 n=normalize(vec3(-g.x-1.6*(B.g-.5)*w.x-.9*(C.g-.5),1.,-g.y-1.6*(B.g-.5)*w.y-.9*(C.b-.5)));
            vec3 v=normalize(cameraPosition-vW); float key=max(0.,dot(n,normalize(vec3(-.45,.75,.35)))), side=1.-max(0.,dot(n,v));
            vec3 rock=vec3(.024,.019,.020)*(.30+1.3*C.g)*(.25+1.5*key*key)+vec3(.05,.075,.13)*pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.4,.8,-.4)))),10.)*.55;
            h-=.22*side*(1.-young); h*=.94+.1*up0;
            gl_FragColor=vec4(mix(rock,fire(h),smoothstep(.13,.42,h)),1.);
          }`,
      }),
    );
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.name = "fire-spill";
    parent.add(this.mesh);
  }
  hide() {
    this.mesh.visible = false;
  }
  /** `k` seconds since it broke out; `sink` 0…1 as the court shuts. */
  show(foot: THREE.Vector3, vent: THREE.Vector2, hero: THREE.Vector3, k: number, sink: number) {
    const { u } = this;
    this.mesh.visible = k > 0.18 && sink < 1;
    if (!this.mesh.visible) return;
    u.uFoot.value.copy(foot);
    u.uVent.value.copy(vent);
    u.uHero.value.set(hero.x - foot.x, hero.z - foot.z);
    u.uK.value = k;
    u.uFar.value = 4.2 + 3.6 * (1 - Math.exp(-(k - 0.18) * 1.25));
    u.uHot.value = clamp(1.05 - 0.36 * Math.max(0, k - 0.8)) * (1 - 0.5 * ease(sink));
    u.uSink.value = sink;
  }
}
