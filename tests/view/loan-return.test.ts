import * as T from "three";
import { expect, it, vi } from "vitest";
import { disposePrivate, forMatch, joinMatchResources, ownedElsewhere } from "../../src/view/match-resources";
import { ForgeView, type ForgeLook } from "../../src/view/skills/forge/view";
import { uploadBehind } from "../../src/view/upload-behind";
import { backstage } from "../../src/view/backstage";
import { arena, fixtures } from "./lifecycle/exit";
import { openSkill } from "./lifecycle/open-skill";
import { buildNoise } from "../../src/view/skills/forge/sword-guard-v17-kit";
import { createTaotieFilms } from "../../src/view/taotie-films";
import { createSkillStage } from "../../src/view/skill-stage";

fixtures();

it("returns reused uniform after FX exits before the borrowing tree", () => {
  const leave = joinMatchResources(), map = forMatch(new T.Texture()), free = vi.spyOn(map, "dispose");
  const uniform = { value: map };
  leave();
  const next = joinMatchResources(), last = joinMatchResources();
  next();
  expect(free).toHaveBeenCalledOnce();
  last();
  disposePrivate(uniform.value);
  disposePrivate(uniform.value);
  expect(free).toHaveBeenCalledTimes(2);
  const external = ownedElsewhere(new T.Texture()), freeExternal = vi.spyOn(external, "dispose");
  disposePrivate(external);
  expect(freeExternal).not.toHaveBeenCalled();
});

it("keeps a new match opened by a dispose listener out of the old drain", () => {
  const leave = joinMatchResources(), map = forMatch(new T.Texture()), other = new T.Texture();
  const free = vi.spyOn(other, "dispose");
  let stop!: () => void;
  map.addEventListener("dispose", () => { stop = joinMatchResources(); forMatch(other); });
  leave();
  try { expect(free).not.toHaveBeenCalled(); }
  finally { stop(); }
  expect(free).toHaveBeenCalledOnce();
});

it("returns cached grain after a real Meteor Fall borrows it without building it", async () => {
  const leave = joinMatchResources(), map = buildNoise(), free = vi.spyOn(map, "dispose");
  leave();
  const f = arena(), view = openSkill(f, "thien-thach");
  try {
    await view.ready;
    expect(f.gpu.live.has(map)).toBe(true);
    f.stage.dispose();
    view.close();
    expect(f.gpu.live.has(map)).toBe(false);
    expect(free).toHaveBeenCalledTimes(2);
  } finally { f.dispose(); }
});

it("cannot drop the next stage's dim when the old boss arrives late", async () => {
  const f = arena(), mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  const films = createTaotieFilms(f.renderer, mesh, { mouth: mesh, cauldron: mesh }, mesh.material, mesh.geometry,
    { reduced: () => false, cue() {}, shake() {} });
  f.stage.dispose();
  const next = createSkillStage(f.renderer), drop = vi.spyOn(next.dim, "drop");
  try {
    films.dispose();
    await films.ready;
    expect(drop).not.toHaveBeenCalledWith("taotie");
  } finally { next.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); f.dispose(); }
});

it("detaches a Meteor Fall scene hook before a held warm returns", async () => {
  const f = arena(), before = f.counts().listeners;
  let done!: () => void, entered!: () => void;
  const started = new Promise<void>(r => { entered = r; });
  const warm = f.host.warm;
  f.host.warm = (object, ...rest) => object.name === "meteor-fall"
    ? new Promise<void>(r => { done = r; entered(); })
    : warm(object, ...rest);
  const view = openSkill(f, "thien-thach");
  try {
    await started;
    view.close();
    expect(f.counts().listeners).toBe(before);
  } finally { done(); await view.ready; f.dispose(); }
});

it("stops polling a cancelled module and releases uploads shared with its tree once", async () => {
  const f = arena(), map = new T.Texture(), free = vi.spyOn(map, "dispose");
  let ready = false, polled!: () => void;
  // Construction now yields. Cancel only after the module has entered its poll.
  const polling = new Promise<void>(resolve => { polled = resolve; });
  const look: ForgeLook = { light: "#fff", jolt: [[0,0,0,0],[0,0,0,0]], make(parent, page) {
    const group = new T.Group();
    group.add(new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ map })));
    parent.add(group);
    page.upload?.(map);
    return { group, get ready() { polled(); return ready; }, error: null, clock: 0, active: false, cast() {}, update() {}, clear() {} };
  } };
  const view = new ForgeView(f.host, "thien-thach", look);
  try {
    await polling;
    view.dispose();
    await new Promise(r => setTimeout(r, 85));
    expect(f.counts().timers).toBe(0);
    expect(free).toHaveBeenCalledOnce();
  } finally { ready = true; await view.ready; f.dispose(); }
});

it("retries a shared sampler cancelled after allocation and before the first row", async () => {
  const t = new T.DataTexture(new Uint8Array(512*512*4), 512, 512);
  t.needsUpdate = true;
  const abort = new AbortController(), memory = { textures: 0 };
  const held = new Map<object, object>();
  let complete = 0;
  const gl = { info: { memory }, capabilities: { maxTextureSize: 4096 },
    properties: { get: (k: object) => held.get(k) ?? {} },
    initTexture(map: T.Texture) {
      held.set(map, { __webglTexture: {}, __version: map.version });
      held.set(map.source, { __version: map.source.version });
      memory.textures++;
      if (map.source.dataReady) complete++;
      else abort.abort();
    },
  } as unknown as T.WebGLRenderer;
  await uploadBehind(gl, t, backstage, abort.signal);
  await uploadBehind(gl, t);
  expect(complete).toBe(1);
  t.dispose();
});

it("skips allocation when cancelled before the first construction turn", async () => {
  const f = arena();
  const make = vi.fn(() => { throw new Error("cancelled view allocated a module"); });
  try {
    const view = new ForgeView(f.host, "thien-thach", { light: "#fff", jolt: [[0,0,0,0],[0,0,0,0]], make });
    view.dispose();
    await view.ready;
    expect(make).not.toHaveBeenCalled();
    expect(f.layer.children).toHaveLength(0);
  } finally { f.dispose(); }
});

it("sweeps a mesh attached after the forge view was returned", async () => {
  let mounted!: () => void, attach!: () => void;
  const started = new Promise<void>(resolve => { mounted = resolve; });
  const pending = new Promise<void>(resolve => { attach = resolve; });
  const f = arena(), mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  const free = vi.spyOn(mesh.geometry, "dispose");
  const look: ForgeLook = { light: "#fff", jolt: [[0,0,0,0],[0,0,0,0]], make(parent) {
    const group = new T.Group();
    parent.add(group);
    mounted();
    const loaded = pending.then(() => { group.add(mesh); });
    return { group, loaded, ready: true, error: null, clock: 0, active: false, cast() {}, update() {}, clear() {} };
  } };
  try {
    const view = new ForgeView(f.host, "thien-thach", look);
    await started;
    view.dispose();
    attach();
    await view.ready;
    expect(f.layer.children).toHaveLength(0);
    expect(free).toHaveBeenCalledOnce();
  } finally { f.dispose(); }
});

it("returns uploads that never acquired a mesh alongside the bound maps", async () => {
  const f = arena(), loose = new T.Texture(), bound = new T.Texture();
  const a = vi.spyOn(loose, "dispose"), b = vi.spyOn(bound, "dispose");
  const look: ForgeLook = { light: "#fff", jolt: [[0,0,0,0],[0,0,0,0]], make(parent, page) {
    const group = new T.Group();
    parent.add(group);
    group.add(new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ map: bound })));
    page.upload?.(loose); page.upload?.(bound);
    return { group, ready: true, error: null, clock: 0, active: false, cast() {}, update() {}, clear() {} };
  } };
  try {
    const view = new ForgeView(f.host, "thien-thach", look);
    await view.ready;
    view.dispose();
    expect(a).toHaveBeenCalledOnce();
    expect(b).toHaveBeenCalledOnce();
  } finally { f.dispose(); }
});

it("unmounts the old film passes even when another stage has taken the renderer", async () => {
  const f = arena(), mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  const films = createTaotieFilms(f.renderer, mesh, { mouth: mesh, cauldron: mesh }, mesh.material, mesh.geometry,
    { reduced: () => false, cue() {}, shake() {} });
  const mount = vi.spyOn(f.stage, "mount");
  await films.ready;
  const next = createSkillStage(f.renderer);
  try {
    const passes = mount.mock.calls.map(([pass]) => pass);
    expect(passes).toHaveLength(3);
    expect(passes.every(pass => f.passes.includes(pass))).toBe(true);
    films.dispose();
    expect(passes.filter(pass => f.passes.includes(pass))).toHaveLength(0);
  } finally { next.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); f.dispose(); }
});

it("keeps a reused uniform when a dispose listener opens the next match mid-drain", () => {
  const leave = joinMatchResources(), trigger = forMatch(new T.Texture());
  const uniform = { value: forMatch(new T.Texture()) }, free = vi.spyOn(uniform.value, "dispose");
  let close!: () => void;
  trigger.addEventListener("dispose", () => { close = joinMatchResources(); });
  leave();
  try { expect(free).not.toHaveBeenCalled(); }
  finally { close(); }
  disposePrivate(uniform.value);
  expect(free).toHaveBeenCalledOnce();
});
