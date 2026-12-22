/** Twin Pearl only. The v3 arc-length track also drives contact, silk and the dissolving front. */
import * as T from "three";
import { createCrown, crestedBody } from "./dragon-xa151b";
import { DragonPath, PathBuilder } from "./dragon-paths";
import { CENTRE, PEARL_Y, SONG_L } from "./dragon-skills-v3";

export const RELEASE = 0.5,
  IMPACT = 4,
  RADIUS = 8.5;
export const pearl = new T.Vector3(CENTRE.x, PEARL_Y, CENTRE.z);
export const smooth = T.MathUtils.smoothstep;
const query = new URLSearchParams(location.search);
export const crested = query.get("v") === "xa151b";
const length = crested ? 26.6 : T.MathUtils.clamp(query.has("sl") ? SONG_L || 19.25 : 21.56, 12, 25);
const steps = 212;
const V = T.Vector3;

// Two broad rising lobes from the palms. The inside of each lobe feeds a common
// elliptical chase, half a turn apart. Match the tangent on both ends of the orbit.
function track(hand: T.Vector3, side: number) {
  const p = (x: number, y: number, z: number) => new V(pearl.x + side * x, y, pearl.z + z);
  const pts = new T.CubicBezierCurve3(hand, p(6.8, 1.7, 8.7), p(13, 3.3, 5.3), p(13, 3.4, -0.8)).getPoints(300);
  // The outer arc splits into two tangential approaches to opposite ends of the ellipse.
  if (side < 0) {
    pts.push(...new T.CubicBezierCurve3(pts[300]!, p(13, 4, -6.3), p(6.4, 3.7, -6), p(0, 3, -6)).getPoints(280).slice(1));
  } else {
    for (let i = 1; i <= 260; i++) {
      const a = (Math.PI * i) / 260;
      pts.push(p(9 + 4 * Math.cos(a), 3.4 - (1.24 * i) / 260, -0.8 - 4 * Math.sin(a)));
    }
    pts.push(...new T.CubicBezierCurve3(pts[560]!, p(5, 2, 3.7), p(3.55, 2.64, 6), p(0, 3, 6)).getPoints(212).slice(1));
  }
  const orbit = pts.length - 1;
  for (let i = 1; i <= 640; i++) {
    const u = i / 640,
      a = u * Math.PI * 1.13;
    pts.push(p(-10.6 * Math.sin(a), 3 + 0.7 * Math.sin(a * 2) + u, side * 6 * Math.cos(a)));
  }
  const last = pts[pts.length - 1]!,
    forward = last
      .clone()
      .sub(pts[pts.length - 4]!)
      .normalize();
  const dive = new PathBuilder(last.x, last.y, last.z, Math.atan2(forward.z, forward.x));
  dive.line(4, 4.55);
  const remaining = dive.aimAt(pearl.x, pearl.z, 4.2, 3.55);
  const turn = pts.length + dive.pts.length - 2;
  dive.line(remaining, 1.25);
  pts.push(...dive.pts.slice(1).map((v) => new V(v.x, v.y, v.z)));
  pts[pts.length - 1] = pearl.clone().setY(1.25);
  const path = new DragonPath(
    pts,
    pts.map(() => 1),
    new Map([
      ["orbit", orbit],
      ["turn", turn],
    ]),
    length,
    25,
  );
  return path;
}

// A continuous velocity at each beat. The two launch lengths differ, but the
// shared chase and dive start on exactly the same frames.
function hermite(t: number, seconds: number, distance: number, v0: number, v1: number) {
  const u = T.MathUtils.clamp(t / seconds, 0, 1);
  return distance * u * u * (3 - 2 * u) + seconds * u * (1 - u) * (v0 * (1 - u) - v1 * u);
}
export function distanceAt(path: DragonPath, time: number) {
  const orbit = path.marks.get("orbit")!,
    turn = path.marks.get("turn")!;
  if (time < 1.94) return hermite(time - RELEASE, 1.44, orbit, 13, 20);
  if (time < 3.69) return orbit + hermite(time - 1.94, 1.75, turn - orbit, 20, 7);
  return turn + hermite(time - 3.69, IMPACT - 3.69, path.total - turn, 7, 30);
}

const vertexShader = /* glsl */ `
  varying vec2 st;
  void main() {
    st=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }`;
// st.x is the distance back from the tip, st.y is measured across the strip in metres.
// All samples come from the paintings. Texture values are used as masks in display space.
const fragmentShader = /* glsl */ `
  varying vec2 st;
  uniform sampler2D flank, plume, fringe, tuft, silk, strand;
  uniform vec3 mid, hot, deep;
  uniform float age, reach, fade, bank, wind;
  float mask(sampler2D map, vec2 uv) {
    vec4 a=texture2D(map,clamp(uv,0.,1.));
    return a.a*a.r;
  }
  float bell(float x, float scale) {
    float d=x/scale;
    return exp(-d*d);
  }
  void main(){
    float s=st.x;
    // Narrow the tip in local texture space. Scaling just two vertices across
    // each interval sheared the glints on the leading edge at play size.
    float y=st.y/(.14+.86*smoothstep(0.,.053,s));
    float erode=mask(plume,vec2(s,.5+y*.39));
    float front=1.-smoothstep(reach-.108,reach+.033,s+.042-.095*erode);
    if(front<.002) discard;
    float w=age*4.5-s*13.;
    float r=(.51+.51*bell(s-.246,.09)+.21*bell(s-.535,.089))
       *(1.-.84*smoothstep(.56,.83,s))*(1.+.03*sin(w));
    float v=y/max(.07,r);
    #ifdef WIND
      #ifdef CRESTED
      y*=.78;
      float strip=smoothstep(.17,.34,s)*(1.-smoothstep(.76,1.,s));
      #else
      float strip=smoothstep(.023,.105,s)*(1.-smoothstep(.76,1.,s));
      #endif
      float a=mask(silk,vec2(s,.50+(y-1.46-.48*sin(w*.7))/5.6));
      float b=mask(strand,vec2(s,.5+(y+1.28-.46*cos(w*.6))/1.85));
      float veil=mask(fringe,vec2(s,.51+(y-1.3*sin(s*6.4)-.43*sin(w))*.43));
      vec3 c=mix(mid,hot,.39)*(a*1.78+b*.57+veil*.63)*wind;
      gl_FragColor=vec4(min(vec3(.9),c),strip*front*fade);
    #elif defined(CRESTED)
      ${crestedBody}
    #else
      // Crossfade uninterrupted flank samples. Unwrapped UVs keep mip
      // derivatives continuous at both joins (fract produced a dark seam).
      vec2 uv=vec2((611.+s*576.)/1584.,1.-(349.-v*42.+s*9.)/672.);
      vec2 stepUV=vec2(192./1584.,-3./672.);
      float f=mix(texture2D(flank,uv).r,texture2D(flank,uv-stepUV).r,smoothstep(.31,.37,s));
      f=mix(f,texture2D(flank,uv-2.*stepUV).r,smoothstep(.635,.7,s));
      float band=smoothstep(.048,.154,s)*(1.-smoothstep(.694,.806,s));
      float body=smoothstep(.17,.51,f)*band*(1.-smoothstep(1.76,1.96,abs(v)));
      float roll=.22*sin(w*.66)+bank*.22;
      float light=clamp((f-.55)*2.55+.23*bell(v-.34-roll,.43)-.51*smoothstep(.12,.71,-v),0.,1.);
      vec3 c=mix(deep,mid,light);
      c=mix(c,hot,smoothstep(.91,.998,f)*.48);
      float edge=smoothstep(.81,1.09,abs(v))*(1.-.57*smoothstep(1.07,1.47,v));
      c+=mix(hot,vec3(1.95,1.66,.95),.39)*edge*f*.7;
      float current=mask(strand,vec2(s*1.32,.5+(v-.43*sin(w*.6))*.63));
      c+=hot*current*.55;
      c+=vec3(1.,.83,.5)*smoothstep(.77,1.,-v)*f*.81;
      c*=1.-.26*smoothstep(.92,1.44,v);
      c*=1.-.23*bell(v+.42,.44);
      float wake=mask(plume,vec2(s*1.49,.5+(v-.28*sin(w))*.35));
      c+=mid*wake*.25;
      // Use only the painted brow, eye-light and swept antler above the
      // muzzle. The lower contour and the entire throat are flowing fire.
      vec2 brush=vec2(148.+1200.*s-11.*y,247.-472.*s-64.*y);
      float brow=texture2D(flank,vec2(brush.x/1550.,1.-brush.y/658.)).r;
      brow*=smoothstep(-.64,-.24,y)*(1.-smoothstep(.148,.224,s));
      float crest=mask(fringe,vec2(s/.354,.395+(y-.07*sin(s*9.))*.33));
      crest*=smoothstep(.002,.044,s);
      float fin=mask(fringe,vec2((s-.166)/.238,.42+(y-.62-1.05*sin((s-.16)*8.)-.17*sin(w))*.40));
      fin*=smoothstep(.165,.203,s)*(1.-smoothstep(.36,.414,s));
      float flame=mask(plume,vec2(s/.282,.51+y*.49));
      float crown=mask(strand,vec2(s/.42,.5+(y-1.48*sin(s*9.))*.65));
      float h=(flame*.97+crest*.82+crown*1.24)*(1.-smoothstep(.25,.43,s));
      float t=mask(tuft,vec2(.031+.954*clamp((s-.68)/.32,0.,1.),.5+(y-.19*sin(w)*smoothstep(.74,1.,s))*.356));
      t*=smoothstep(.677,.716,s);
      float energy=h+1.09*t+fin*.86;
      vec3 fire=mix(mid*.55,hot,smoothstep(.47,1.08,energy))*min(1.12,energy*1.5);
      c=mix(c,fire,clamp(energy*1.6,0.,1.));
      c=mix(c,mix(deep,mid,smoothstep(.38,.89,brow))+hot*smoothstep(.85,1.,brow),smoothstep(.21,.58,brow));
      c+=hot*fin*.39;
      float alpha=max(body,smoothstep(.026,.43,max(brow,energy)));
      c+=hot*min(2.4,h*3.1)*(1.-smoothstep(.009,.070,s));
      c+=hot*.66*bell(y,.23)*bell(s,.046);
      alpha*=smoothstep(-.004,.017,s);
      c+=hot*(1.-front)*.64;
      gl_FragColor=vec4(min(c,vec3(5.)),alpha*front*fade);
    #endif
  }`;

export function createFlight(group: T.Group, hand: T.Vector3, side: number, art: Record<string, T.Texture>) {
  const path = track(hand, side);
  const mid = side < 0 ? new T.Color(1.13, 0.4, 0.023) : new T.Color(0.026, 0.34, 1.42);
  const hot = side < 0 ? new T.Color(1.64, 1.23, 0.56) : new T.Color(0.91, 1.28, 1.66);
  const deep = side < 0 ? new T.Color(0.185, 0.041, 0.009) : new T.Color(0.006, 0.036, 0.19);
  const age = { value: 0 },
    reach = { value: 0 },
    fade = { value: 0 },
    bank = { value: 0 },
    wind = { value: 1 };
  const uniforms = {
    age,
    reach,
    fade,
    bank,
    wind,
    mid: { value: mid },
    hot: { value: hot },
    deep: { value: deep },
    ...Object.fromEntries(["flank", "plume", "fringe", "tuft", "silk", "strand"].map((key) => [key, { value: art[key] }])),
  };
  function strip(half: number, air: boolean) {
    const across = crested ? 6 : 1;
    const g = new T.PlaneGeometry(1, 1, across, steps);
    const pos = g.getAttribute("position") as T.BufferAttribute;
    pos.setUsage(T.DynamicDrawUsage);
    const uv = g.getAttribute("uv");
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= across; j++) uv.setXY(i * (across + 1) + j, i / steps, half * (2 * j / across - 1));
    }
    const mat = new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      defines: { ...(air ? { WIND: 1 } : {}), ...(crested ? { CRESTED: 1 } : {}) },
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: air ? T.AdditiveBlending : T.NormalBlending,
    });
    mat.forceSinglePass = true;
    const mesh = new T.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = air ? 5 : 7;
    group.add(mesh);
    return { mesh, pos, half, across };
  }
  const ribbons = [strip(crested ? 3.25 : 2.55, false), strip(crested ? 4.4 : 3.6, true)];
  const crown = crested ? createCrown(group, art.face!, mid, hot, deep) : null;
  const spine = Array.from({ length: steps + 1 }, () => new V());
  // Absolute world-space samples, including at a scrub back to charge.
  const tangent = new V(),
    normal = new V(),
    eye = new V();
  function update(time: number, camera: T.Camera, silk: boolean, showHead: boolean) {
    const d = distanceAt(path, time),
      exit = smooth(time, IMPACT + 0.04, IMPACT + 0.68);
    age.value = time + side * 0.38;
    reach.value = Math.min(d / length, 1.11 - 1.18 * exit);
    fade.value = smooth(time, RELEASE, RELEASE + 0.085) * (1 - smooth(time, IMPACT + 0.21, IMPACT + 0.6));
    wind.value = smooth(time, RELEASE + 0.04, RELEASE + 0.36);
    bank.value = path.bankAt(d);
    for (let j = 0; j < ribbons.length; j++) ribbons[j]!.mesh.visible = fade.value > 0.001 && (!j || silk);
    if (time <= RELEASE) for (const p of spine) p.copy(hand);
    if (crown) crown.mesh.visible = showHead && ribbons[0]!.mesh.visible;
    if (!ribbons[0]!.mesh.visible) return;
    for (let i = 0; i <= steps; i++) {
      const s = i / steps;
      path.point(Math.max(0, d - length * s * (1 - 0.28 * exit)), spine[i]!);
    }
    if (crown) {
      // Keep the jaws raised over a dipped throat. The XZ trace still drives contact.
      const lift = smooth(d, 0, 7) * (1 - smooth(time, 3.68, IMPACT));
      // Duck on the far side of the pearl so the antlers clear the top edge.
      const duck = 1.42 * smooth(pearl.z - spine[0]!.z, 2.8, 5.8) * smooth(time, 2.16, 2.69);
      const phase = 0.22 * Math.sin(time * 4);
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const bend = Math.cos(s * 12.4 + phase);
        const rise = 0.38 * lift * (1 - smooth(s, 0, 0.22)) + 0.46 * bend * smooth(s, 0, 0.23);
        spine[i]!.y += rise * smooth(reach.value - s, 0, 0.23) - duck * (1 - smooth(s, 0.17, 0.51));
      }
      // Smooth the projected heading through the tight turns using a longer
      // chord at speed. It shortens to the neck again during the final dive.
      const lookBack = smooth(time, 1.62, 2.03) * (1 - smooth(time, 3.22, 3.65));
      tangent.copy(spine[29]!).lerp(spine[47]!, lookBack * 0.72);
      crown.pose(spine[0]!, tangent, camera, d, fade.value, exit);
    }
    const span = crested ? 15 : 1;
    for (let i = 0; i <= steps; i++) {
      const p = spine[i]!;
      tangent.subVectors(spine[Math.min(steps, i + span)]!, spine[Math.max(0, i - span)]!);
      normal.crossVectors(tangent, eye.subVectors(camera.position, p)).normalize().multiplyScalar(-side);
      const taper = smooth(1 - i / steps, 1 - reach.value - 0.03, 1 - reach.value + 0.164);
      normal.multiplyScalar(0.24 + 0.76 * taper);
      for (let j = 0; j < ribbons.length; j++) {
        const { pos, half, across } = ribbons[j]!;
        for (let k = 0; k <= across; k++) {
          const offset = half * (2 * k / across - 1);
          pos.setXYZ(i * (across + 1) + k, p.x + normal.x * offset, p.y + normal.y * offset, p.z + normal.z * offset);
        }
      }
    }
    for (const r of ribbons) r.pos.needsUpdate = true;
  }
  return { path, update, spine, reach, fade, mid, hot, side, length };
}
