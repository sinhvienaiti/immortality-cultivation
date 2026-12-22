/** xa154b. Metres in the lab's sky group, with +Z towards the camera.
 * Only the sockets used by the old spray and silk pools are projected. */
import * as T from "three";
import { type Flight, smoothFlight, RELEASE, HIT } from "./kunpeng-flight";
import { createPlumage } from "./kunpeng-plumage";
import { LAB_ASSETS } from "./look";

const { sin, cos, PI } = Math;
const { smoothstep: ease, degToRad, lerp, clamp } = T.MathUtils;
const V = T.Vector3;
const steps = 80,
  joint = 29,
  arcs = 64;
export type Frame = { centre: T.Vector3; side: T.Vector3; up: T.Vector3; forward: T.Vector3 };
function project(p: T.Vector3, out: T.Vector2) {
  return out.set(p.x, p.y).multiplyScalar(51 / (51 - p.z));
}

// Stations from the rounded crown through the jaw, chest and tail stock.
// Width and height are half-extents. The throat hangs below the spine.
const sections = [
  [0, 0, 0, 0.34],
  [0.009, 0.63, 0.56, 0.32],
  [0.03, 1.08, 0.91, 0.22],
  [0.085, 1.53, 1.26, 0.14],
  [0.19, 1.76, 1.54, 0],
  [0.32, 1.94, 1.84, -0.07],
  [0.42, 1.83, 1.79, -0.06],
  [0.54, 1.52, 1.44, 0],
  [0.68, 1.02, 0.97, 0],
  [0.84, 0.49, 0.48, 0],
  [0.95, 0.34, 0.27, 0],
  [1, 0.22, 0.11, 0],
];
const profile = new T.CubicInterpolant(
  sections.map((s) => s[0]!),
  sections.flatMap((s) => s.slice(1)),
  3,
  new Float32Array(3),
);
const stations = Array.from({ length: steps + 1 }, (_, i) => {
  const s = i / steps;
  const [width, height, offset] = profile.evaluate(s) as Float32Array;
  return { s, width: width!, height: height!, offset: offset! };
});

function mantle(root: T.Group, flank: T.Texture, plume: T.Texture, tuft: T.Texture, dust: T.Texture, flight: Flight) {
  // Adjacent strips share their longitudinal seams. Sweep the throat
  // pleats backwards from a single jaw line, then merge them into the belly.
  const geometry = new T.BufferGeometry();
  // Keep all 80 motion samples, tessellate the smaller bodies at half the longitudinal density.
  const stride = flight.size < 1 ? 2 : 1;
  const count = (arcs + 1) * (steps / stride + 1);
  const pos = new T.BufferAttribute(new Float32Array(3 * count), 3).setUsage(T.DynamicDrawUsage);
  const uv = new T.BufferAttribute(new Float32Array(2 * count), 2);
  const back = new T.BufferAttribute(new Float32Array(2 * count), 2);
  const tint = new T.BufferAttribute(new Float32Array(3 * count), 3);
  const offsets = new Float32Array(2 * count);
  const indices: number[] = [];
  for (let i = 0; i <= steps; i += stride) {
    const { s, width, height, offset } = stations[i]!;
    const throat = 1 - ease(s, 0.27, 0.53);
    const jaw = PI * (0.35 + 0.24 * ease(s, 0, 0.33));
    for (let j = 0; j <= arcs; j++) {
      const k = (i / stride) * (arcs + 1) + j;
      const row = Math.min(j, arcs - j);
      const v = row / (arcs / 2);
      const angle =
        (j > arcs / 2 ? -1 : 1) * lerp(v * PI, row < 15 ? (jaw * row) / 15 : lerp(jaw, PI, (row - 15) / 17), throat);
      const lip = row === 14 || row === 16;
      const fold = row > 16 && row % 2 === 0;
      const seam = row === 15;
      const ridge = 1 + throat * (seam ? -0.023 : lip ? 0.032 : fold ? 0.019 : 0);
      offsets[2 * k] = width * sin(angle) * ridge;
      offsets[2 * k + 1] = height * cos(angle) * ridge + offset;
      uv.setXY(k, s, v);
      back.setXY(k, 0.08 + 0.88 * s, 0.5 + (j > arcs / 2 ? -1 : 1) * v * 0.82);
      tint.setXYZ(k, throat * (lip ? 1 : fold ? 0.64 : 0), throat * (seam ? 1 : 0), throat * (row > 15 ? 1 : 0));
      if (i && j) indices.push(k - arcs - 2, k - arcs - 1, k - 1, k - 1, k - arcs - 1, k);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute("position", pos);
  geometry.setAttribute("normal", new T.BufferAttribute(new Float32Array(3 * count), 3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute("uv", uv);
  geometry.setAttribute("tone", tint);
  geometry.setAttribute("back", back);
  const uniforms = {
    tint: { value: flight.tint },
    dust: { value: dust },
    flank: { value: flank },
    plume: { value: plume },
    tuft: { value: tuft },
    fade: { value: 0 },
    emerge: { value: 0 },
    cool: { value: 0 },
    time: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: true,
    vertexShader: `
      attribute vec3 tone;
      attribute vec2 back;
      varying vec3 ink, n, eye;
      varying vec2 st, spineUV;
      void main(){
        st=uv; spineUV=back; ink=tone; n=normalMatrix*normal;
        vec4 p=modelViewMatrix*vec4(position,1.);
        eye=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform sampler2D flank, plume, tuft, dust;
      uniform float fade, emerge, cool, time;
      varying vec3 ink, n, eye;
      varying vec2 st, spineUV;
      void main() {
        // Uninterrupted flank pigment from the same painting as xa151.
        vec2 uv=vec2(618.+st.x*180.,672.-350.+(st.y-.5)*69.-st.x*3.)/vec2(1584.,672.);
        float scale=texture2D(flank,uv).r;
        vec4 fibre=texture2D(plume,vec2(.09+.9*st.x,st.y));
        vec4 stream=texture2D(plume,vec2(.16+.63*st.x-time*.025,1.-st.y));
        vec4 ridge=texture2D(plume,spineUV);
        vec4 current=texture2D(plume,vec2(spineUV.x*.68+.05*time,.94-spineUV.y));
        // Only the loose stardust cell in the 410 sheet.
        vec3 stars=texture2D(dust,vec2(.137+.31*st.x,.156+.213*st.y)).rgb;
        float silk=.61*fibre.a*fibre.r+.24*stream.a*stream.r
                  +.57*ridge.r*ridge.a+.28*current.r*current.a;
        float wash=texture2D(tuft,vec2(.22+.74*st.x,st.y)).r;
        float reveal=smoothstep(-.13,.03,emerge-st.x+.09*silk);
        float a=fade*reveal*(1.-smoothstep(.0,.32,cool*1.95-.65*silk-.42*wash-.2*scale));
        if(a<.012) discard;
        vec3 norm=normalize(n+vec3(.00001));
        float facing=clamp(dot(norm,normalize(eye+vec3(.00001))),0.,1.);
        float light=clamp(.48+.5*dot(norm,vec3(-.35,.85,.36)),0.,1.);
        float rim=1.-facing;
        vec3 deep=vec3(.001,.006,.065), mid=vec3(.005,.094,.61), ice=vec3(.72,1.42,2.7);
        vec3 c=mix(deep,mid,clamp((scale-.6)*1.48+.35*light+.27*wash,0.,1.));
        c+=mix(mid,ice,smoothstep(.37,1.27,silk))*silk*1.05;
        c+=stars*vec3(1.2,1.34,1.55);
        c+=ice*(ink.x*(.1+.53*scale)+ink.z*(.045+.065*wash));
        c*=1.-.93*ink.y;
        c+=ice*rim*rim*rim*(.57+1.27*scale);
        gl_FragColor=vec4(min(c${flight.solo ? "" : "*tint"},vec3(4.)),a);
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.name = "kunpeng-mantle";
  root.add(mesh);
  const p = new V();
  return (spine: Frame[], t: number, scale: number, fade: number, cool: number) => {
    uniforms.fade.value = fade;
    uniforms.time.value = t;
    uniforms.emerge.value = 1.14 * ease(t, 0.96, 1.65);
    uniforms.cool.value = cool;
    const gape = flight.solo ? 0 : ease(t, 4.51, 4.96) * (1 - ease(t, 5.07, 5.3));
    for (let i = 0; i <= steps; i += stride) {
      const f = spine[i]!;
      for (let j = 0; j <= arcs; j++) {
        const k = (i / stride) * (arcs + 1) + j;
        const row = Math.min(j, arcs - j);
        const jaw = gape * (1 - ease(i / steps, 0.02, 0.29)) * ease(row, 14, 16);
        p.copy(f.centre)
          .addScaledVector(f.side, scale * offsets[k * 2]!)
          .addScaledVector(f.up, scale * (offsets[k * 2 + 1]! - 0.38 * jaw));
        pos.setXYZ(k, p.x, p.y, p.z);
      }
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    // Share the light across the two sides of the dorsal seam.
    const normals = geometry.getAttribute("normal");
    for (let i = 0; i <= steps; i += stride) {
      const k = (i / stride) * (arcs + 1);
      p.fromBufferAttribute(normals as T.BufferAttribute, k);
      p.x += normals.getX(k + arcs);
      p.y += normals.getY(k + arcs);
      p.z += normals.getZ(k + arcs);
      p.normalize();
      normals.setXYZ(k, p.x, p.y, p.z);
      normals.setXYZ(k + arcs, p.x, p.y, p.z);
    }
  };
}

export async function loadPlumage() {
  const load = new T.TextureLoader();
  const [flank, plume, tuft] = (await Promise.all(
    ["long/straight-dragon.gm-try1", "mane/tail-tuft.v2-try1-alpha-v3", "tail-tuft-v1/tail-tuft-b.v1"].map((path) =>
      load.loadAsync(LAB_ASSETS + "vfx/dragon-vfx/" + path + ".png"),
    ),
  )) as [T.Texture, T.Texture, T.Texture];
  return { flank, plume, tuft };
}

export function createSpine(
  root: T.Group, reduced: boolean, dust: T.Texture,
  art: Awaited<ReturnType<typeof loadPlumage>>, flight: Flight,
) {
  const { flank, plume, tuft } = art;
  const { pose, motion } = flight;
  const skin = mantle(root, flank, plume, tuft, dust, flight);
  const plumage = createPlumage(root, plume, tuft, reduced, flight);
  const spine = stations.map(() => ({ centre: new V(), side: new V(), up: new V(), forward: new V() }));
  const tip = new T.Vector2(),
    shoulder = new T.Vector2(),
    fluke = new T.Vector2();
  const tips = plumage.tips;
  const amplitude = reduced ? 0.34 : 1;
  function update(t: number, socketsOnly = false) {
    const fade = ease(t, RELEASE, RELEASE + 0.16) * (1 - ease(t, HIT + 0.02, HIT + 0.49));
    root.visible = fade > 0;
    if (!root.visible) return;
    const p = pose(t),
      x = p[0]!,
      y = p[1]!,
      scale = p[3]!,
      span = p[4]!;
    const cool = ease(t, HIT, HIT + (flight.solo ? 0.46 : 0.39));
    const step = (scale * 14.6) / steps;
    const tuck = (smoothFlight ? ease(t, 4.08, 4.62) : ease(t, 4.29, 4.72)) * (1 - ease(t, 4.96, 5.22));
    const anchor = spine[joint]!;
    if (smoothFlight) {
      const head = motion(t);
      spine[0]!.centre.set(head[0]!, head[1]!, head[2]!);
      for (let i = 0; i <= steps; i++) {
        const f = spine[i]!, s = i / steps;
        // Travel down the neck first, then flex the lighter tail stock.
        // Integrating unit tangents preserves section spacing as speed changes.
        const history = motion(t - s * (0.245 + 0.29 * s));
        const flex = ease(s, 0.32, 1);
        const swim = 5.4 * t - 6 * s + flight.phase;
        const nod = flight.solo ? 0 : amplitude * (0.12 * sin(swim) * (1 - ease(s, 0.04, 0.38)) + 0.13 * sin(swim - 0.6) * ease(s, 0.22, 0.8));
        const yaw = history[3]! + flex * (0.17 * sin(swim) * amplitude - 0.38 * tuck);
        const bank = history[5]! * (0.84 + 0.16 * amplitude);
        const rise = history[4]! + nod + flex * (0.25 * sin(swim - 1.1) * amplitude - 0.72 * tuck);
        f.forward.set(cos(yaw) * cos(rise), sin(yaw) * cos(rise), sin(rise));
        f.side.set(-sin(yaw), cos(yaw), 0).applyAxisAngle(f.forward, -bank);
        f.up.crossVectors(f.forward, f.side);
        if (i) f.centre.copy(spine[i - 1]!.centre).addScaledVector(f.forward, -step * (1 - 0.17 * tuck * flex));
      }
    } else {
      const heading = p[2]!,
        curl = 1.08 * ease(t, 4.22, 4.72);
      const roll = (1 - clamp(p[5]!, 0, 1)) * 1.04;
      const pitch = 0.3 * cos((t - 1.56) * 3.45) - 0.19 * ease(t, 4.55, 5.2);
      for (let i = 0; i <= steps; i++) {
        const f = spine[i]!,
          s = i / steps;
        const delay = ease(s, 0.24, 1);
        const yaw =
          degToRad(delay ? pose(t - 0.46 * delay)[2]! : heading) +
          curl * delay * delay +
          0.44 * delay * sin(5.8 * t - s * 7) * amplitude;
        const bank = roll * (1 - 0.62 * delay) + 0.24 * sin(t * 4.1 - s * 5) * amplitude;
        const rise = pitch - 0.54 * tuck * delay + 0.37 * delay * sin(5.2 * t - 7.6 * s) * amplitude + 0.1 * (0.4 - s);
        f.forward.set(cos(yaw) * cos(rise), sin(yaw) * cos(rise), sin(rise));
        f.side.set(-sin(yaw), cos(yaw), 0).applyAxisAngle(f.forward, -bank);
        f.up.crossVectors(f.forward, f.side);
      }
      anchor.centre.set(x, y, 0);
      for (let i = joint - 1; i >= 0; i--)
        spine[i]!.centre.copy(spine[i + 1]!.centre).addScaledVector(spine[i]!.forward, step);
      for (let i = joint + 1; i <= steps; i++)
        spine[i]!.centre.copy(spine[i - 1]!.centre).addScaledVector(spine[i]!.forward, -step * (1 - 0.15 * tuck));
    }
    const stock = spine[steps]!;
    project(anchor.centre, shoulder);
    project(spine[0]!.centre, tip);
    project(stock.centre, fluke);
    if (!socketsOnly) skin(spine, t, scale, fade, cool);
    plumage.update(t, anchor, stock, scale, span, fade, cool, socketsOnly);
  }
  const traces = Array.from({ length: 4 }, () =>
    Array.from({ length: 179 }, () => new T.Vector2()));
  function bake() {
    plumage.clear();
    if (smoothFlight) {
      for (let i = 0; i <= 178; i++) update(1.05 + i / 40, true);
      plumage.finishClearance();
    }
    for (let i = 0; i <= 178; i++) {
      update(1.05 + i / 40, true);
      traces[0]![i]!.copy(tips[0]!);
      traces[1]![i]!.copy(tips[1]!);
      traces[2]![i]!.copy(fluke);
      traces[3]![i]!.copy(shoulder);
    }
  }
  bake();
  function sample(slot: number, time: number, out: T.Vector2) {
    const path = traces[slot]!,
      f = clamp((time - 1.05) * 40, 0, path.length - 1);
    const i = Math.min(Math.floor(f), path.length - 2);
    return out.lerpVectors(path[i]!, path[i + 1]!, f - i);
  }
  return { bake, update, sample, tip, tips, shoulder, fluke };
}
