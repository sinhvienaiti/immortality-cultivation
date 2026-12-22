/** Camera-facing painted strips as in xa151c. Coordinates are metres on
 * the play camera's focal plane. The original shoulder track remains available for comparison. */
import * as T from "three";

export const RELEASE = 1,
  HIT = 5.1,
  END = 7.6,
  RADIUS = 8.5;
const { smoothstep: ease, lerp, degToRad } = T.MathUtils;
const { sin, cos } = Math;

// Seconds, shoulder x/y, unwrapped heading, body scale, half span, dorsal view.
// Bank onto the dorsal painting for the far turn so the jaw never flips over.
const keys = [
  [0.98, -0.8, -8.4, 61, 0.32, 1, 0],
  [1.35, 1.6, -3.6, 48, 0.65, 7, 0],
  [1.88, 6, 1.42, 25, 1.11, 11.7, 0],
  [2.2, 10, 3.3, 43, 0.78, 9, 0.45],
  [2.48, 11, 5.5, 126, 0.57, 6, 1],
  [2.86, 4.5, 4.8, 179, 0.55, 6.3, 1],
  [3.26, -6.5, 4.1, 205, 0.62, 7.4, 1],
  [3.62, -11.4, -0.9, 264, 0.65, 8.7, 1],
  [3.93, -8.5, -3.1, 337, 0.62, 7.5, 0.85],
  [4.22, -3.8, -2.3, 391, 0.84, 11, 0.12],
  [4.66, -0.55, -0.45, 438, 1.04, 18.45, 0.72],
  [4.93, 0, 1.55, 450, 1.04, 19.25, 1],
  [5.1, 0, 1.65, 450, 0.88, 16, 1],
  [5.55, 0, 2.7, 450, 0.75, 10, 1],
];
const track = new T.CubicInterpolant(
  keys.map((k) => k[0]!),
  keys.flatMap((k) => k.slice(1)),
  6,
  new Float32Array(6),
);
// xa154c. Bake in effect time, so even a backwards seek samples the same
// springs and the same history as uninterrupted flight.
const query = new URLSearchParams(globalThis.location?.search);
export const smoothFlight = query.get("kpMotion") !== "b" && query.get("kpFlat") !== "1";
const hz = 120;
export const maxBank = 0.9;
function spring(rate: number) {
  const decay = Math.exp(-rate / hz);
  let value: number | undefined, velocity = 0;
  return (target: number) => {
    // Exact critically damped step with a constant target over 1/120 s.
    const gap = (value ?? target) - target;
    const c = velocity + rate * gap;
    velocity = (velocity - rate * c / hz) * decay;
    value = target + (gap + c / hz) * decay;
    return value;
  };
}

type Mark = readonly [number, number, number, number];
// Seconds, nose XYZ in sky space. Distance per second eases down on
// either bend. The last dive continues away from the eye into the wash.
const lead = [
  [0.45, -1.5, -10, -1], [0.98, 0, -7.3, -0.6],
  [1.37, 3.8, -0.9, 0.8], [1.78, 9.55, 2.15, 2.25],
  [2.07, 12.2, 4.62, 0.3], [2.35, 11.25, 6.96, -1.3],
  [2.65, 7.65, 7.5, -2.5], [3.06, -3.4, 5.05, -2.9],
  [3.32, -9.15, 3.25, -1.4], [3.64, -12.15, -0.75, 0.1],
  [3.95, -9.1, -3.98, 1.1], [4.22, -4.1, -2.35, 1.4],
  [4.58, -1.25, 3.25, 1.4], [4.88, -0.64, 6.55, 1.3],
  [5.02, -0.25, 7.1, 0.6], [5.27, 0.54, 5.15, -3.6], [5.86, 0.72, 3.4, -6],
] as const;

// Local seconds from the same 1.0 release beat. The violet bird banks
// under the returning leader, the jade bird takes the wide right arc.
const violet: Mark[] = [
  [0.45, 0, -10, -1], [1, -2.2, -7.4, -0.8],
  [1.4, -7.4, -2.5, 0.4], [1.78, -12.6, 1.5, 1.2],
  [2.08, -16.4, 1.6, 0.2], [2.34, -17.4, -1.1, -1.6],
  [2.61, -14.1, -4.3, -2], [2.97, -5.6, -7.7, -2.2],
  [3.31, 2.7, -5.5, -1], [3.64, 4.3, 2.4, 0.2],
  [3.93, -0.2, 8.8, -0.8], [4.17, -6.8, 10.3, -1.4],
  [4.42, -12.4, 9.7, -1.9], [4.61, -15.3, 8.1, -2.9],
  [4.8, -13.1, 6.1, -5.7], [5.1, -5.6, 5.7, -7.1], [5.47, 0, 0.3, -10],
];
const jade: Mark[] = [
  [0.45, -1, -10, -1], [1, 1.6, -8.5, -0.4],
  [1.53, 5.3, -8, 1.2], [2.04, 12.4, -6.8, 0.8],
  [2.5, 17.2, -3.9, -1.4], [2.96, 16.8, 0.7, -2],
  [3.52, 14.8, 3.8, -1.5], [3.98, 16.1, 7.2, 0],
  [4.32, 16.5, 9.2, 0.5], [4.6, 13.5, 9.9, -0.5],
  [4.83, 9.8, 8.8, -2.5], [5.1, 5.7, 5.9, -4.3], [5.48, -1, 0.3, -7],
];

function bakeFlight(route: readonly Mark[], sizeFactor: number, frequency: number, phaseOffset: number,
  solo: boolean, bend: number, height: number, landing: T.Vector2) {
  const main = route === lead;
  const marks: readonly Mark[] = solo ? route : route.map(([t, x, y, z]) => {
    const travel = ease(t, 1, 2) * (1 - ease(t, 4, 4.85));
    return [t, x + travel * bend * sin(t * 2), y + travel * height * cos(t * 2.4), z];
  });
  const path = new T.CatmullRomCurve3(marks.map(([, x, y, z]) => new T.Vector3(x, y, z)));
  path.arcLengthDivisions = (marks.length - 1) * 128;
  const distances = path.getLengths();
  const clock = new T.CubicInterpolant(
    marks.map((m) => m[0]),
    marks.map((_, i) => distances[i * 128]!),
    1, new Float64Array(1),
  );
  const times = Array.from({ length: hz * 6 + 1 }, (_, i) => i / hz);
  const length = path.getLength();
  const raw = times.map((t) => path.getPointAt(T.MathUtils.clamp(clock.evaluate(t)[0] / length, 0, 1)));
  // Round acceleration changes at the joins before differentiating.
  const width = main ? 13 : 17;
  const radius = main ? 48 : 64;
  const weights = times.slice(0, 2 * radius + 1).map((_, j) => Math.exp(-0.5 * ((j - radius) / width) ** 2));
  const sum = weights.reduce((a, b) => a + b);
  const nose = times.map((_, i) =>
    weights.reduce((p, w, j) => {
      const neighbour = T.MathUtils.clamp(i + j - radius, 0, raw.length - 1);
      return p.addScaledVector(raw[neighbour]!, w / sum);
    }, new T.Vector3()),
  );
  if (!solo) {
    // Ease the nose off the crest onto the projected ground anchor. Continue
    // through it while the front of the mantle dissolves into the splash.
    const hit = nose[Math.round(HIT * hz)]!;
    const perspective = 1 - hit.z / 51;
    const dx = landing.x * perspective - hit.x, dy = landing.y * perspective - hit.y;
    // Blend over a long lead-in. A steep short blend puts a visible
    // kink in the acceleration just as the creature tips forward.
    const start = main ? 4.55 : 4.47;
    const contact = T.MathUtils.smootherstep(HIT, start, 5.47);
    for (let i = 0; i < nose.length; i++) {
      const t = times[i]!;
      const weight = T.MathUtils.smootherstep(t, start, 5.47) / contact;
      const wide = main ? 0 : Math.sign(landing.x) * 1.25 * ease(t, 3.25, 4.12) * (1 - ease(t, 4.59, HIT));
      nose[i]!.x += dx * weight + wide;
      nose[i]!.y += dy * weight;
    }
  }
  const yaw = spring(15), pitch = spring(15), bank = spring(14);
  const wrist = spring(11), wingRoll = spring(13), fluke = spring(14);
  let last = 1;
  const samples = times.flatMap((t, i) => {
    const pos = nose[i]!;
    // Look into the bend by the response time of the neck.
    const k = Math.min(i + 16, nose.length - 2);
    const v = nose[k + 1]!.clone().sub(nose[k - 1]!);
    // Pitch takes over during the dive, when the XY velocity reverses.
    // Use the lead's original heading into the final roll. Once the nose
    // crosses the zenith the dive is a pitch through depth, never a yaw flip.
    const tangent = Math.atan2(v.y, v.x);
    const course = main ? lerp(tangent, Math.PI / 2, ease(t, solo ? 4.52 : 4.39, solo ? 4.8 : 4.64)) : tangent;
    const change = Math.atan2(sin(course - last), cos(course - last));
    last += change;
    // Signed curvature times speed = change of tangent per second.
    const roll = bank(maxBank * Math.tanh(change * hz * 0.31) - 0.47 * (1 - ease(t, 1.46, 1.97)));
    const phase = frequency * (t - 1.25) + phaseOffset;
    const stroke = sin(phase - 0.36 * sin(phase));
    // Keep the original scale and span beats, soften acceleration either
    // side of the keys so the tips carry through the last downstroke.
    let size = 0, reach = 0;
    for (let j = -6; j <= 6; j++) {
      const p = track.evaluate(t + j / hz);
      const weight = (7 - Math.abs(j)) / 49;
      size += weight * p[3];
      reach += weight * p[4];
    }
    if (!main) {
      // Keep the escorts legible at distance, leaving the last full spread to the leader.
      size = sizeFactor * (0.53 + 0.47 * size) * lerp(0.46, 1, ease(t, 1, 1.82));
      reach = sizeFactor * (5.64 + 0.29 * reach) * (1 - 0.63 * ease(t, 4.52, HIT));
    }
    const incline = 0.62 * Math.tanh(v.z / Math.max(0.001, Math.hypot(v.x, v.y))) + 0.14 * (1 - ease(t, 1.54, 1.94));
    const dive = main && !solo ? T.MathUtils.smootherstep(t, 4.54, 4.99) : 0;
    return [
      pos.x, pos.y, pos.z, yaw(last),
      pitch(lerp(incline, -2.44, dive)),
      roll, stroke, wrist(stroke), wingRoll(roll), fluke(sin(5.4 * t - 6)), size, reach,
    ];
  });
  return new T.CubicInterpolant(times, samples, 12, new Float64Array(12));
}

export function createFlights(count: string | null, seed: number) {
  const solo = !smoothFlight || count === "1";
  const flights = [createFlight(lead, 0, 1, 4.42, 0, new T.Color(1, 1, 1), solo, seed)];
  if (!solo) {
    flights.push(createFlight(violet, 0.29, 0.63, 5.15, 0.6, new T.Color(1.32, 0.68, 1), false, seed));
    flights.push(createFlight(jade, 0.58, 0.55, 5.7, -0.9, new T.Color(0.65, 1.42, 0.83), false, seed));
  }
  return flights;
}
export type Flight = ReturnType<typeof createFlight>;

function createFlight(
  path: readonly Mark[], delay: number, size: number, frequency: number, phase: number, tint: T.Color,
  solo: boolean, seed: number,
) {
  const lane = path === lead ? 0 : path === violet ? -1 : 1;
  const landing = new T.Vector2(), projectedHit = new T.Vector2();
  let flight: T.CubicInterpolant | null = null;
  let offset = 0, mirror = 1;
  function reset(n: number) {
    const rand = (k: number) => T.MathUtils.euclideanModulo(sin(n * 73.13 + k * 21.91) * 19471.21, 1);
    mirror = !solo && rand(0) < 0.5 ? -1 : 1;
    // Leave the wide sweep clear. The first escort starts its descent
    // as the lead folds, the other breaks from the high arc a beat later.
    const first = rand(1) < 0.5 ? 1 : -1;
    offset = lane === 0 ? 0 : (lane === first ? 0.31 : 0.66) + 0.055 * rand(lane + 4);
    const x = lane * (7.7 + rand(7 + lane));
    const z = lane ? 4.65 + rand(10 + lane) * 1.2 : 0;
    // Project the footprint at camera elevation 55 degrees, relative to -3.4.
    const k = 51 / (51 - (z - 2.1) * cos(degToRad(55)));
    projectedHit.set(x * k, (2.1 - z) * sin(degToRad(55)) * k);
    if (smoothFlight) flight = bakeFlight(path, size, frequency, phase, solo,
      2.1 * rand(13 + lane) - 1.05, 1.7 * rand(16 + lane) - 0.85, projectedHit);
    landing.set(x * mirror, z);
  }
  reset(seed);
  function localTime(t: number) {
    if (!lane) return t;
    // Violet gets above the returning shoulder before crossing the top
    // of frame. Spend the extra time on that high arc, clear of the lead.
    const high = lane < 0 ? 0.07 : 0.48;
    const approach = lerp(delay, high, ease(t, RELEASE + delay, 3.75));
    return t - lerp(approach, offset, ease(t, 3.84, HIT + offset));
  }
  // Each interpolant reuses its output. Read components before the next sample.
  function motion(t: number) {
    const m = flight!.evaluate(t) as Float64Array;
    if (mirror < 0) {
      m[0] = -m[0]!;
      m[3] = Math.PI - m[3]!;
      m[5] = -m[5]!;
      m[8] = -m[8]!;
    }
    return m;
  }
  const projected = new Float32Array(6);
  function pose(time: number) {
    if (!smoothFlight) return track.evaluate(time) as Float32Array;
    const p = projected;
    // Skim tests need the projected shoulder. Estimate it from the
    // mid-neck tangent, well inside the 2.8 m target tolerance.
    const head = motion(time);
    const x = head[0]!, y = head[1]!, z = head[2]!;
    p[2] = T.MathUtils.radToDeg(head[3]!);
    p[3] = head[10]!;
    p[4] = head[11]!;
    p[5] = Math.cos(head[5]!);
    const mid = motion(time - 0.065);
    const length = p[3]! * 14.6 * 29 / 80;
    const perspective = 51 / (51 - z + length * sin(mid[4]!));
    p[0] = (x - length * cos(mid[3]!) * cos(mid[4]!)) * perspective;
    p[1] = (y - length * sin(mid[3]!) * cos(mid[4]!)) * perspective;
    return p;
  }
  return { localTime, motion, pose, size, tint, phase, frequency, lane, solo, reset, landing, get hit() { return HIT + offset; } };
}

const side = [173, 133, 732, 329],
  back = [790, 129, 1362, 329];
const plume = [216, 336, 696, 606],
  wake = [772, 355, 1350, 607];
function rect(box: number[]) {
  return new T.Vector4(box[0]! / 1536, 1 - box[3]! / 1024, (box[2]! - box[0]!) / 1536, (box[3]! - box[1]!) / 1024);
}

function strip(root: T.Group, sheet: T.Texture, box: number[], order: number) {
  const body = box === side;
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    // Black from the source is transparent. Keep a deep backing even on the light floor.
    premultipliedAlpha: true,
    uniforms: {
      sheet: { value: sheet },
      cell: { value: rect(box) },
      dorsal: { value: rect(back) },
      bank: { value: 0 },
      fade: { value: 0 },
      emerge: { value: 1 },
      cool: { value: 0 },
    },
    vertexShader: `
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D sheet;
      uniform vec4 cell, dorsal;
      uniform float bank, fade, emerge, cool;
      void main(){
        vec3 c=texture2D(sheet,cell.xy+cell.zw*st).rgb;
        ${body ? "c=mix(c,texture2D(sheet,dorsal.xy+dorsal.zw*st).rgb,bank);" : ""}
        float v=max(c.b,max(c.g,c.r));
        float a=smoothstep(.026+cool*.94,.18+cool*.94,v)*fade;
        ${body || box === wake ? "a*=smoothstep(.0,.22,st.x+1.22*emerge-1.);" : ""}
        ${box === plume ? "a*=1.-smoothstep(.70-.12*bank,.965-.085*bank,st.x);" : ""}
        float backing=smoothstep(.15,.57,v);
        vec3 glow=texture2D(sheet,cell.xy+cell.zw*st,3.1).rgb;
        glow=min(vec3(.9),glow*vec3(.068,.145,.28));
        vec3 pigment=c*c*vec3(1.22,1.28,1.19);
        vec3 hot=c*smoothstep(.68,1.,c.r)*1.65;
        gl_FragColor=vec4((pigment+hot+glow)*a,a*backing*${box === wake ? ".21" : ".84"});
      }`,
  });
  const geo = new T.PlaneGeometry(1, 1, 56, 14);
  const pos = geo.getAttribute("position") as T.BufferAttribute;
  pos.setUsage(T.DynamicDrawUsage);
  const mesh = new T.Mesh(geo, material);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  root.add(mesh);
  return { mesh, pos, uv: geo.getAttribute("uv"), u: material.uniforms };
}

export function createKunpeng(root: T.Group, sheet: T.Texture, reduced: boolean, { pose }: Flight) {
  const body = strip(root, sheet, side, 7),
    tail = strip(root, sheet, wake, 5);
  const wings = [strip(root, sheet, plume, 6), strip(root, sheet, plume, 8)];
  const tip = new T.Vector2(),
    shoulder = new T.Vector2(),
    fluke = new T.Vector2();
  const tips = [new T.Vector2(), new T.Vector2()];
  const shadows = wings.map((w) => {
    const mat = new T.MeshBasicMaterial({
      map: sheet,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.SubtractiveBlending,
    });
    mat.forceSinglePass = true;
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        vec3 ink=texture2D(map,vec2(.140625,.408203125)+vMapUv*vec2(.3125,.263671875)).rgb;
        diffuseColor=vec4(vec3(ink.b*opacity),1.);
      `,
      );
    };
    const mesh = new T.Mesh(w.mesh.geometry, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    root.add(mesh);
    return mesh;
  });
  function update(t: number) {
    const fade = ease(t, RELEASE, RELEASE + 0.16) * (1 - ease(t, HIT + 0.02, HIT + 0.49));
    root.visible = fade > 0;
    if (!root.visible) return;
    const p = pose(t),
      x = p[0]!,
      y = p[1]!,
      angle = degToRad(p[2]!),
      scale = p[3]!,
      span = p[4]!;
    const bank = T.MathUtils.clamp(p[5]!, 0, 1);
    const dx = cos(angle),
      dy = sin(angle);
    shoulder.set(x, y);
    const cool = ease(t, HIT - 0.04, HIT + 0.5);
    body.u.bank!.value = bank;
    body.u.emerge!.value = ease(t, 0.88, 1.53);
    tail.u.emerge!.value = ease(t, 1.32, 1.95);
    body.u.cool!.value = tail.u.cool!.value = cool;
    body.u.fade!.value = fade;
    tail.u.fade!.value = fade * ease(t, 1.26, 1.78);
    const bend = T.MathUtils.clamp(degToRad(pose(t - 0.32)[2]!) - angle, -1.65, 0.5);
    const breath = sin(t * 5.6) * (reduced ? 0.28 : 1);
    // The throat stays rigid, with curvature increasing towards the fluke.
    const length = scale * 17;
    for (let i = 0; i < body.pos.count; i++) {
      const u = body.uv.getX(i),
        v = body.uv.getY(i);
      const f = Math.max(0, 0.59 - u);
      const jaw = ease(u, 0.55, 1) * (1 - bank);
      const along = (u - 0.59 - 0.046 * jaw * jaw) * length;
      const across =
        ((v - 0.5) * (0.36 + (1 - bank) * 0.069 + jaw * 0.062) + f * f * (0.31 * breath - bend * 0.52)) * length;
      body.pos.setXYZ(i, x + dx * along - dy * across, y + dy * along + dx * across, 0);
    }
    body.pos.needsUpdate = true;
    tip.set(
      x + dx * (0.364 - 0.04 * (1 - bank)) * length - dy * 0.08 * length * (1 - bank),
      y + dy * (0.364 - 0.04 * (1 - bank)) * length + dx * 0.08 * length * (1 - bank),
    );
    const offset = 0.19 * length * (0.31 * breath - bend * 0.52);
    fluke.set(x - dx * 0.435 * length - dy * offset, y - dy * 0.435 * length + dx * offset);
    for (let i = 0; i < tail.pos.count; i++) {
      const u = 1 - tail.uv.getX(i),
        v = tail.uv.getY(i);
      // Curl the stardust back into the frame on the last upstroke.
      const a = angle + bend * (0.35 + 0.38 * u) + 0.83 * ease(t, 4.43, 4.87) * u * u;
      const along = (0.18 - (0.78 - 0.26 * ease(t, 4.34, 4.76)) * u) * length;
      const across = ((v - 0.68) * 0.36 + 0.1 * u * sin(6 * t - 6 * u)) * length;
      const py = fluke.y + sin(a) * along + cos(a) * across;
      const edge = Math.max(0, Math.abs(py) - 9.7);
      const tuck = edge - 2.54 * Math.tanh(edge / 2.54);
      tail.pos.setXYZ(i, fluke.x + cos(a) * along - sin(a) * across - 0.55 * tuck, py - Math.sign(py) * tuck, 0);
    }
    tail.pos.needsUpdate = true;
    for (let j = 0; j < 2; j++) {
      const w = wings[j]!,
        sign = j ? -1 : 1;
      const open = ease(t, 1.12, 1.56);
      w.u.fade!.value = fade * open;
      w.u.bank!.value = j ? bank : 0;
      w.u.cool!.value = cool;
      const shadow = shadows[j]!;
      shadow.position.y = -2.2 * scale;
      shadow.material.opacity = fade * open * 0.24;
      const stroke = (t - 1.4) * 4.95;
      const downbeat = ease(t, HIT - 0.19, HIT + 0.07);
      for (let i = 0; i < w.pos.count; i++) {
        // Hinge at the painted shoulder (663,493). Flex reaches the
        // wrist first and the separate trailing feathers last.
        const u = (447 - w.uv.getX(i) * 480) / 421,
          v = (w.uv.getY(i) * 270 - 113) / 421;
        const flap = sin(stroke - u * 1.4 + v * 1.3) * (reduced ? 0.3 : 1);
        const reach = span * (1 + 0.075 * flap) * (1 - 0.14 * (1 - bank) * -sign);
        const sweep = lerp(j ? 0.045 : 0.56, 0.255, bank) + 0.16 * u - 0.205 * flap + 0.32 * (1 - open) + 0.27 * downbeat;
        const out = sign * (0.35 * scale + reach * (u * cos(sweep) + v * sin(sweep)));
        const along = -0.65 * scale + reach * (v * cos(sweep) - u * sin(sweep) + 0.11 * sin(u * Math.PI));
        const px = x + dx * along - dy * out,
          py = y + dy * along + dx * out;
        w.pos.setXYZ(i, px, py, 0.02);
        if (i === 3 * 57 + 3) tips[j]!.set(px, py);
      }
      // Compress a banking wing about its shoulder before a primary
      // can cross the safe frame. Use painted bounds, excluding padding.
      let fit = 1;
      for (let i = 0; i < w.pos.count; i++) {
        if (w.uv.getX(i) < 0.047 || w.uv.getY(i) < 0.12 || w.uv.getY(i) > 0.91) continue;
        const ax = w.pos.getX(i) - x,
          ay = w.pos.getY(i) - y;
        const sx = (21.55 - Math.sign(ax) * x) / Math.max(0.01, Math.abs(ax));
        const sy = (11.68 - Math.sign(ay) * y) / Math.max(0.01, Math.abs(ay));
        fit = Math.min(fit, sx, sy);
      }
      for (let i = 0; i < w.pos.count; i++) {
        w.pos.setXY(i, lerp(x, w.pos.getX(i), fit), lerp(y, w.pos.getY(i), fit));
      }
      tips[j]!.lerp(shoulder, 1 - fit);
      w.pos.needsUpdate = true;
    }
  }
  // Sample the actual moving sockets once. At 40 Hz the cache costs
  // under 9 KiB of coordinate data and supports jumps in either direction.
  const traces: T.Vector2[][] = [[], [], []];
  for (let i = 0; i <= 178; i++) {
    update(1.05 + i / 40);
    traces[0]!.push(tips[0]!.clone());
    traces[1]!.push(tips[1]!.clone());
    traces[2]!.push(fluke.clone());
  }
  function sample(slot: number, time: number, out: T.Vector2) {
    const path = traces[slot]!;
    const f = T.MathUtils.clamp((time - 1.05) * 40, 0, path.length - 1);
    const i = Math.min(Math.floor(f), path.length - 2);
    return out.lerpVectors(path[i]!, path[i + 1]!, f - i);
  }
  return { update, tip, tips, shoulder, fluke, sample };
}
