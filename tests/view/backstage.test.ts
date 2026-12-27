import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createBackstage, FULL_MS, MAX_DELAY_MS, POLITE_LOSS, POLITE_MS, type FrameClock } from "../../src/view/backstage";
import { neckTube, type NeckTile } from "../../src/view/neck-tube";
import { roughnessPicture, splitGlb } from "../../src/view/glb-unpack";
import { taotieCauldron } from "../../src/view/taotie-cauldron";
import { uploadBehind } from "../../src/view/upload-behind";

afterEach(() => vi.unstubAllGlobals());

/** Frames and tasks run by hand; `now` moves only when a job says it took time. */
function manual() {
  let now = 0;
  const frames: ((at: number) => void)[] = [], tasks: (() => void)[] = [];
  const clock: FrameClock = { now: () => now, frame: run => { frames.push(run); }, task: run => { tasks.push(run); } };
  const settle = async () => { for (let i = 0; i < 80; i++) await null; };
  return { clock, spend(ms: number) { now += ms; },
    async frame(gap = 1000 / 60) {
      now = Math.max(now, Math.floor(now / gap + 1e-6) * gap + gap);
      for (const run of frames.splice(0)) run(now);
      while (tasks.length) { tasks.shift()!(); await settle(); }
    } };
}

it("shares one slice a frame between every loader, and gives way while the player is busy", async () => {
  const { clock, spend, frame } = manual(), share = createBackstage(clock), done: string[] = [];
  const work = function* (name: string) { for (let i = 0; i < 12; i++) { spend(1); done.push(name); yield; } };
  const all = Promise.all([share.steps(work("a")), share.steps(work("b"))]);
  await frame(); expect(done.length).toBeLessThanOrEqual(FULL_MS); expect(done.length).toBeGreaterThanOrEqual(FULL_MS - 1);
  let before = done.length; share.player = () => true;
  await frame(); expect(done.length - before).toBeLessThanOrEqual(POLITE_MS); expect(done.length).toBeGreaterThan(before);
  // The bosses are due: the full slice again, whatever the player does.
  before = done.length; share.urgent = true;
  await frame(); expect(done.length - before).toBeGreaterThanOrEqual(FULL_MS - 1);
  for (let i = 0; i < 8; i++) await frame();
  await all; expect(done).toHaveLength(24);
  expect(share.stats.maxFrameMs).toBeLessThanOrEqual(FULL_MS);
});

it("never gives way for more than five seconds in all", async () => {
  const { clock, spend, frame } = manual(), share = createBackstage(clock);
  share.player = () => true;
  let steps = 0, stop = false;
  const all = share.steps((function* () { while (!stop) { spend(1); steps++; yield; } })());
  const perFrame: number[] = [];
  for (let i = 0; i < 600; i++) { const before = steps; await frame(); perFrame.push(steps - before); }
  stop = true; await frame(); await all;
  const polite = perFrame.filter(n => n <= POLITE_MS).length;
  expect(polite * (1000 / 60) * POLITE_LOSS).toBeGreaterThan(MAX_DELAY_MS - 200);
  expect(share.stats.delayedMs).toBeLessThanOrEqual(MAX_DELAY_MS + 20);
  expect(perFrame.slice(-50).every(n => n >= FULL_MS - 1)).toBe(true);
});

it("leaves one slice out after a late frame, so the GPU catches up", async () => {
  const { clock, spend, frame } = manual(), share = createBackstage(clock);
  let steps = 0;
  const all = share.steps((function* () { for (let i = 0; i < 40; i++) { spend(1); steps++; yield; } })());
  await frame(); const first = steps;
  await frame(50); expect(steps).toBe(first);
  await frame(); expect(steps).toBeGreaterThan(first);
  for (let i = 0; i < 12; i++) await frame();
  await all;
});

/** The build before xa210, on three's own calls. */
function threeTube(piece: THREE.BufferGeometry, tiles: readonly NeckTile[], { pieceH, vPhase, total, visibleFrom, sleeve, k }: { pieceH: number; vPhase: number; total: number; visibleFrom: number; sleeve: number; k: number }) {
  const geometry = mergeVertices(mergeGeometries(tiles.map(({ c, top, h }) => {
    const g = piece.clone().scale(1, h / pieceH, 1).translate(0, top - h, 0), uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) + c + vPhase);
    if (c < 0) { const p = g.getAttribute("position") as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, Math.min(p.getY(i), total + sleeve)); }
    return g;
  }))!, 1e-5);
  const position = geometry.getAttribute("position") as THREE.BufferAttribute, rest = new Float32Array(position.array.length);
  const sculpt = geometry.morphAttributes.position![0] as THREE.BufferAttribute, { clamp, smoothstep } = THREE.MathUtils;
  let radius = 0;
  for (let v = 0; v < position.count; v++) {
    const y = position.getY(v), u = clamp((y - visibleFrom) / (total - visibleFrom), 0, 1);
    const taper = (1 + .4 * (1 - smoothstep(u, 0, .9))) * (1 - .3 * smoothstep(y, total, total + sleeve)), w = 1 - smoothstep(y, total - .24, total - .02);
    const x = position.getX(v) + sculpt.getX(v) * w, z = position.getZ(v) + sculpt.getZ(v) * w;
    rest[v * 3] = x * k * taper; rest[v * 3 + 1] = Math.max(0, y) * k; rest[v * 3 + 2] = z * k * taper;
    if (y > total - .01 && y <= total) radius = Math.max(radius, Math.hypot(position.getX(v), position.getZ(v)));
  }
  geometry.morphAttributes = {};
  (position.array as Float32Array).set(rest); geometry.computeVertexNormals();
  return { geometry, rest, radius };
}

it.each([[3, 40], [9.5, 40], [10.7, 260]])("welds a neck of %s tiles' length into the very numbers three gave", (total, around) => {
  const tube = new THREE.CylinderGeometry(.31, .34, 1.07, around, 8, true); tube.deleteAttribute("normal"); tube.clearGroups();
  const position = tube.getAttribute("position") as THREE.BufferAttribute, sculpt = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) { const a = Math.sin(i * 1.7) * .02; position.setXYZ(i, position.getX(i) * (1 + a), position.getY(i), position.getZ(i) * (1 - a)); sculpt.set([Math.sin(i) * .03, .01, Math.cos(i * 2.3) * .03], i * 3); }
  tube.morphAttributes.position = [new THREE.BufferAttribute(sculpt, 3)];
  tube.computeBoundingBox(); tube.translate(0, -tube.boundingBox!.min.y, 0).scale(1, 1.083, 1); tube.computeBoundingBox();
  const pieceH = tube.boundingBox!.max.y - tube.boundingBox!.min.y, n = Math.ceil(total / pieceH);
  const tiles: NeckTile[] = [{ c: -1, top: total + pieceH, h: pieceH }];
  for (let c = 0, top = total; top > -pieceH && c < 4 * n; c++) { const h = pieceH * (1 + .4 * THREE.MathUtils.smoothstep(c, 0, 5)); tiles.push({ c, top, h }); top -= h; }
  const shape = { pieceH, vPhase: .618, total, visibleFrom: total - 2.26, sleeve: .06, k: 6.93 };
  const before = threeTube(tube, tiles, shape);
  const after = neckTube({ position: position.array as Float32Array, uv: tube.getAttribute("uv").array as Float32Array, index: Uint32Array.from(tube.index!.array), sculpt, tiles, ...shape });
  const same = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.prototype.every.call(a, (x: number, i: number) => x === b[i]);
  expect(after.index.constructor).toBe(before.geometry.index!.array.constructor);
  expect([same(after.index, before.geometry.index!.array), same(after.rest, before.rest), same(after.uv, before.geometry.getAttribute("uv").array), same(after.normal, before.geometry.getAttribute("normal").array)]).toEqual([true, true, true, true]);
  expect(after.radius).toBe(before.radius);
});

function glb(json: object, body: Uint8Array): ArrayBuffer {
  const text = new TextEncoder().encode(JSON.stringify(json).padEnd(Math.ceil(JSON.stringify(json).length / 4) * 4)), out = new Uint8Array(28 + text.length + body.length), view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, out.length, true); view.setUint32(12, text.length, true); view.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20); view.setUint32(20 + text.length, body.length, true); view.setUint32(24 + text.length, 0x004e4942, true); out.set(body, 28 + text.length);
  return out.buffer;
}

it("takes the pictures out of a GLB and leaves the geometry readable", async () => {
  const position = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), body = new Uint8Array(40 + 36);
  body.fill(7, 0, 40); body.set(new Uint8Array(position.buffer), 40);
  const file = glb({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { metallicRoughnessTexture: { index: 0 } } }], textures: [{ source: 0 }], images: [{ bufferView: 0, mimeType: "image/png" }],
    accessors: [{ bufferView: 1, componentType: 5126, count: 3, type: "VEC3" }], bufferViews: [{ buffer: 0, byteLength: 40 }, { buffer: 0, byteOffset: 40, byteLength: 36 }], buffers: [{ byteLength: 76 }] }, body);
  const parts = splitGlb(file)!;
  expect(parts.images).toEqual([{ mime: "image/png", at: expect.any(Number), length: 40 }]);
  expect(new Uint8Array(file, parts.images[0]!.at, 40)).toEqual(body.subarray(0, 40));
  expect(roughnessPicture(parts.json)).toBe(0);
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js"), loader = new GLTFLoader(), picture = new THREE.Texture();
  vi.stubGlobal("self", globalThis);
  // The parser must keep serving pictures from this cache, or the boss loader would ask for bytes that are gone.
  loader.register(parser => { (parser as unknown as { sourceCache: Record<number, Promise<THREE.Texture>> }).sourceCache[0] = Promise.resolve(picture); return { name: "test" }; });
  const mesh = (await loader.parseAsync(parts.glb, "")).scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  expect([...mesh.geometry.getAttribute("position").array]).toEqual([...position]);
  expect(mesh.material.roughnessMap!.source).toBe(picture.source);
  expect(splitGlb(new ArrayBuffer(64))).toBeNull();
});

it("extracts the same cauldron as the whole-body copy did", () => {
  const geometry = new THREE.SphereGeometry(1, 24, 16), n = geometry.getAttribute("position").count;
  const bones = [new THREE.Bone(), new THREE.Bone()]; bones[0]!.name = "body"; bones[1]!.name = "cauldron";
  geometry.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : Math.floor(i / 4) % 200 < 120 ? 1 : 0), 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : 1), 4));
  const mesh = new THREE.SkinnedMesh(geometry); mesh.add(bones[0]!); mesh.bind(new THREE.Skeleton(bones));
  const joints = geometry.getAttribute("skinIndex"), index = geometry.index!, picked: number[] = [];
  for (let t = 0; t < index.count; t += 3) { const c = [index.getX(t), index.getX(t + 1), index.getX(t + 2)]; if (c.every(v => joints.getX(v) === 1)) picked.push(...c); }
  const subset = geometry.clone(); subset.setIndex(picked);
  const before = subset.toNonIndexed(); before.deleteAttribute("skinIndex"); before.deleteAttribute("skinWeight"); before.computeBoundingBox();
  const size = before.boundingBox!.getSize(new THREE.Vector3()), centre = before.boundingBox!.getCenter(new THREE.Vector3());
  before.translate(-centre.x, -centre.y, -centre.z); before.scale(2.8 / size.x, 2.8 / size.x, 2.8 / size.x);
  const after = taotieCauldron(mesh);
  expect(Object.keys(after.attributes)).toEqual(Object.keys(before.attributes));
  for (const name of Object.keys(before.attributes)) expect(after.getAttribute(name).array).toEqual(before.getAttribute(name).array);
  expect(after.index).toBeNull();
});

/** A renderer that keeps three's bookkeeping of storage and versions, and a context that keeps the rows it is sent. */
function gpu(calls: (kind: string, args: unknown[]) => void) {
  const { clock, frame } = manual(), share = createBackstage(clock), info = { memory: { textures: 0 } }, held = new Map<unknown, Record<string, unknown>>();
  const properties = { get: (o: unknown) => { let p = held.get(o); if (!p) held.set(o, p = {}); return p; }, has: (o: unknown) => held.has(o) };
  const context = new Proxy({} as Record<string, unknown>, { get: (_, name: string) => /^[A-Z]/.test(name) ? name : (...args: unknown[]) => calls(name, args) });
  const gl = { info, properties, extensions: { get: () => ({ COMPRESSED_RGBA_ASTC_4x4_KHR: 1, COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR: 2 }), has: () => true }, capabilities: { maxTextureSize: 8192 }, getContext: () => context,
    state: { bindTexture: vi.fn(), unbindTexture: vi.fn() },
    initTexture: vi.fn((t: THREE.Texture) => {
      const p = properties.get(t), s = properties.get(t.source);
      if (!p.__webglTexture) { if (!s.handle) { s.handle = {}; info.memory.textures++; } p.__webglTexture = s.handle; }
      if (s.__version !== t.source.version && t.source.dataReady) calls("whole", [t]);
      s.__version = t.source.version; p.__version = t.version;
    }) } as unknown as THREE.WebGLRenderer;
  return { share, frame, gl, async upload(t: THREE.Texture) {
    let ready = false; const job = uploadBehind(gl, t, share).finally(() => { ready = true; });
    let frames = 0; while (!ready && frames < 200) { await frame(); await new Promise(resolve => setTimeout(resolve, 0)); frames++; }
    await job; return frames;
  } };
}

it("sends a compressed map in block rows that rebuild every level, and never sends shared pixels twice", async () => {
  const mip = (size: number) => ({ width: size, height: size, data: Uint8Array.from({ length: Math.ceil(size / 4) ** 2 * 16 }, (_, i) => i * 31 + size) });
  const mips = [1024, 512, 256, 128, 64, 32, 16, 8, 4, 2, 1].map(mip), texture = new THREE.CompressedTexture(mips, 1024, 1024, THREE.RGBA_ASTC_4x4_Format);
  texture.needsUpdate = true;
  const got = mips.map(m => new Uint8Array(m.data.length)), sizes: number[] = [];
  const { upload } = gpu((name, args) => {
    if (name === "whole") throw Error("sent whole");
    if (name !== "compressedTexSubImage2D") return;
    const [, level, x, y, w, h, , data] = args as [string, number, number, number, number, number, number, Uint8Array];
    expect([x, w, y % 4]).toEqual([0, mips[level]!.width, 0]); expect(y + h).toBeLessThanOrEqual(mips[level]!.height);
    got[level]!.set(data, y / 4 * Math.ceil(w / 4) * 16); sizes.push(data.byteLength);
  });
  await upload(texture);
  expect(got.every((level, i) => level.every((byte, j) => byte === mips[i]!.data[j]))).toBe(true);
  expect(Math.max(...sizes)).toBeLessThanOrEqual(512 * 1024); expect(texture.source.dataReady).toBe(true);
  // A clone marks the shared source as changed; the picture is the same one.
  const sent = sizes.length, twin = texture.clone(); twin.needsUpdate = true;
  await upload(twin); expect(sizes).toHaveLength(sent);
});

it("sends packed channels row by row, builds the chain last, and spreads the bytes over frames", async () => {
  const data = Uint8Array.from({ length: 4096 * 4096 * 2 }, (_, i) => i * 7), texture = new THREE.DataTexture(data, 4096, 4096, THREE.RGFormat);
  texture.generateMipmaps = true; texture.unpackAlignment = 1; texture.needsUpdate = true;
  let next = 0, chains = 0, same = true;
  const { upload } = gpu((name, args) => {
    if (name === "generateMipmap") { chains++; expect(next).toBe(4096); }
    if (name !== "texSubImage2D") return;
    const [, , x, y, w, h, , , rows] = args as [string, number, number, number, number, number, string, string, Uint8Array];
    expect([x, y, w, rows.byteLength]).toEqual([0, next, 4096, h * 4096 * 2]);
    for (let i = 0; i < rows.length; i += 997) same &&= rows[i] === data[y * 8192 + i];
    next = y + h;
  });
  // 32 MB at 8 MB a frame, though no step takes measurable time here.
  expect(await upload(texture)).toBeGreaterThanOrEqual(4);
  expect([next, chains, same]).toEqual([4096, 1, true]);
});

it("lets three replace a picture that really changed", async () => {
  const whole = vi.fn(), { upload } = gpu(name => { if (name === "whole") whole(); });
  const texture = new THREE.DataTexture(new Uint8Array(512 * 512 * 4), 512, 512); texture.needsUpdate = true;
  await upload(texture); expect(whole).not.toHaveBeenCalled();
  texture.needsUpdate = true;
  await upload(texture); expect(whole).toHaveBeenCalledOnce();
});
