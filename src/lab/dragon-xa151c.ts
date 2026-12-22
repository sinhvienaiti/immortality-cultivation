/** Four painted wings on the original xa151 centreline. Coordinates of the
 * brush strokes below are metres aft and outboard in the ribbon's plane. */
import * as T from "three";
import { pearl, IMPACT, type createFlight } from "./dragon-xa151-flight";

const smooth = T.MathUtils.smoothstep;
type Flight = ReturnType<typeof createFlight>;

// Lay out the brush strokes once. The long leading edge turns at the wrist,
// where the membrane fans back into separately flexing fingers.
function wingPrint() {
  const points: T.Vector2[] = [], uv: number[] = [], paint: number[] = [], indices: number[] = [];
  function stroke(width: number, gain: number, path: [number, number][]) {
    const curve = new T.SplineCurve(path.map(([x, y]) => new T.Vector2(x, y)));
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const u = i / n, p = curve.getPointAt(u), t = curve.getTangentAt(u);
      const k = points.length;
      for (const sign of [-1, 1]) {
        points.push(new T.Vector2(p.x - sign * t.y * width, p.y + sign * t.x * width));
        uv.push(0.074 + 0.926 * u, (sign + 1) / 2);
        paint.push(gain);
      }
      if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  // One broad wisp between neighbouring spars, ending short of their tips.
  stroke(1.21, 0.43, [[-0.54, 3.08], [0.55, 3.66], [1.74, 3.88], [4.44, 4.29]]);
  stroke(1.15, 0.40, [[-0.54, 3.08], [0.72, 3.07], [1.84, 2.88], [3.90, 2.80]]);
  stroke(1.03, 0.35, [[-0.54, 3.08], [0.52, 2.44], [1.62, 1.86], [3.26, 1.44]]);
  stroke(0.82, 0.35, [[0, 0], [0.41, 1.1], [0.24, 2.06], [-0.5, 3.26]]);
  stroke(0.53, 1.45, [[0, 0], [0.16, 1.33], [-0.5, 2.76], [-1.08, 3.86]]);
  stroke(0.48, 1.46, [[-0.72, 3.05], [0.65, 4.17], [2.53, 4.63], [5.24, 5.88]]);
  stroke(0.30, 1.05, [[-0.72, 3.05], [1.11, 3.44], [2.91, 3.39], [4.86, 3.91]]);
  stroke(0.27, 0.93, [[-0.72, 3.05], [1.17, 2.64], [2.56, 2.13], [4.04, 2.24]]);
  stroke(0.23, 0.72, [[-0.72, 3.05], [0.78, 1.54], [2.07, 0.94], [3.35, 0.69]]);
  // Fold the same painted fibres into the short scallops of the trailing edge.
  stroke(0.23, 0.59, [[4.98, 5.70], [4.18, 4.97], [4.09, 4.42], [4.74, 3.89]]);
  stroke(0.20, 0.56, [[4.74, 3.89], [3.87, 3.40], [3.54, 2.77], [3.99, 2.23]]);
  stroke(0.19, 0.52, [[3.99, 2.23], [3.27, 1.96], [2.91, 1.41], [3.30, 0.72]]);
  return { points, uv, paint, indices };
}

export function createWings(group: T.Group, flight: Flight, art: Record<string, T.Texture>, reduced: boolean) {
  const print = wingPrint(), count = print.points.length;
  const geo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(count * 4 * 3), 3).setUsage(T.DynamicDrawUsage);
  const opacity = new T.BufferAttribute(new Float32Array(count * 4), 1).setUsage(T.DynamicDrawUsage);
  const slots = [0, 1, 2, 3];
  geo.setAttribute("position", pos);
  geo.setAttribute("opacity", opacity);
  geo.setAttribute("uv", new T.Float32BufferAttribute(slots.flatMap(() => print.uv), 2));
  geo.setAttribute("paint", new T.Float32BufferAttribute(slots.flatMap(() => print.paint), 1));
  geo.setIndex(slots.flatMap((slot) => print.indices.map(i => i + slot * count)));
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    uniforms: {
      plume: { value: art.plume }, tuft: { value: art.tuft },
      mid: { value: flight.mid }, hot: { value: flight.hot },
    },
    vertexShader: `
      attribute float opacity, paint;
      varying vec2 st, ink;
      void main() {
        st = uv;
        ink = vec2(opacity, paint);
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D plume, tuft;
      uniform vec3 mid, hot;
      varying vec2 st, ink;
      void main() {
        vec4 a = texture2D(plume, st);
        float silk = texture2D(tuft, st).r;
        float brush = a.a * a.r;
        vec3 veil = min(vec3(.9), mid * silk * ink.y * .85);
        vec3 rim = mix(mid, hot, brush * .85) * brush * brush;
        // The broad membrane strokes use the lower gains.
        if (ink.y < .5) rim = mid * brush * .40;
        gl_FragColor = vec4(veil + rim * ink.y, ink.x);
      }`,
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(geo, material);
  mesh.name = "xa151c-wings";
  mesh.renderOrder = 6; // above the wind, behind both bodies
  mesh.frustumCulled = false;
  group.add(mesh);

  const aft = new T.Vector3(), outward = new T.Vector3(), eye = new T.Vector3();
  const screen = new T.Vector3(), delta = new T.Vector3();
  const { spine, side, reach, fade } = flight;
  const last = spine.length - 1;
  function update(t: number, camera: T.Camera, enabled: boolean) {
    const fold = smooth(t, IMPACT - 0.28, IMPACT + 0.12);
    mesh.visible = enabled && fade.value > 0 && reach.value > 0.24 && fold < 1;
    if (!mesh.visible) return;
    const active = reach.value > 0.56 ? 4 : 2;
    geo.setDrawRange(0, active * print.indices.length);
    for (let slot = 0; slot < active; slot++) {
      const rear = slot >= 2, sign = slot % 2 ? 1 : -1;
      const at = rear ? 0.56 : 0.24, j = Math.round(last * at);
      const p = spine[j]!;
      eye.subVectors(camera.position, p).normalize();
      aft.subVectors(spine[j + 14]!, spine[j - 14]!);
      outward.crossVectors(aft, eye).normalize().multiplyScalar(sign);
      aft.addScaledVector(eye, -aft.dot(eye)).normalize();
      const open = smooth(reach.value, at, at + 0.18) * (1 - fold);
      // Fold the inward wing slightly when its longest finger would brush
      // the pearl. Project the pearl onto this wing's plane along its view ray.
      delta.subVectors(pearl, camera.position);
      const depth = -eye.dot(delta);
      delta.multiplyScalar(p.distanceTo(camera.position) / Math.max(0.01, depth)).add(camera.position).sub(p);
      const inward = smooth(delta.dot(outward), 1, 3.5);
      const nearTip = 1 - smooth(Math.abs(delta.dot(aft) - 3), 1, 4.8);
      const clearance = 1 - 0.27 * inward * nearTip * (1 - smooth(delta.dot(outward), 4.7, 7.2));
      const scale = (rear ? 0.56 : clearance) * (0.35 + 0.65 * open);
      // Compress the upstroke at the far edge. Compare the actual wing plane
      // to the camera's top edge, leaving the camera and the flight untouched.
      screen.copy(p).applyMatrix4(camera.matrixWorldInverse);
      const room = -screen.z / camera.projectionMatrix.elements[5]! - screen.y;
      const up = delta.setFromMatrixColumn(camera.matrixWorld, 1);
      const rise = 5.65 * (Math.max(0, outward.dot(up)) + Math.max(0, aft.dot(up)));
      // On the inside of a turn shorten the fingers before they cross the waist.
      const bend = delta.subVectors(spine[j + 40]!, p).dot(outward);
      const sweep = 1 - 0.39 * smooth(bend, 0.12, 1.8);
      const tuck = T.MathUtils.clamp((room - 0.38) / Math.max(0.1, rise * scale), 0.26, 1);
      const beat = 4.6 * (t - (rear ? 0.05 : 0)) + side * 0.32;
      for (let i = 0; i < count; i++) {
        const { x, y } = print.points[i]!;
        const flap = Math.sin(beat - 0.16 * y - 0.11 * x) * (reduced ? 0.3 : 1);
        const span = y * scale * tuck * (0.78 + 0.18 * flap);
        const back = (x * sweep + y * (0.05 - 0.115 * flap)) * scale * (0.55 + 0.45 * tuck);
        const k = slot * count + i;
        delta.copy(p).addScaledVector(aft, back).addScaledVector(outward, span);
        // Keep the painted tip above ground along the same camera ray.
        if (delta.y < 0.6) delta.lerp(camera.position, (0.6 - delta.y) / (camera.position.y - delta.y));
        pos.setXYZ(k, delta.x, delta.y, delta.z);
        opacity.setX(k, open * fade.value * (rear ? 0.77 : 0.85));
      }
    }
    pos.needsUpdate = opacity.needsUpdate = true;
  }
  return { update };
}
