import * as T from "three";
import { type Flight, smoothFlight, maxBank } from "./kunpeng-flight";
import type { Frame } from "./kunpeng-spine";

const { sin, cos, PI } = Math;
const { smoothstep: ease, lerp } = T.MathUtils;
type Point = [number, number];

// Lay painted brush strokes in span / aft coordinates. Three flights
// of feathers share a bowed leading edge. Each vane curls across its shaft.
function print(tail: boolean, small: boolean, fins = false) {
  const vane: number[] = [],
    mask: number[] = [];
  // Centre of the middle brush in tail-tuft-b, sampled at 10% intervals.
  const centre = [0.5, 0.49, 0.46, 0.425, 0.416, 0.45, 0.514, 0.552, 0.56, 0.556, 0.53];
  let tip = 0;
  const bounds: number[] = [];
  const points: T.Vector3[] = [],
    uv: number[] = [],
    gain: number[] = [],
    indices: number[] = [];
  function stroke(start: Point, mid: Point, end: Point, width: number, power: number, height: number) {
    const path = new T.QuadraticBezierCurve(new T.Vector2(...start), new T.Vector2(...mid), new T.Vector2(...end));
    const steps = (width < 0.03 ? 12 : 20) / (small ? 2 : 1);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps,
        p = path.getPoint(u),
        d = path.getTangent(u);
      const w = width * (0.055 + 0.945 * sin(PI * (0.18 + 0.82 * u)));
      for (let j = 0; j < 7; j++) {
        const k = points.length,
          v = j / 3 - 1;
        points.push(
          new T.Vector3(p.x - v * w * d.y, p.y + v * w * d.x, height + w * (0.24 - 0.31 * v * v) + 0.036 * u * u),
        );
        uv.push(0.076 + 0.924 * u, j / 6);

        const h = Math.min(9, Math.floor(10 * u));
        vane.push(0.1 + 0.81 * u, lerp(centre[h]!, centre[h + 1]!, 10 * u - h) + 0.176 * v);
        mask.push((1 - ease(Math.abs(v), 0.37, 1)) * ease(u, 0, 0.065) * (1 - ease(u, 0.93, 1)));
        gain.push(power * (1 + 0.43 * ease(u, 0.66, 0.94)));
        // Anchor the glint on the last visible fibres, inside the transparent tip.
        if (i === steps - 1 && j === 3 && end[0] > 1.03 && !tip) tip = k;
        // Only the outer row of broad flight feathers can reach the
        // frame edge first. Sample its two sides, skipping fine overprints.
        if (width > 0.03 && (j === 0 || j === 6) && (i === steps || i % 3 === 0)) bounds.push(k);
        if (i && j) indices.push(k - 8, k - 7, k, k - 8, k, k - 1);
      }
    }
  }
  if (tail) {
    stroke([0, -0.06], [0.35, 0.48], [1.08, 0.14], 0.33, 1.73, 0);
    stroke([0, -0.04], [0.32, 0.43], [0.89, 0.37], 0.29, 1.38, 0);
    stroke([0, 0], [0.3, 0.5], [0.36, 0.78], 0.16, 0.7, 0.025);
    stroke([0, -0.21], [0.08, 0.59], [0.16, 1.22], 0.32, 0.89, 0);
  } else {
    // Broad membrane from the shoulder to the wrist.
    stroke([0, 0], [0.34, -0.116], [0.76, 0.07], 0.172, 0.56, -0.018);
    stroke([0, 0], [0.28, -0.175], [0.68, -0.035], 0.101, 2.02, 0.046);
    // The first four tips separate in the wind. The secondaries
    // overlap nearer the shoulder, where they take a shorter stroke.
    const primaries: [Point, Point, Point, number, number][] = [
      [[0.42, -0.08], [0.91, 0.113], [1.04, -0.188], 0.088, 1.82],
      [[0.42, -0.07], [0.88, 0.177], [1.025, -0.036], 0.084, 1.58],
      [[0.4, -0.06], [0.8, 0.24], [0.982, 0.094], 0.085, 1.37],
      [[0.37, -0.04], [0.71, 0.293], [0.902, 0.213], 0.091, 1.55],
      [[0.31, -0.03], [0.62, 0.34], [0.812, 0.281], 0.09, 1.35],
      [[0.26, -0.04], [0.51, 0.353], [0.687, 0.345], 0.091, 1.21],
      [[0.21, -0.03], [0.42, 0.345], [0.562, 0.384], 0.089, 1.44],
      [[0.17, -0.025], [0.32, 0.309], [0.414, 0.383], 0.085, 1.26],
      [[0.12, -0.019], [0.205, 0.285], [0.297, 0.357], 0.085, 1.03],
      [[0.08, -0.01], [0.116, 0.252], [0.17, 0.313], 0.078, 1.22],
    ];
    for (let i = 0; i < primaries.length; i++) {
      const [base, control, end, width, power] = primaries[i]!;
      stroke(base, control, end, width, power, 0.002 * i);
      stroke(base, control, end, width * 0.21, power * 0.92, 0.024 + 0.002 * i);
    }
    const coverts = small ? 6 : 10;
    for (let i = 0; i < coverts; i++) {
      const k = i / (coverts - 1);
      stroke(
        [0.48 - 0.42 * k, -0.083 + 0.052 * k],
        [0.66 - 0.54 * k, -0.013 + 0.18 * k],
        [0.8 - 0.69 * k, 0.028 + 0.19 * sin(k * 2.23)],
        0.082,
        0.86,
        0.045,
      );
    }
    // A narrow spar picked out above the coverts.
    stroke([0.01, 0.03], [0.27, -0.225], [0.71, -0.062], 0.042, 2.4, 0.04);
    stroke([0.035, -0.02], [0.35, -0.163], [0.72, -0.015], 0.048, 0.99, 0.063);
  }
  const chestStart = points.length;
  if (fins) {
    stroke([0, 0], [0.22, 0.58], [0.86, 1], 0.19, 1.65, 0);
    stroke([0, 0], [0.29, 0.34], [0.62, 1.06], 0.145, 1.24, 0.04);
  }
  return { points, uv, gain, indices, vane, mask, tip, chestStart, bounds };
}

export function createPlumage(root: T.Group, plume: T.Texture, tuft: T.Texture, reduced: boolean, flight: Flight) {
  const { motion } = flight;
  const small = flight.size < 1;
  const tips = [new T.Vector2(), new T.Vector2()];
  const wing = print(false, small),
    tail = print(true, small, !flight.solo);
  function batch(pattern: ReturnType<typeof print>, shadow: boolean) {
    const geometry = new T.BufferGeometry();
    const pos = new T.BufferAttribute(new Float32Array(3 * pattern.points.length), 3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute("position", pos);
    geometry.setAttribute("uv", new T.Float32BufferAttribute(pattern.uv, 2));
    geometry.setAttribute("vane", new T.Float32BufferAttribute(pattern.vane, 2));
    geometry.setAttribute("mask", new T.Float32BufferAttribute(pattern.mask, 1));
    geometry.setAttribute("gain", new T.Float32BufferAttribute(pattern.gain, 1));
    geometry.setIndex(pattern.indices);
    const uniforms = {
      tint: { value: flight.tint }, plume: { value: plume }, tuft: { value: tuft },
      fade: { value: 0 }, cool: { value: 0 },
    };
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      premultipliedAlpha: true,
      uniforms,
      vertexShader: `
        attribute float gain, mask;
        attribute vec2 vane;
        varying vec2 st, feather;
        varying float power, weight;
        void main(){
          st=uv; feather=vane; power=gain; weight=mask;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform vec3 tint;
        uniform sampler2D plume, tuft;
        uniform float fade,cool;
        varying vec2 st, feather;
        varying float power, weight;
        void main(){
          vec4 p=texture2D(plume,st);
          float brush=p.r*p.a;
          vec3 pigment=texture2D(tuft,feather).rgb;
          float silk=pigment.r;
          float tip=smoothstep(.62,.98,pigment.b);
          float a=weight*fade*(1.-smoothstep(.0,.39,cool*1.48-.62*brush-.58*silk));
          vec3 blue=vec3(.006,.09,.51), ice=vec3(.81,1.42,2.65);
          vec3 veil=min(vec3(.9),blue*silk*.86${flight.solo ? "" : "*tint"});
          vec3 core=mix(blue,ice,smoothstep(.68,1.,brush))*brush*.48+ice*tip*.44;
          gl_FragColor=vec4((veil+core${flight.solo ? "" : "*tint"})*power*a, min(1.,silk+.6*brush)*a*.86);
        }`,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.name = shadow ? "kunpeng-wing" : "kunpeng-flukes";
    mesh.renderOrder = 7;
    mesh.frustumCulled = false;
    root.add(mesh);
    // A dim projected wash under the leading edge, sharing its deformation.
    if (!shadow || small) return { pos, uniforms, shade: null, upload: pos };
    const shade = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        map: plume,
        color: 0x030b27,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    shade.material.forceSinglePass = true;
    shade.renderOrder = 1;
    shade.frustumCulled = false;
    root.add(shade);
    return { pos, uniforms, shade, upload: pos };
  }
  // Both sides of an escort share fade, material and draw. Keep separate
  // views into one position array, with a single upload after the second side.
  function pair(pattern: ReturnType<typeof print>, shadow: boolean) {
    if (!small) return [batch(pattern, shadow), batch(pattern, shadow)];
    const count = pattern.points.length;
    const both = batch({
      ...pattern,
      points: pattern.points.concat(pattern.points),
      indices: pattern.indices.concat(pattern.indices.map(i => i + count)),
      uv: pattern.uv.concat(pattern.uv), vane: pattern.vane.concat(pattern.vane),
      gain: pattern.gain.concat(pattern.gain), mask: pattern.mask.concat(pattern.mask),
    }, shadow);
    return [0, 1].map(side => ({
      ...both, upload: both.pos,
      pos: new T.BufferAttribute(both.pos.array.subarray(3 * count * side, 3 * count * (side + 1)), 3),
    }));
  }
  const wings = pair(wing, true);
  const flukes = pair(tail, false);
  const p = new T.Vector3(),
    socket = new T.Vector3(),
    delta = new T.Vector3();
  // Anticipate the frame edge instead of scaling a whole wing the instant
  // one feather touches it. Reuse the socket prepass for the clearance data.
  const times: number[] = [];
  const limits: number[][] = [[], []];
  const clearance: T.CubicInterpolant[] = [];
  function clear() {
    clearance.length = times.length = 0;
    for (const values of limits) values.length = 0;
  }
  function finishClearance() {
    for (const wingLimits of limits) {
      const envelope = wingLimits.map((_, i) => {
        let cap = 1;
        for (let j = 0; j < times.length; j++)
          cap = Math.min(cap, wingLimits[j]! + 5 * (times[i]! - times[j]!) ** 2);
        return cap;
      });
      const smooth = envelope.map((_, i) => {
        let total = 0;
        for (let j = -4; j <= 4; j++)
          total += (5 - Math.abs(j)) * envelope[T.MathUtils.clamp(i + j, 0, times.length - 1)]!;
        return total / 25;
      });
      clearance.push(new T.CubicInterpolant(times, smooth, 1, new Float64Array(1)));
    }
  }
  const strength = reduced ? 0.32 : 1;
  function update(
    t: number,
    anchor: Frame,
    stock: Frame,
    scale: number,
    span: number,
    fade: number,
    cool: number,
    socketsOnly: boolean,
  ) {
    const tailRoot = sin(5.4 * t - 6 + flight.phase);
    const tailBeat = smoothFlight ? motion(t)[9]! : 0;
    const stroke = smoothFlight ? motion(t - 0.127) : null;
    const turn = stroke ? stroke[5]! / maxBank : 0;
    const lag = stroke ? stroke[5]! - stroke[8]! : 0;
    const baking = smoothFlight && !clearance.length;
    if (baking) times.push(t);
    const open = ease(t, 1.09, 1.65);
    const down = (smoothFlight ? T.MathUtils.smootherstep : ease)(t, 4.87, 5.19);
    const fold = flight.solo ? 0 : 0.25 * turn * turn + (small ? 0.46 : 0.7) * ease(t, 4.77, 5.14);
    const closing = !small && !flight.solo ? ease(t, 4.79, 5.07) : 0;
    const reach = span * (0.43 + 0.57 * open) * (1 - 0.22 * fold) * (1 - 0.41 * closing);
    const liftAngle = 0.12 - 0.54 * down + 0.4 * (1 - open);
    const sweepAngle = 0.12 + 0.48 * (1 - open) + 0.2 * down;
    for (let j = 0; j < 2; j++) {
      const sign = j ? -1 : 1;
      const { pos, uniforms, shade } = wings[j]!;
      const { centre, forward, up, side } = anchor;
      socket
        .copy(centre)
        .addScaledVector(side, sign * scale * 0.78)
        .addScaledVector(up, 1.04 * scale);
      uniforms.fade.value = fade * open;
      uniforms.cool.value = cool;
      if (shade) {
        shade.position.y = -2.2 * scale;
        shade.material.opacity = fade * open * 0.105 * (1 - cool);
      }
      let fit = clearance[j]?.evaluate(t)[0] ?? 1;
      const inside = sign * turn;
      const beat = 4.42 * (t - 1.36) + 0.12 * sign;
      const tipOnly = socketsOnly && !baking && smoothFlight;
      const outline = baking && !flight.solo;
      const count = outline ? wing.bounds.length : wing.points.length;
      for (let k = tipOnly ? wing.tip : 0; k < count; k++) {
        const i = outline ? wing.bounds[k]! : k;
        const { x, y, z } = wing.points[i]!;
        const flex = ease(x + 0.68 * y, 0.04, 1);
        const flap = (stroke ? lerp(stroke[6]!, stroke[7]!, flex) : sin(beat - 1.73 * x - 2.67 * y)) * strength;
        const angle = 0.39 * flap + liftAngle + flex * (lag * sign + 0.1 * inside + (stroke ? 0.11 * down : 0));
        const sweep = sweepAngle - 0.13 * flap + 0.064 * inside * flex + fold * flex;
        const out = (x * cos(sweep) - y * sin(sweep)) * (1 - 0.08 * inside * flex);
        const aft = x * sin(sweep) + y * cos(sweep);
        const lift = z + 0.073 * sin(PI * x * 1.6) + out * sin(angle);
        delta
          .copy(side)
          .multiplyScalar(sign * out * cos(angle))
          .addScaledVector(up, lift)
          .addScaledVector(forward, -aft)
          .multiplyScalar(reach);
        // Perspective bounds about the shoulder, including the Z component.
        if (!clearance.length) {
          for (let s = -1; s <= 1; s += 2) {
            const dx = s * delta.x + (21.75 * delta.z) / 51;
            const dy = s * delta.y + (11.84 * delta.z) / 51;
            if (dx > 0) fit = Math.min(fit, (21.75 * (1 - socket.z / 51) - s * socket.x) / dx);
            if (dy > 0) fit = Math.min(fit, (11.84 * (1 - socket.z / 51) - s * socket.y) / dy);
          }
        }
        pos.setXYZ(i, delta.x, delta.y, delta.z);
        if (tipOnly) break;
      }
      if (baking) {
        limits[j]!.push(fit);
        continue;
      }
      for (let i = socketsOnly ? wing.tip : 0; i < wing.points.length; i++) {
        p.fromBufferAttribute(pos, i).multiplyScalar(fit).add(socket);
        pos.setXYZ(i, p.x, p.y, p.z);
        if (i === wing.tip) {
          tips[j]!.set(p.x, p.y).multiplyScalar(51 / (51 - p.z));
          if (socketsOnly) break;
        }
      }
      if (socketsOnly) continue;
      if (j || !small) wings[j]!.upload.needsUpdate = true;
      const fin = flukes[j]!;
      fin.uniforms.fade.value = fade * ease(t, 1.51, 1.85);
      fin.uniforms.cool.value = cool;
      for (let i = 0; i < tail.points.length; i++) {
        const { x, y, z } = tail.points[i]!;
        if (i >= tail.chestStart) {
          const fan = 0.72 + 0.23 * strength * sin(flight.frequency * t - y + flight.phase) - 0.41 * down;
          p.copy(centre)
            .addScaledVector(side, sign * scale * (1.42 + x * 3.8 * fan))
            .addScaledVector(forward, scale * (0.5 - y * (4.6 - fan)))
            .addScaledVector(up, scale * (-0.88 - x * 1.45 + z));
          fin.pos.setXYZ(i, p.x, p.y, p.z);
          continue;
        }
        const flick = stroke ? lerp(tailRoot, tailBeat, y) : sin(t * 5 - y * 2);
        const lift = z + (flight.solo ? 0.28 : 0.52) * y * flick * strength;
        p.copy(stock.centre)
          .addScaledVector(stock.side, sign * x * 3.1 * scale)
          .addScaledVector(stock.forward, -y * 3.2 * scale)
          .addScaledVector(stock.up, lift * scale * 3);
        fin.pos.setXYZ(i, p.x, p.y, p.z);
      }
      if (j || !small) fin.upload.needsUpdate = true;
    }
  }
  return { update, tips, clear, finishClearance };
}
