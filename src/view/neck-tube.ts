/**
 * One Xiangliu neck, from the sculpted tile to the finished tube: the tiles stacked end to end, equal vertices welded
 * (three's mergeVertices, tolerance 1e-5), the taper, the sculpted form and the normals. Plain arrays only, so a worker
 * can do it: nine necks took 40 to 170 ms each on the main thread. The numbers are the ones three's own calls give.
 */
export interface NeckTile { c: number; top: number; h: number }
export interface NeckTubeInput {
  /** The tile, scaled and standing on y = 0: xyz, uv, corners, and the sculpt's xyz offsets when it has them. */
  position: Float32Array; uv: Float32Array; index: Uint16Array | Uint32Array; sculpt: Float32Array | null;
  tiles: readonly NeckTile[]; pieceH: number; vPhase: number;
  total: number; visibleFrom: number; sleeve: number; k: number;
}
export interface NeckTube { rest: Float32Array<ArrayBuffer>; uv: Float32Array<ArrayBuffer>; normal: Float32Array<ArrayBuffer>; index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>; radius: number }

const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));
function smoothstep(x: number, min: number, max: number): number {
  if (x <= min) return 0;
  if (x >= max) return 1;
  x = (x - min) / (max - min);
  return x * x * (3 - 2 * x);
}

export function neckTube(input: NeckTubeInput): NeckTube {
  const { tiles, pieceH, vPhase, total, visibleFrom, sleeve, k } = input, count = input.position.length / 3, corners = input.index.length;
  const position = new Float32Array(tiles.length * count * 3), uv = new Float32Array(tiles.length * count * 2);
  const sculpt = input.sculpt ? new Float32Array(tiles.length * count * 3) : null;
  tiles.forEach(({ c, top, h }, tile) => {
    const stretch = h / pieceH, at = tile * count;
    for (let v = 0; v < count; v++) {
      const p = (at + v) * 3, t = (at + v) * 2;
      position[p] = input.position[v * 3]!;
      // Scale, store, then move: each step rounds to 32 bits, as the geometry's own calls do.
      position[p + 1] = stretch * input.position[v * 3 + 1]!;
      position[p + 1] = position[p + 1]! + (top - h);
      if (c < 0) position[p + 1] = Math.min(position[p + 1]!, total + sleeve);
      position[p + 2] = input.position[v * 3 + 2]!;
      uv[t] = input.uv[v * 2]!; uv[t + 1] = input.uv[v * 2 + 1]! + c + vPhase; // glTF V is flipped: continue downward
      if (sculpt) for (let n = 0; n < 3; n++) sculpt[p + n] = input.sculpt![v * 3 + n]!;
    }
  });
  // Weld: the first vertex of each rounded (position, uv) keeps its values, in the order the triangles meet them.
  const scale = Math.pow(10, Math.log10(1 / 1e-5)), half = 1e-5 * .5 * scale;
  const seen = new Map<string, number>(), first: number[] = [], order = new Uint32Array(tiles.length * corners);
  for (let tile = 0; tile < tiles.length; tile++) for (let i = 0; i < corners; i++) {
    const v = input.index[i]! + tile * count, p = v * 3, t = v * 2;
    const key = `${~~(position[p]! * scale + half)},${~~(position[p + 1]! * scale + half)},${~~(position[p + 2]! * scale + half)},${~~(uv[t]! * scale + half)},${~~(uv[t + 1]! * scale + half)}`;
    let at = seen.get(key);
    if (at === undefined) { at = first.length; seen.set(key, at); first.push(v); }
    order[tile * corners + i] = at;
  }
  const n = first.length, rest = new Float32Array(n * 3), welded = new Float32Array(n * 2), normal = new Float32Array(n * 3);
  let radius = 0;
  for (let i = 0; i < n; i++) {
    const v = first[i]!, px = position[v * 3]!, y = position[v * 3 + 1]!, pz = position[v * 3 + 2]!;
    // Below the joint ≥ the stub: exactly the stub's section at the head, thickening smoothly to +40 % at the pit.
    const u = clamp((y - visibleFrom) / (total - visibleFrom), 0, 1);
    const taper = (1 + .4 * (1 - smoothstep(u, 0, .9))) * (1 - .3 * smoothstep(y, total, total + sleeve));
    // The sculpted form fades in below the collar so the joint ring still equals the head stub.
    const w = 1 - smoothstep(y, total - .24, total - .02);
    const x = px + (sculpt ? sculpt[v * 3]! * w : 0), z = pz + (sculpt ? sculpt[v * 3 + 2]! * w : 0);
    rest[i * 3] = x * k * taper; rest[i * 3 + 1] = Math.max(0, y) * k; rest[i * 3 + 2] = z * k * taper;
    if (y > total - .01 && y <= total) radius = Math.max(radius, Math.hypot(px, pz));
    welded[i * 2] = uv[v * 2]!; welded[i * 2 + 1] = uv[v * 2 + 1]!;
  }
  // Normals from the sculpted rest shape (keel and scute steps shade as form): computeVertexNormals, step for step.
  for (let i = 0; i < order.length; i += 3) {
    const a = order[i]! * 3, b = order[i + 1]! * 3, c = order[i + 2]! * 3;
    const cx = rest[c]! - rest[b]!, cy = rest[c + 1]! - rest[b + 1]!, cz = rest[c + 2]! - rest[b + 2]!;
    const ax = rest[a]! - rest[b]!, ay = rest[a + 1]! - rest[b + 1]!, az = rest[a + 2]! - rest[b + 2]!;
    const x = cy * az - cz * ay, y = cz * ax - cx * az, z = cx * ay - cy * ax;
    // All three are read before any is written, so a corner used twice keeps the last sum.
    const sums = [normal[a]! + x, normal[a + 1]! + y, normal[a + 2]! + z, normal[b]! + x, normal[b + 1]! + y, normal[b + 2]! + z, normal[c]! + x, normal[c + 1]! + y, normal[c + 2]! + z];
    for (let j = 0; j < 3; j++) { normal[a + j] = sums[j]!; }
    for (let j = 0; j < 3; j++) { normal[b + j] = sums[3 + j]!; }
    for (let j = 0; j < 3; j++) { normal[c + j] = sums[6 + j]!; }
  }
  for (let i = 0; i < normal.length; i += 3) {
    const x = normal[i]!, y = normal[i + 1]!, z = normal[i + 2]!, inverse = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    normal[i] = x * inverse; normal[i + 1] = y * inverse; normal[i + 2] = z * inverse;
  }
  return { rest, uv: welded, normal, index: n > 65535 ? order : Uint16Array.from(order), radius };
}
