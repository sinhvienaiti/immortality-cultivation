import { backstage } from "../../../backstage";
import { forMatch } from "../../../match-resources";
// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale2-hands.ts sha256 6d1688203616 (26/12/2026, approved r6).
// Source: Như Lai r6. Bake three articulated states once and interpolate per instance.
import { gameImages } from "../../../game-assets";
import { Form, pose, type Pose } from "./gale2-form";
import { volumeNoise } from "../space/element-gather-kit";
import * as THREE from "three";
export const NOISE_GLSL = /* glsl */ `uniform sampler2D uGrain; float n1(vec2 p) { return textureLod(uGrain, p / 64., 0.).r; } float fb(vec2 p) { return n1(p) * .54 + n1(p * 2.13 + 7.7) * .29 + n1(p * 4.37 + 3.1) * .17; }`;
let grain: THREE.DataTexture | null = null;
/** Smooth noise that repeats after 64 cells. */
export function grainMap() {
  if (grain) return forMatch(grain); const S = 512, C = 64, d = new Uint8Array(S * S), r = Float32Array.from({ length: C * C }, (_, i) => { const s = Math.sin(i * 78.233 + 1.3) * 43758.5453; return s - Math.floor(s); }), s = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x * C / S, v = y * C / S, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j), at = (p: number, q: number) => r[((q + C) % C) * C + ((p + C) % C)]!; d[y * S + x] = 255 * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b); }
  grain = new THREE.DataTexture(d, S, S, THREE.RedFormat); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.minFilter = grain.magFilter = THREE.LinearFilter; grain.needsUpdate = true; return forMatch(grain);
}
/** Half width of the outline map, in lengths of the hand. */
export const SPAN = 1.0;
export interface HandForm { geo: THREE.BufferGeometry; outline: THREE.DataTexture; lines: THREE.Texture; script: THREE.Texture; silk: THREE.Texture }
/** Middle of the palm at the origin, finger tips at z -0.5, palm down; heel at z +0.4. */
export async function handForm(base: string): Promise<HandForm> {
  const hand=new Form(1);
  await hand.load(base+"../models/sutra-palm/hand");
  await backstage.turn();
  const src=hand.front.geometry, n=src.attributes.position!.count;
  const vec=new THREE.Vector3(), sum=new THREE.Vector3(), geo=new THREE.BufferGeometry();
  const bake=(name:string, state:Pose)=>{
    pose(hand,()=>state); hand.settle();
    const P=new Float32Array(3*n);
    for(let i=0;i<n;i++){
      const x=src.attributes.position!.getX(i),y=src.attributes.position!.getY(i),z=src.attributes.position!.getZ(i);
      sum.setScalar(0); let w=0;
      for(let j=0;j<4;j++){
        const k=src.attributes.aW!.getComponent(i,j);
        if(!k) continue;
        const bone=hand.bones[src.attributes.aI!.getComponent(i,j)]!;
        sum.addScaledVector(hand.point(bone.name,x,y,z,vec),k); w+=k;
      }
      sum.divideScalar(w||1);
      P.set([sum.x/5.15,(sum.y+.44)/5.15,(1.23-sum.z)/5.15],i*3);
    }
    geo.setAttribute(name,new THREE.BufferAttribute(P,3));return P;
  };
  bake("cupped",{curl:[8,13,8],fan:.42,thumb:[14,13],wrist:[0,0],lift:18});
  await backstage.turn();
  bake("openHand",{curl:[-21,-2,3],fan:1.12,thumb:[0,6],wrist:[0,0],lift:26});
  await backstage.turn();
  const P=bake("position",{curl:[-15,-10,1],fan:1.08,thumb:[2,5],wrist:[0,0],lift:37});
  const tri:number[]=[];
  for(let i=0;i<src.index!.count;i+=3){
    const a=src.index!.getX(i),b=src.index!.getX(i+1),c=src.index!.getX(i+2);
    if(Math.min(P[3*a+2]!,P[3*b+2]!,P[3*c+2]!)<.57)tri.push(a,c,b);
  }
  geo.setIndex(tri);geo.computeVertexNormals();geo.setAttribute("rest",src.attributes.position!);geo.setAttribute("cavity",src.attributes.aN!);
  for(const name of ["cupped","openHand"]){
    const g=new THREE.BufferGeometry().setIndex(geo.index).setAttribute("position",geo.attributes[name]!);
    g.computeVertexNormals();geo.setAttribute(name+"N",g.attributes.normal!);
  }
  await backstage.turn();
  const idx=tri,m=idx.length/3;
  // The outline: filled, then the distance to its edge from both sides.
  const S = 512, on = new Uint8Array(S * S), px = (v: number) => (v / SPAN * .5 + .5) * S;
  for(let i=0;i<m*3;i+=3){
    const a=idx[i]!*3,b=idx[i+1]!*3,c=idx[i+2]!*3;
    const x0=px(P[a]!),y0=px(P[a+2]!),x1=px(P[b]!),y1=px(P[b+2]!),x2=px(P[c]!),y2=px(P[c+2]!);
    const det=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0); if(Math.abs(det)<1e-6)continue;
    for(let y=Math.ceil(Math.min(y0,y1,y2));y<=Math.max(y0,y1,y2);y++)
      for(let x=Math.ceil(Math.min(x0,x1,x2));x<=Math.max(x0,x1,x2);x++){
        const u=((x-x0)*(y2-y0)-(y-y0)*(x2-x0))/det,v=((y-y0)*(x1-x0)-(x-x0)*(y1-y0))/det;
        if(u>=0&&v>=0&&u+v<=1&&y<.741*S)on[y*S+x]=1;
      }
  }
  for (let k = 0; k < 2; k++) { const o = on.slice(); for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const i = y * S + x; if (!o[i] && (o[i - 1]! & o[i + 1]! || o[i - S]! & o[i + S]!)) on[i] = 1; } }
  const far = (inside: number) => { const D = new Float32Array(S * S).fill(1e4), w = Math.SQRT2; for (let i = 0; i < S * S; i++) if (on[i] === inside) D[i] = 0; for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { const i = y * S + x; D[i] = Math.min(D[i]!, D[i - 1]! + 1, D[i - S]! + 1, D[i - S - 1]! + w, D[i - S + 1]! + w); } for (let y = S - 2; y > 0; y--) for (let x = S - 2; x > 0; x--) { const i = y * S + x; D[i] = Math.min(D[i]!, D[i + 1]! + 1, D[i + S]! + 1, D[i + S + 1]! + w, D[i + S - 1]! + w); } return D; };
  await backstage.turn();
  const O = far(1);
  await backstage.turn();
  const I = far(0), q = new Uint16Array(S * S); for (let i = 0; i < S * S; i++) q[i] = THREE.DataUtils.toHalfFloat(Math.min(2, O[i]! - I[i]!) === 2 ? O[i]! / S * 2 * SPAN : (O[i]! - I[i]!) / S * 2 * SPAN);
  const outline = new THREE.DataTexture(q, S, S, THREE.RedFormat, THREE.HalfFloatType); outline.minFilter = outline.magFilter = THREE.LinearFilter; outline.needsUpdate = true; const load=(file:string)=>gameImages.loadAsync(base+file);
  const [script,silk]=await Promise.all([load("../models/sutra-palm-r7/script.png"),load("silk-wind/flipbook/silk-wind-v4.8x4-256x144.png")]);
  await backstage.turn();
  return { geo, outline, lines:hand.lines(false),script,silk };
}
export const HANDS = 10;
const VERT = /* glsl */ `attribute vec4 iK, iS; uniform float uTime; varying vec3 vP, vN, vW; varying vec4 vK, vS; invariant gl_Position;
  attribute vec3 openHand, cupped, openHandN, cuppedN, rest; attribute vec4 cavity;
  varying vec4 vRest;
  void main() {
    float h=iK.z, k=h*(1.-smoothstep(.24,.72,h)), a=h-k;
    vec3 p=mix(position,openHand,a)+k*(cupped-position);
    vec3 n=mix(normal,openHandN,a)+k*(cuppedN-normal);
    p.x*=iS.y;n.x*=iS.y;vRest=vec4(rest,cavity.w);
    vP = position; vK = iK; vS = iS; vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * n); gl_Position = projectionMatrix * viewMatrix * w; }`;
const LIB = NOISE_GLSL + /* glsl */ `varying vec3 vP, vN, vW; varying vec4 vK, vS; uniform float uTime;
  /** What is there of it: iK.x torn loose 0…1, iK.y gone over into wind 0…1; the heel is always torn cloud. */
  float there(out float edge) { vec2 q = vec2(vP.x * 9. + vS.x * 3.7, vP.z * 3.1 - uTime * 2.2 + vS.x); float n = fb(q), heel = (1.-smoothstep(.38,.56,vP.z+(n-.5)*.19)), k = mix(-.2, 1.25, vK.x) - (vP.z + .5) * .25; float a = min(heel, smoothstep(0., .22, k - n)); float g = vK.y * 1.5 - .25 + (vP.z + .5) * .22 * vK.y; edge = vK.y > .001 ? smoothstep(.22, .0, abs(n - g)) : 0.; return a * smoothstep(-.10, .06, n - g); }`;
export class Hands {
  readonly mesh: THREE.InstancedMesh; readonly depth: THREE.InstancedMesh; readonly k: THREE.InstancedBufferAttribute; readonly s: THREE.InstancedBufferAttribute; readonly u: Record<string, THREE.IUniform>; private n = 0;
  constructor(parent: THREE.Object3D, form: HandForm, time: THREE.IUniform, sun: THREE.Vector3) {
    const g = form.geo; this.k = new THREE.InstancedBufferAttribute(new Float32Array(HANDS * 4), 4); this.s = new THREE.InstancedBufferAttribute(new Float32Array(HANDS * 4), 4); g.setAttribute("iK", this.k); g.setAttribute("iS", this.s);
    this.u = { uTime: time, uLines:{value:form.lines}, uScript:{value:form.script}, uSilk:{value:form.silk}, uVol:{value:volumeNoise()}, tShape:{value:form.outline}, uGrain: { value: grainMap() }, uSun: { value: sun }, uGrey: { value: 0 } };
    const deep = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: LIB + "void main() { float e; if (there(e) < .42) discard; gl_FragColor = vec4(0.); }", side: THREE.DoubleSide, colorWrite: false, transparent: true });
    const skin = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, side: THREE.DoubleSide, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, fragmentShader: LIB + /* glsl */ `uniform vec3 uSun; uniform float uGrey;
      precision highp sampler3D;
      varying vec4 vRest;
      uniform sampler3D uVol;
      uniform sampler2D uLines,uScript,uSilk,tShape;
      vec4 vol(vec3 p){ return textureLod(uVol,p,0.); }
      float silk(vec2 p,float tile){
        vec2 uv=(vec2(mod(tile,8.),3.-floor(tile/8.))+clamp(p,.01,.99))/vec2(8.,4.);
        return texture2D(uSilk,uv).a;
      }
      void main() { float e, a = there(e); if (a < .01) discard; vec3 v = normalize(cameraPosition - vW), n = normalize(vN); float nv = abs(dot(n, v)); if (dot(n, v) < 0.) n = -n;
        if (uGrey > .5) { gl_FragColor = vec4(vec3(.12 + .5 * max(dot(n, uSun), 0.)), 1.); return; }
        // r6 amber palette and cavity response. Estimate optical depth from the
        // posed outline instead of summing overlapping hands in a screen buffer.
        vec3 R=vRest.xyz, uSunV=uSun;
        float uT=uTime, uSide=0., body=0., uHeat=.64+.32*vK.w, uTear=-1.28;
        float d=-texture2D(tShape,.5+vP.xz*.5).r;
        float fres=clamp(1.-nv,0.,1.), inner=1.-smoothstep(.002,.048,d);
        float th=clamp(9.*d,0.,.92), line=max(1.-smoothstep(.001,.009,d),smoothstep(.54,.82,fres));
vec4 nz = vol(R * (body > .5 ? .16 : .11)), n2 = vol(R * (body > .5 ? .9 : .55) + .3), n3 = vol(R * (body > .5 ? 5.3 : 2.9)); float sun = .5 + .5 * dot(n, uSunV), dusty = smoothstep(.60, .84, n3.g * .55 + n3.a * .5) , cav = vRest.w;
        vec3 gold = vec3(1.55, .80, .20), white = vec3(3.6, 2.75, 1.45);
        // the hand: amber seen through, light in its root, edges that burn here and sleep there
          vec4 fr = vol(vec3(R.xy * .42, R.z * .07 - uT * .02)); float z = R.z + 1.15 * (fr.r - .5) + .65 * (n2.r - .5) + .45 * (n3.g - .5), root = exp(-max(0., z + 1.15) * 1.7), deep = 1. - exp(-th * .95), lam = clamp(dot(n, uSunV) * .55 + .45, 0., 1.), top = clamp(dot(n, normalize(vec3(-.35, .80, .48))), 0., 1.);
          float un = smoothstep(.36, .66, vol(R * .21 + vec3(0., 0., uT * .04)).r), flow = smoothstep(.35, .75, n2.r + .25 * nz.g); float form = lam * lam * .62 + pow(top, 1.6) * .55; vec3 k = mix(vec3(.036, .0125, .0032), vec3(.56, .215, .032), form * (.40 + .7 * flow)) * mix(1.15, .40, smoothstep(.10, .75, deep));
          vec2 lu = vec2((R.x + 3.) / 6., (R.z + 2.) / 6.2); float ln = textureLod(uLines, lu, 0.).r, l2 = textureLod(uLines, lu + vec2(.0045, .0075), 0.).r, see = mix(.38, 1., uSide); k *= 1. - .80 * ln * see; k += vec3(1.25, .66, .17) * max(0., l2 - ln) * see * (.35 + .9 * lam);
          k += vec3(1.05, .55, .13) * root * (.25 + .75 * flow) * (.10 + .75 * uHeat); k += vec3(1.05, .47, .10) * (pow(fres, 1.7) * .46 + inner * .55) * (.25 + 1.0 * lam) * (.35 + .8 * un); k *= 1. - .78 * smoothstep(.03, .6, -cav); k += vec3(1.5, .80, .22) * smoothstep(.08, .55, cav) * (.08 + .34 * lam); k += gold * dusty * (.08 + .5 * inner + .5 * fres * fres) * (.6 + .8 * sun);
          k*=vec3(.74,.69,.65); float edge = line * (.19 + 1.32 * un * (.25 + .95 * sun * sun)) + pow(fres, 7.) * .35 * un; k += white * edge * (.72 + .40 * uHeat) * smoothstep(-.1, .9, z - uTear * step(-8.4, uTear) - 9. * step(uTear, -8.4) + 10. * step(uTear, -8.4));
          
        float cut=z-uTear;
        k+=vec3(1.45,.82,.24)*(1.-smoothstep(.0,.68,cut))*(.42+flow*.48);
        a*=smoothstep(-.23,.65,cut);
        // Script is confined to the hollow. Twist the painted silk from heel to fingertips.
        vec2 q=vec2(R.x,R.z-.03); float rad=length(q), az=atan(q.y,q.x);
        float phase=fract((az+uT*.74+vS.x)*.159155)*12.;
        float id=mod(floor(phase)+floor(vS.x),32.);
        vec2 cell=vec2(fract(phase),(rad-.49)/.30);
        float mark=texture2D(uScript,(vec2(mod(id,8.),3.-floor(id/8.))+clamp(cell,.01,.99))/vec2(8.,4.)).r;
        float band=1.-smoothstep(.006,.019,abs(abs(rad-.64)-.196));
        k+=vec3(1.4,.91,.38)*(mark*step(.0,cell.y)*step(cell.y,1.)+.40*band)*(.64+.27*flow);
        k+=vec3(.025,.122,.098)*smoothstep(.45,.84,n2.g)*deep;
        float tx=clamp((R.z+1.6)/5.65,0.,1.);
        float frame=mod(uT*19.+vS.x,32.), w=.0;
        for(int i=0;i<2;i++){
          float angle=tx*7.5-uT*3.6+float(i)*3.14159+vS.x;
          vec2 uv=vec2(tx,.5+(R.x-.75*sin(angle))*.45);
          w+=mix(silk(uv,floor(frame)),silk(uv,mod(floor(frame)+1.,32.)),fract(frame))*(.6+.4*cos(angle));
        }
        k+=vec3(1.45,1.21,.83)*w+vec3(1.,.55,.17)*(.038*flow+.4*e+.18*vK.w);
        float alpha=a*(.926+.053*line);
        gl_FragColor=vec4(k*alpha,alpha); }` });
    deep.forceSinglePass=skin.forceSinglePass=true;
    this.depth = new THREE.InstancedMesh(g, deep, HANDS); this.mesh = new THREE.InstancedMesh(g, skin, HANDS); this.depth.instanceMatrix = this.mesh.instanceMatrix; this.depth.renderOrder = 6.9; this.mesh.renderOrder = 7; for (const m of [this.depth, this.mesh]) { m.frustumCulled = false; m.visible = false; parent.add(m); } this.mesh.name = "many-hands";
  }
  begin() { this.n = 0; }
  put(m: THREE.Matrix4, born: number, gone: number, bend: number, heat: number, seed: number, left: boolean) { if (this.n >= HANDS) return; this.mesh.setMatrixAt(this.n, m); this.k.setXYZW(this.n, born, gone, bend, heat); this.s.setXYZW(this.n, seed, left ? -1 : 1, 0, 0); this.n++; }
  end() { for (const m of [this.depth, this.mesh]) { m.count = this.n; m.visible = this.n > 0; } this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = this.s.needsUpdate = true; }
  hide() { this.depth.visible = this.mesh.visible = false; }
}
