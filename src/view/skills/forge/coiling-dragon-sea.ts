import { forMatch } from "../../match-resources";
// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon-sea.ts sha256 85cc26cc00fc @24/12/2026
/** The blast, the burning court, the breath and the gathering of the coiling dragon: the volumes of the fire lab (fire-sea-body.ts, copied
 * 23/12/2026) with the element's own seven colours instead of fire's. The noise and the map of the broken court serve the other layers too. */
import * as THREE from "three";
import { beat, clamp, ease, fade, hash } from "./light-skill-kit";

export const REACH = 14;
/** The wall of fire: how far it has rolled (m) `age` seconds after the blow. */
export const front = (age: number) => REACH * (1 - (1 - clamp(age / 1.08)) ** 2.15);
/** Fire that bursts up out of the cracks, at uneven moments: second, height, life, place from the blow. */
export const VENTS = [
  [1.5, 9.8, 0.95, -7, -0.4],
  [1.82, 7, 0.8, 5.8, 3.2],
  [2.58, 11.6, 1.05, 3.4, -1.2],
  [3.12, 7.6, 0.85, -9, 3.4],
  [3.5, 9, 0.95, 9.4, -3],
  [4.36, 13.4, 1.15, -3, 1.3],
  [4.72, 6.8, 0.8, 6.4, -6.4],
  [5.75, 6.4, 0.85, -5.2, -4.4],
] as const;
/** Metres the map of the crust covers; the flames stand on the same seams. */
export const CRUST = 34;

// Local to this lab. Same periodic Perlin / Worley packing as element-gather-kit.
/** 64³ tileable: R smooth fbm, G billows (1 on the bumps, 0 in the creases), B fine billows, A ridged threads. Built once. */
let grain3: THREE.Data3DTexture | null = null;
export function volumeNoise(): THREE.Data3DTexture {
  if (grain3) return forMatch(grain3);
  const S = 64,
    px = new Uint8Array(S ** 3 * 4),
    perm = new Uint8Array(512);
  {
    let s = 977;
    const a = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      const j = s % (i + 1);
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    for (let i = 0; i < 512; i++) perm[i] = a[i & 255]!;
  }
  const h3 = (x: number, y: number, z: number, n: number) =>
    perm[perm[perm[((x % n) + n) % n]! + (((y % n) + n) % n)]! + (((z % n) + n) % n)]!;
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10),
    mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const grad = (h: number, x: number, y: number, z: number) => {
    const g = h & 15,
      u = g < 8 ? x : y,
      v = g < 4 ? y : g === 12 || g === 14 ? x : z;
    return (g & 1 ? -u : u) + (g & 2 ? -v : v);
  };
  const perlin = (x: number, y: number, z: number, n: number) => {
    const X = Math.floor(x),
      Y = Math.floor(y),
      Z = Math.floor(z),
      a = x - X,
      b = y - Y,
      c = z - Z,
      u = f(a),
      v = f(b),
      w = f(c),
      g = (i: number, j: number, k: number) => grad(h3(X + i, Y + j, Z + k, n), a - i, b - j, c - k);
    return mix(
      mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 1, 0), g(1, 1, 0), u), v),
      mix(mix(g(0, 0, 1), g(1, 0, 1), u), mix(g(0, 1, 1), g(1, 1, 1), u), v),
      w,
    );
  };
  const seeds = (n: number, k: number) => {
    const p = new Float32Array(n ** 3 * 3);
    for (let i = 0; i < p.length; i++) p[i] = hash(i * 1.37 + k);
    return p;
  };
  const p4 = seeds(4, 3),
    p8 = seeds(8, 71),
    p16 = seeds(16, 191);
  const worley = (x: number, y: number, z: number, n: number, p: Float32Array) => {
    const X = Math.floor(x),
      Y = Math.floor(y),
      Z = Math.floor(z);
    let d = 9;
    for (let k = -1; k < 2; k++)
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const a = (((X + i) % n) + n) % n,
            b = (((Y + j) % n) + n) % n,
            c = (((Z + k) % n) + n) % n,
            q = (a + b * n + c * n * n) * 3,
            dx = X + i + p[q]! - x,
            dy = Y + j + p[q + 1]! - y,
            dz = Z + k + p[q + 2]! - z;
          d = Math.min(d, dx * dx + dy * dy + dz * dz);
        }
    return 1 - Math.min(1, Math.sqrt(d) * 0.98);
  };
  for (let z = 0, o = 0; z < S; z++)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++, o += 4) {
        const u = x / S,
          v = y / S,
          w = z / S,
          a = perlin(u * 4, v * 4, w * 4, 4),
          b = perlin(u * 8, v * 8, w * 8, 8),
          c = perlin(u * 16, v * 16, w * 16, 16);
        const w4 = worley(u * 4, v * 4, w * 4, 4, p4),
          w8 = worley(u * 8, v * 8, w * 8, 8, p8),
          w16 = worley(u * 16, v * 16, w * 16, 16, p16);
        const put = (k: number, q: number) => {
          px[o + k] = Math.max(0, Math.min(255, Math.round(q * 255)));
        };
        put(0, 0.5 + 0.5 * (a + 0.5 * b + 0.25 * c) * 1.05);
        put(1, w4 * 0.68 + w8 * 0.32 + 0.1);
        put(2, w8 * 0.55 + w16 * 0.45 + 0.08);
        put(3, ((1 - Math.abs(a) * 1.7) * 0.5 + (1 - Math.abs(b) * 1.7) * 0.32 + (1 - Math.abs(c) * 1.7) * 0.18) ** 2.2);
      }
  const t = new THREE.Data3DTexture(px, S, S, S);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return forMatch(grain3 = t);
}

/** 64 × 64 blue noise: where each ray takes its first step. Neighbours differ as much as they can, so few steps look smooth. White noise, pushed
 * away from its own blur and ranked again, a few times. Built once. */
let blue2: THREE.DataTexture | null = null;
export function blueNoise(): THREE.DataTexture {
  if (blue2) return forMatch(blue2);
  const S = 64, n = S * S, order = Array.from({ length: n }, (_, i) => i), kernel: number[] = [];
  let a = Float32Array.from({ length: n }, (_, i) => hash(i * 1.618 + 3.1));
  for (let y = -3; y < 4; y++) for (let x = -3; x < 4; x++) kernel.push(Math.exp(-(x * x + y * y) / 3.4));
  const sum = kernel.reduce((v, k) => v + k, 0);
  for (let pass = 0; pass < 9; pass++) {
    const b = new Float32Array(n);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let v = 0, k = 0;
      for (let j = -3; j < 4; j++) for (let i = -3; i < 4; i++) v += kernel[k++]! * a[((y + j + S) % S) * S + ((x + i + S) % S)]!;
      b[y * S + x] = a[y * S + x]! - v / sum;
    }
    order.sort((p, q) => b[p]! - b[q]!); a = new Float32Array(n); order.forEach((p, rank) => { a[p] = (rank + .5) / n; });
  }
  const t = new THREE.DataTexture(Uint8Array.from(a, v => v * 255.99), S, S, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  return forMatch(blue2 = t);
}

/** The broken court, from above. R nearness to a rift between two great plates, G to a crack in the crust, B slow noise,
 * A one shade per plate. Built once at load. */
let crust2: THREE.DataTexture | null = null;
export function crustMap(): THREE.DataTexture {
  if (crust2) return forMatch(crust2);
  const S = 340,
    px = new Uint8Array(S * S * 4);
  const cell = (x: number, y: number, k: number) => hash(x * 12.9898 + y * 78.233 + k * 37.719);
  const value = (x: number, y: number, k: number) => {
    const X = Math.floor(x),
      Y = Math.floor(y),
      u = ease(x - X),
      v = ease(y - Y),
      a = cell(X, Y, k),
      b = cell(X + 1, Y, k),
      c = cell(X, Y + 1, k),
      d = cell(X + 1, Y + 1, k);
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
  };
  const near = [0, 0, 0];
  const plate = (x: number, y: number, k: number) => {
    const X = Math.floor(x),
      Y = Math.floor(y);
    let a = 9,
      b = 9,
      id = 0;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const u = X + i + 0.08 + 0.84 * cell(X + i, Y + j, k) - x,
          v = Y + j + 0.08 + 0.84 * cell(X + i, Y + j, k + 1) - y,
          d = Math.hypot(u, v);
        if (d < a) {
          b = a;
          a = d;
          id = cell(X + i, Y + j, k + 2);
        } else if (d < b) b = d;
      }
    near[0] = b - a;
    near[1] = id;
  };
  for (let y = 0, o = 0; y < S; y++)
    for (let x = 0; x < S; x++, o += 4) {
      const u = (x / S) * CRUST,
        v = (y / S) * CRUST,
        a = u + 2.1 * (value(u / 3.1, v / 3.1, 5) - 0.5) + 0.7 * (value(u / 0.9, v / 0.9, 9) - 0.5),
        b = v + 2.1 * (value(u / 3.1, v / 3.1, 6) - 0.5) + 0.7 * (value(u / 0.9, v / 0.9, 10) - 0.5);
      plate(a / 5.3, b / 5.3, 1);
      const rift = near[0]! * 5.3,
        id = near[1]!;
      plate(a / 1.7, b / 1.7, 21);
      const crack = near[0]! * 1.7;
      px[o] = 255 * clamp(1 - rift / 2.6);
      px[o + 1] = 255 * clamp(1 - crack / 0.75);
      px[o + 2] = 255 * clamp(0.62 * value(u / 6.3, v / 6.3, 13) + 0.38 * value(u / 2.4, v / 2.4, 14));
      px[o + 3] = 255 * id;
    }
  const t = new THREE.DataTexture(px, S, S);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return forMatch(crust2 = t);
}

/** The seven colours of the element over heat: its smoke, its dark body, … its white heart. */
export const MATTER = /* glsl */ `
  uniform vec3 uMatter[7];
  vec3 matter(float h) {
    vec3 c=mix(uMatter[0],uMatter[1],smoothstep(.06,.30,h));
    c=mix(c,uMatter[2],smoothstep(.27,.50,h));
    c=mix(c,uMatter[3],smoothstep(.46,.68,h));
    c=mix(c,uMatter[4],smoothstep(.64,.86,h));
    c=mix(c,uMatter[5],smoothstep(.83,1.06,h));
    return mix(c,uMatter[6],smoothstep(1.06,1.36,h));
  }`;

const shared = /* glsl */ `
  precision highp sampler3D;
  uniform mat4 projectionMatrix;
  uniform sampler3D grain;
  uniform vec3 origin, halfBox;
  uniform float age, seed, radius, gain, pulse;
  uniform sampler2D crust;
  uniform vec2 turn;
  varying vec3 local;
  float sat(float a) { return clamp(a,0.,1.); }
  float smin(float a,float b,float w) {
    float k=max(0.,w-abs(a-b));
    return min(a,b)-.25*k*k/w;
  }
  ${MATTER}
  vec3 fire(float h) { return matter(h); }
  vec4 noise3(vec3 p) { return textureLod(grain,p+seed,0.); }
  // Flames, pools and columns all read this one map of the broken court.
  vec4 plates(vec2 p) { return textureLod(crust,.5+vec2(turn.x*p.x-turn.y*p.y,turn.y*p.x+turn.x*p.y)/${CRUST.toFixed(1)},0.); }
  float seams(vec4 low) { return smoothstep(.12,.86,low.r); }
  // What burns longest: the rifts near the middle.
  float fuel(vec4 low,float r) { return 1.02-.58*r/${REACH.toFixed(1)}+.34*seams(low)+.55*(low.b-.5); }
`;

// All lengths in metres. A height of fire over the ground (sea, rolling wall, swell, roller), a blast and
// up to three columns, all eaten by the same rising noise. No separate surfaces or alpha cuts at joins.
const sea = /* glsl */ `
  uniform float rise, surge, crest, spread, bed, stepSize, die, tallest;
  uniform vec2 ring, roller, hero;
  uniform vec4 column[3];
  float sampleFire(vec3 p,out vec3 rgb) {
    float r=length(p.xz);
    float dB=1e3, dP=1e3;
    if(surge>.004){
      float capY=rise*8.2;
      dB=length(vec2(r*.89,(p.y-capY)*1.16))-6.2*surge;
      dB=smin(dB,max(r-4.*surge,p.y-capY),1.65)+12.*(1.-surge);
    }
    vec3 wind=p-vec3(.34,.0,-.08)*p.y;
    for(int i=0;i<3;i++){
      vec4 v=column[i];
      if(v.z<=v.w) continue;
      float k=float(i)*2.1;
      vec2 c=wind.xz-v.xy-.09*p.y*vec2(sin(p.y*.9-age*11.+k),cos(p.y*.8-age*10.+k));
      float wide=1.15+.062*v.z+.04*p.y+1.5*smoothstep(v.z-4.5,v.z,p.y)+1.2*(1.-smoothstep(0.,1.8,p.y));
      dP=min(dP,max(length(c)-wide,max(p.y-v.z,v.w-p.y)));
    }
    float far=min((dB-1.9)*.8,(dP-1.2)*.8);
    if(p.y>tallest && far>.0) return max(.18,min(far,(p.y-tallest)*.9));

    vec4 low=plates(p.xz);
    float seam=seams(low), wob=3.6*(low.b-.5);
    float live=smoothstep(die-.12,die+.20,fuel(low,r));
    live*=1.-smoothstep(radius-1.5,radius+.3,r+wob);
    float away=1.-.52*smoothstep(-.1,.95,p.z/max(r,.1)); // lower towards the hero
    float curl=.05*p.y*p.y;
    float w=r+wob-curl*crest-radius+1.5;
    float wall=6.2*crest*away*exp(-w*w*(w>0.?.8:.10));
    float g=r+wob*1.4-ring.x;
    float o=-p.z-.016*p.x*p.x+wob*.55-curl*.7-roller.x;
    float swell=ring.y*exp(-g*g*(g>0.?.42:.16))+roller.y*exp(-o*o*(o>0.?.62:.13));
    float H=wall+live*(bed*(.06+1.40*seam*(.18+1.6*low.b)+.30*(low.b-.5))+swell*(.74+.45*seam));
    H*=smoothstep(1.,2.9,length(p.xz-hero));
    float over=min(far,(p.y-1.8*H-.05)*.72);
    if(over>0.) return max(.16,over);

    // Carried outwards by the blow, curling over the wall and up into soot.
    vec3 q=p;
    q.xz-=vec2(.34,-.08)*p.y;
    float roll=max(crest,surge);
    q.xz*=1.-.15*spread-.12*crest*sin(.98*p.y-age*5.);
    q.x-=age*.5;
    q.y=q.y*(.34+.32*roll)-age*2.35;
    vec4 a=noise3(q*.081);
    vec3 warp=a.rgb-.5;
    vec4 b=noise3(q*.187+warp*.19+vec3(.13,-age*.21,.0));
    vec4 c=noise3(q*.435+.17*(b.rga-.5)+warp*.19-vec3(0.,age*.32,0.));
    float bulge=.54*a.g+.29*b.g+.17*c.b;
    float plume=.47*a.r+.32*b.r+.21*c.r;
    float u=p.y/max(H,.05);
    float dS=.62*H*(1.-u)+2.7*(plume-.5)*min(H,3.4)-.10;
    float dA=-dB+3.1*(1.36*(plume-.49)+.35*(bulge-.53));
    float dC=-dP+(1.3+1.9*smoothstep(3.,9.,p.y))*(plume-.5)+.9*(bulge-.5);
    float depth=max(dS,max(dA,dC));
    float density=smoothstep(-.10,.62,depth);
    if(density<.001) return stepSize;

    // Light escapes through the folds. Convex lobes and upper smoke absorb it.
    float soot=smoothstep(.50,.72,bulge+.12*(b.b-.5));
    float grainy=1.80*(plume-.5)+.46*(c.a-.43);
    float hS=.30+.32*sat(dS/1.2)+grainy+.24*seam*sat(1.1-u)-.24*sat(u-.35)-.50*soot*sat(.3+u*.8);
    hS+=.26*crest*exp(-w*w*.35)*sat(1.1-u)+(.26*sat(ring.y*.4)*exp(-g*g*.5)+.48*sat(roller.y*.3)*exp(-o*o*.36))*sat(1.35-u)-.08*sat(die*.8);
    float hA=.62+.17*min(dA,1.5)+grainy-.47*soot-.30*p.y/(2.6+7.6*surge)+.10*surge;
    float hC=.84+.42*sat(dC*.8)+grainy*.6-.62*smoothstep(3.5,12.,p.y)-.30*soot*smoothstep(2.,6.,p.y);
    float heat=mix(hS,hA,smoothstep(-.35,.35,dA-dS));
    heat=mix(heat,max(hC,heat),smoothstep(-.35,.35,dC-max(dS,dA)));
    rgb=fire(heat);
    return -density;
  }
  void main(){
    vec3 eye=cameraPosition-origin, dir=normalize(local-eye);
    vec3 nearT=(-halfBox-eye)/dir, farT=(halfBox-eye)/dir;
    vec3 lo=min(nearT,farT), hi=max(nearT,farT);
    float t=max(max(lo.x,lo.y),lo.z), end=min(min(hi.x,hi.y),hi.z);
    // A new grain every frame: the steps never line up into contour lines.
    float grit=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*floor(mod(age*60.+.5,64.)),vec2(.06711056,.00583715))));
    t+=stepSize*grit;
    vec4 sum=vec4(0.);
    float first=end;
    for(int i=0;i<40;i++){
      if(t>=end || sum.a>.985) break;
      vec3 p=eye+t*dir;
      p.y+=halfBox.y;
      vec3 rgb;
      float s=sampleFire(p,rgb);
      if(s>0.){ grit=fract(grit+.618034); t+=s*(.78+.22*grit); continue; }
      grit=fract(grit+.618034);
      float ds=stepSize*(.62+.76*grit); // uneven steps: grain, never contour lines
      float a=(1.-sum.a)*(1.-exp(1.75*s*ds));
      a*=mix(.38,1.,max(smoothstep(.05,.8,p.y),.7*max(crest,surge)));
      sum+=vec4(rgb,1.)*a;
      if(sum.a>.10) first=min(first,t);
      t+=ds;
    }
    if(sum.a<.002) discard;
    vec4 clip=projectionMatrix*viewMatrix*vec4(cameraPosition+first*dir,1.);
    gl_FragDepth=.5+.5*clip.z/clip.w;
    gl_FragColor=sum*gain;
  }
`;

// The ground the fire leaves: black plates afloat on a melt that shows in every seam, cooling from the rim.
const melt = /* glsl */ `
  uniform float die;
  uniform vec2 hero;
  uniform vec3 uSlab;
  uniform float uThin; // 0: fire's wide melt, 1: hair-thin seams of light
  uniform vec4 column[3];
  void main(){
    vec2 p=local.xz; float r=length(p);
    if(r>radius+2.) discard;
    vec4 low=plates(p);
    vec4 fine=noise3(vec3(p.x*.21,.2-age*.02,p.y*.21));
    vec4 run=noise3(vec3(p.x*.10+age*.05,age*.09,p.y*.10-age*.035)+.2*(fine.gbr-.5));
    float cover=1.-smoothstep(radius-1.9,radius+.7,r+3.4*(low.b-.5)+1.6*(fine.r-.5));
    cover*=smoothstep(.7,2.5,length(p-hero)+1.2*(fine.b-.5));
    float hot=smoothstep(die-.42,die+.30,fuel(low,r));
    float wear=.16*(fine.g-.5);
    float rift=smoothstep(mix(.70,.90,uThin),mix(.90,.99,uThin),low.r+wear*(1.-.72*uThin)), hair=smoothstep(mix(.62,.86,uThin),mix(.92,.985,uThin),low.g+wear*(1.-.72*uThin));
    float glow=rift*(.60+.70*run.r)+hair*(.38+.42*seams(low))*(.55+.9*run.g)+.24*smoothstep(.35,.75,low.r)*run.r*(1.-uThin)+uThin*(.55*rift+.30*hair)*(.5+run.g);
    for(int i=0;i<3;i++){ vec4 v=column[i]; if(v.z>.0) { vec2 c=p-v.xy; glow+=.85*exp(-dot(c,c)*.26)*(.35+hair+rift); } }
    glow=min(1.05,glow)*hot*(.84+.2*pulse);
    vec3 slab=uSlab*(.35+1.3*fine.r)*(.55+.9*low.a);
    vec3 rgb=mix(slab,fire(glow),smoothstep(.08,.34,glow))+matter(.33)*.24*hot*smoothstep(.10,.75,low.r)*(1.-.4*uThin)+uThin*uMatter[3]*hot*.22*smoothstep(.62,.97,low.r);
    gl_FragColor=vec4(rgb,1.)*(mix(.95,.62,uThin)*cover*gain);
  }
`;

function volume(parent: THREE.Group, shader: string, order: number, matter: { value: THREE.Vector3[] }) {
  const uniforms = {
    uMatter: matter,
    uSlab: { value: new THREE.Vector3() },
    uThin: { value: 0 },
    origin: { value: new THREE.Vector3() },
    halfBox: { value: new THREE.Vector3(1, 1, 1) },
    grain: { value: volumeNoise() },
    age: { value: 0 },
    seed: { value: 0 },
    gain: { value: 0 },
    radius: { value: 1 },
    pulse: { value: 0 },
    rise: { value: 0 },
    surge: { value: 0 },
    crest: { value: 0 },
    spread: { value: 0 },
    bed: { value: 0 },
    die: { value: 0 },
    tallest: { value: 0 },
    stepSize: { value: 0.25 },
    ring: { value: new THREE.Vector2() },
    roller: { value: new THREE.Vector2() },
    column: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    hero: { value: new THREE.Vector2() },
    crust: { value: crustMap() },
    turn: { value: new THREE.Vector2(1, 0) },
    head: { value: new THREE.Vector3() },
    way: { value: new THREE.Vector3(0, 0, 1) },
    reach: { value: 1 },
  };
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(
    new THREE.BoxGeometry(2, 2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      side: THREE.BackSide,
      vertexShader: /* glsl */ `
      uniform vec3 origin,halfBox; varying vec3 local;
      void main(){
        local=position*halfBox;
        gl_Position=projectionMatrix*viewMatrix*vec4(origin+local,1.);
      }`,
      fragmentShader: shared + shader,
    }),
  );
  mesh.renderOrder = order;
  mesh.frustumCulled = mesh.visible = false;
  parent.add(mesh);
  return { mesh, uniforms };
}

/** The rift nearest to (x, z), read from the same map as the shaders. */
function crease(x: number, z: number, turn: THREE.Vector2, out: THREE.Vector2) {
  const map = crustMap().image,
    px = map.data as Uint8Array,
    S = map.width;
  let best = -1e9;
  for (let i = 0; i < 48; i++) {
    const a = i * 2.39996,
      d = 0.36 * Math.sqrt(i),
      u = x + d * Math.sin(a),
      v = z + d * Math.cos(a),
      X = Math.floor((0.5 + (turn.x * u - turn.y * v) / CRUST) * S),
      Y = Math.floor((0.5 + (turn.y * u + turn.x * v) / CRUST) * S),
      g = px[(X + Y * S) * 4]! - d * 14;
    if (g > best) {
      best = g;
      out.set(u, v);
    }
  }
}

export class ElementSea {
  private readonly sea;
  private readonly streams;
  private readonly floor;
  private readonly tail;
  /** Where the columns break out, relative to the blow. */
  readonly spots = VENTS.map(() => new THREE.Vector2());
  constructor(parent: THREE.Group, matter: { value: THREE.Vector3[] }, slab: readonly [number, number, number]) {
    this.sea = volume(parent, sea, 8, matter);
    this.streams = volume(parent, gather, 6, matter);
    this.streams.mesh.material.depthTest = false;
    this.tail = volume(parent, comet, 13, matter);
    this.tail.mesh.material.depthTest = false;
    this.floor = volume(parent, melt, 2, matter);
    this.floor.uniforms.uSlab.value.set(...slab);
    this.floor.mesh.geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.floor.mesh.material.side = THREE.DoubleSide;
    this.floor.mesh.material.forceSinglePass = true;
    this.floor.uniforms.column = this.sea.uniforms.column;
    this.floor.uniforms.turn = this.sea.uniforms.turn;
    this.floor.uniforms.hero = this.sea.uniforms.hero;
  }
  plan(seed: number) {
    const a = hash(seed) * 6.283,
      turn = this.sea.uniforms.turn.value.set(Math.cos(a), Math.sin(a));
    VENTS.forEach((v, i) => crease(v[3], v[4], turn, this.spots[i]!));
  }
  charge(at: THREE.Vector3, t: number, pulse: number, seed: number, gain: number) {
    if (gain <= 0) return;
    const { mesh, uniforms: u } = this.streams;
    const radius = 11.6 * ease(0.35 + t / 0.7) * (1 - 0.74 * ease((t - 1.12) / 0.47));
    u.origin.value.copy(at).setY(1);
    u.halfBox.value.set(radius + 1, 1, radius + 1);
    u.radius.value = radius;
    u.seed.value = hash(seed);
    u.age.value = t;
    u.pulse.value = pulse;
    u.gain.value = gain;
    mesh.visible = true;
  }
  begin() {
    this.sea.mesh.visible = this.streams.mesh.visible = this.floor.mesh.visible = this.tail.mesh.visible = false;
  }
  /** The fire behind the thrown sun, `reach` metres long. */
  drag(head: THREE.Vector3, way: THREE.Vector3, size: number, reach: number, t: number, seed: number, gain: number) {
    if (gain <= 0.004) return;
    const { mesh, uniforms: u } = this.tail,
      pad = size * 1.9;
    u.head.value.copy(head);
    u.way.value.copy(way);
    u.origin.value.copy(head).addScaledVector(way, -0.45 * reach);
    u.halfBox.value.set(Math.abs(way.x) * reach * 0.7 + pad, Math.abs(way.y) * reach * 0.7 + pad, Math.abs(way.z) * reach * 0.7 + pad);
    u.radius.value = size;
    u.reach.value = reach;
    u.age.value = t;
    u.seed.value = hash(seed);
    u.gain.value = gain;
    mesh.visible = true;
  }
  /** `sea` false: only the split, glowing court. `thin` 0…1: lower fire with wider gaps that goes out sooner. */
  erupt(at: THREE.Vector3, hero: THREE.Vector3, t: number, seed: number, sea = true, thin = 0, glow = 1) {
    const { mesh, uniforms: u } = this.sea;
    const radius = front(t),
      surge = ease(t / 0.13) * fade(t, 0.72, 1),
      crest = ease(t / 0.3) * fade(t, 0.98, 0.72),
      die = 1.5 * clamp((t - 4.9 + 2.3 * thin) / (3.2 + 1.9 * thin)) ** 1.25;
    // Rings of heat and one great roller that sets off in front of the hero and crosses the court.
    const a = clamp((t - 1.2) / 1.75),
      b = clamp((t - 2.75) / 1.95),
      ringH = 3 * Math.sin(Math.PI * a) ** 0.8,
      rollH = 6.6 * ease(b / 0.16) * fade(b, 0.72, 0.28);
    u.ring.value.set(1 + 14.5 * a, ringH);
    u.roller.value.set(-8.5 + 23.5 * b * (0.72 + 0.28 * b), rollH);
    let high = 0;
    for (const c of u.column.value) c.set(0, 0, 0, 0);
    for (let i = 0; i < VENTS.length; i++) {
      const v = VENTS[i]!,
        tall = v[1],
        k = (t - v[0]) / v[2];
      if (k <= 0 || k >= 1) continue;
      const top = tall * (1 - (1 - clamp(k / 0.3)) ** 3) * (1 + 0.16 * k),
        foot = tall * 1.2 * clamp((k - 0.46) / 0.54) ** 1.5;
      u.column.value[i % 3]!.set(this.spots[i]!.x, this.spots[i]!.y, top, foot);
      if (top > foot) high = Math.max(high, top);
    }
    const bed = (1 - .5 * thin) * 2.3 * ease(t / 0.6) * fade(t, 5.4, 3.1) + 0.35 * Math.sin(t * 2.1) * ease(t - 1);
    const tallest = 1.8 * (6.2 * crest + 1.2 * Math.max(ringH, rollH) + bed * 1.8);
    const height = Math.max(3.4, 17 * surge + 1, tallest, high + 1.7);
    const width = Math.max(radius + 1.4 + 1.6 * crest, 9.6 * surge);
    u.halfBox.value.set(width, height / 2, width);
    u.origin.value.copy(at).setY(height / 2 + 0.035);
    u.hero.value.set(hero.x - at.x, hero.z - at.z);
    u.radius.value = radius;
    u.gain.value = 1;
    u.seed.value = hash(seed);
    u.age.value = t;
    u.rise.value = 1 - (1 - clamp(t / 0.72)) ** 2.6;
    u.surge.value = surge;
    u.crest.value = crest;
    u.spread.value = ease(t / 0.72);
    u.bed.value = bed;
    u.die.value = die;
    u.tallest.value = tallest;
    u.stepSize.value = 0.18 + 0.13 * Math.max(crest, surge) + 0.03 * ease(rollH / 4);
    mesh.visible = sea && t < 8.2;
    const { mesh: floor, uniforms: f } = this.floor;
    f.origin.value.copy(at).setY(0.05);
    f.halfBox.value.set(radius + 2, 1, radius + 2);
    f.radius.value = radius;
    f.age.value = t;
    f.seed.value = hash(seed);
    f.pulse.value = Math.sin(t * 2.6) * 0.5 + 0.5;
    f.die.value = 1.8 * clamp((t - 5.9) / 2.8);
    f.gain.value = glow * ease(t / 0.12) * fade(t, 7.75, 0.95); f.uThin.value = sea ? 0 : 1; if (!sea) for (const c of u.column.value) c.set(0, 0, 0, 0);
    floor.visible = f.gain.value > 0;
  }
}

// The thrown sun drags its own fire: a twisting body that is gold at the head, red further back, then soot.
const comet = /* glsl */ `
  uniform vec3 head, way;
  uniform float reach;
  void main() {
    vec3 eye=cameraPosition-origin, dir=normalize(local-eye);
    vec3 nearT=(-halfBox-eye)/dir, farT=(halfBox-eye)/dir;
    vec3 lo=min(nearT,farT), hi=max(nearT,farT);
    float t=max(max(lo.x,lo.y),lo.z), end=min(min(hi.x,hi.y),hi.z);
    float grit=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*floor(mod(age*60.+.5,64.)),vec2(.06711056,.00583715))));
    float stride=(end-t)/26.;
    t+=stride*grit;
    vec3 side=normalize(cross(way,vec3(0.,1.,.01))), up=cross(side,way);
    vec4 acc=vec4(0.);
    for(int i=0;i<26;i++){
      vec3 p=origin+eye+t*dir-head;
      t+=stride;
      float s=-dot(p,way), u=s/reach;
      if(u<-.35 || u>1.25) continue;
      vec2 c=vec2(dot(p,side),dot(p,up));
      float a=s*.62-age*15., co=cos(a), si=sin(a);
      c=mat2(co,si,-si,co)*(c+.5*sat(u)*vec2(sin(s*.8-age*13.),cos(s*.7-age*11.)));
      float wide=radius*(1.16-.62*u)*smoothstep(-.33,.0,u);
      vec4 n=noise3(vec3(c*.16,s*.055-age*1.15));
      vec4 m=noise3(vec3(c*.38,s*.12-age*2.1)+.2*(n.rgb-.5));
      float plume=.6*n.r+.4*m.r;
      // Three strands wound round one another.
      float strand=mix(.6,.5+.5*cos(3.*atan(c.y,c.x)+4.*(n.g-.5)),smoothstep(.05,.45,u));
      float d=wide*(.62+.50*strand)-length(c)+3.4*(plume-.5)*(.45+sat(u));
      float den=smoothstep(-.1,.8,d)*(1.-smoothstep(.7,1.2,u));
      if(den<.002) continue;
      float heat=.86-.66*sat(u)+1.7*(plume-.5)+.22*sat(d)+.16*(strand-.5)-.30*smoothstep(.5,.7,m.g)*sat(.3+u);
      float al=(1.-acc.a)*(1.-exp(-1.5*den*stride));
      acc+=al*vec4(fire(heat),1.);
      if(acc.a>.985) break;
    }
    gl_FragColor=acc*gain;
  }
`;

// Fire dragged in over the stones to the foot of the rising sun: a ragged low whirl, drawn out along the pull. Three hot fronts run inwards along them, one with each swell.
const gather = /* glsl */ `
  void main() {
    vec3 eye=cameraPosition-origin, dir=normalize(local-eye);
    vec3 start=eye+dir*((halfBox.y-eye.y)/dir.y);
    vec4 acc=vec4(0.);
    for(int i=0;i<10;i++){
      vec3 p=start+dir*((float(i)+.5)*halfBox.y*-.2/dir.y);
      float y=p.y+halfBox.y, r=length(p.xz);
      if(r>radius+1.) continue;
      // Drawn in along a tightening curve, one whirl of fire over the stones, without arms.
      float wind=1.5*log(r+.7)+age*1.9;
      vec2 axis=mat2(cos(wind),sin(wind),-sin(wind),cos(wind))*p.xz/max(.02,r);
      vec2 q=axis*(.7*r+age*6.2);
      vec4 n=noise3(vec3(q*.089,y*.18-age*.39));
      vec4 fine=noise3(vec3(q*.29,y*.5-age*.71)+n.grb*.19);
      // Streaks drawn out along the pull, many and uneven; they run inwards.
      vec4 pull=noise3(vec3(axis*1.25+.05*(n.rb-.5),.055*r+.47*age));
      vec4 bank=noise3(vec3(axis*.72,.31+.05*age));
      float reach=radius*(.42+.70*smoothstep(.34,.64,bank.r)+.50*(pull.r-.5));
      float edge=(1.-smoothstep(.45*reach,reach,r+2.4*(n.g-.5)))*smoothstep(.4,1.7,r);
      vec3 since=age-vec3(.02,.50,1.02), ringAt=radius*(1.-clamp(since/.42,0.,1.)), e=(r-ringAt)/1.4;
      float wave=dot(exp(-e*e)*step(.02,since),smoothstep(.2,2.,ringAt)*(1.-.7*smoothstep(.6*radius,radius,ringAt)));
      float hot=.36*n.r+.18*n.b+.28*fine.r+.24*pull.r;
      float d=.34+.34*pulse+.80*wave+3.1*(hot-.52)+.9*(pull.a-.36)-.85*r/radius-y*1.15;
      float a=(1.-acc.a)*smoothstep(-.12,.55,d)*edge*.80;
      float heat=.50+.26*d+1.1*(hot-.52)+.40*(fine.a-.42)+.12*wave-.30*r/radius;
      acc+=vec4(fire(heat),1.)*a;
    }
    gl_FragColor=acc*gain;
  }
`;
