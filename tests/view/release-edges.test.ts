import * as T from "three";
import { expect, it, vi } from "vitest";
import { createFormation } from "../../src/view/fx/formation";
import { DamageAtlas } from "../../src/view/damage-atlas";
import { gameImages, gameModels } from "../../src/view/game-assets";
import { warmSkill } from "../../src/view/prewarm";
import { loadCrystals } from "../../src/view/skills/frost-crystal-3d";
import { createFrostRain } from "../../src/view/skills/frost-lance-parts";
import { WinterArt } from "../../src/view/skills/ice-meteor-v13/art";
import { RainImpact } from "../../src/view/skills/ice-meteor-v13/impact";
import * as meteor from "../../src/view/skills/ice-meteor-v13/meteor";
import { SwordCommandFx } from "../../src/view/skills/sword-command-fx";
import { SwordRainMassFx } from "../../src/view/skills/sword-rain-mass-fx";
import { SwordSkillFx } from "../../src/view/skills/sword-skills";
import { arena, fixtures } from "./lifecycle/exit";
import { openSkill } from "./lifecycle/open-skill";

fixtures();

it("stops a formation already queued for upload", async () => {
  const form = createFormation({ element: "ice", radiusM: 4 });
  await form.ready;
  const initTexture = vi.fn();
  const job = form.warm({ initTexture } as unknown as T.WebGLRenderer);
  form.dispose();
  await job;
  expect(initTexture).not.toHaveBeenCalled();
});

it("stops glyph uploads while the damage atlas is decoding", async () => {
  const f = arena(), sprites = new DamageAtlas();
  const send = vi.spyOn(f.gl, "initTexture");
  try {
    const job = sprites.warm(f.gl);
    sprites.dispose();
    await job;
    expect(send).not.toHaveBeenCalled();
  } finally { f.dispose(); }
});

it("does not start compiling an already cancelled skill", async () => {
  const f = arena(), link = vi.spyOn(f.gl, "compileAsync");
  try {
    await warmSkill(f.renderer, f.layer, [], AbortSignal.abort());
    expect(link).not.toHaveBeenCalled();
  } finally { f.dispose(); }
});

for (const id of ["nhat-tuyen-xuyen-van", "lac-kiem-tran"] as const) it("reclaims a late model on failed " + id, async () => {
  const f = arena(), mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  const release = vi.spyOn(mesh.geometry, "dispose");
  let finish!: () => void;
  const blocked = new Promise<void>(r => { finish = r; });
  const model = vi.spyOn(gameModels, "loadAsync").mockImplementationOnce(async () => {
    await blocked;
    return { scene: new T.Group().add(mesh) } as never;
  });
  const image = vi.spyOn(gameImages, "loadAsync").mockRejectedValueOnce(Error("missing"));
  const view = openSkill(f, id);
  try {
    await expect(view.ready).rejects.toThrow("missing");
    view.close();
    finish();
    await new Promise(r => setImmediate(r));
    expect(release).toHaveBeenCalledOnce();
  } finally { finish(); model.mockRestore(); image.mockRestore(); f.dispose(); }
});

it("stops linking crescent casts after the first", async () => {
  const f = arena();
  const warm = vi.fn(async () => view.close());
  f.host.warm = warm;
  const view = openSkill(f, "nguyet-nhan-lien-hoan");
  try { await view.ready; expect(warm).toHaveBeenCalledOnce(); }
  finally { f.dispose(); }
});

it("returns the Galaxy ribbon after import cancellation", async () => {
  const f = arena(), t = new T.Texture(), release = vi.spyOn(t, "dispose");
  const spy = vi.spyOn(T.TextureLoader.prototype, "loadAsync").mockResolvedValueOnce(t);
  try {
    const view = openSkill(f, "thien-ha-tinh-ha");
    view.close();
    await view.ready;
    expect(release).toHaveBeenCalledOnce();
  } finally { spy.mockRestore(); f.dispose(); }
});

it("returns the crystal source without touching the copy", async () => {
  const mesh = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  const release = vi.spyOn(mesh.geometry, "dispose");
  const spy = vi.spyOn(gameModels, "loadAsync").mockResolvedValueOnce({ scene: new T.Group().add(mesh) } as never);
  const crystals = loadCrystals();
  try {
    await crystals.ready;
    expect(crystals.geos[0]).toBeInstanceOf(T.BufferGeometry);
    expect(release).toHaveBeenCalledOnce();
  } finally { spy.mockRestore(); crystals.geos.forEach(g => g?.dispose()); }
});

it("cancels queued legacy frost uploads", async () => {
  const f = arena(), rain = createFrostRain(f.renderer, f.layer);
  try {
    await rain.ready;
    const init = vi.spyOn(f.gl, "initTexture");
    const job = rain.warm();
    rain.dispose();
    await job;
    expect(init).not.toHaveBeenCalled();
  } finally { f.dispose(); }
});

for (const impact of [false, true]) it("aborts after first private ice upload, impact = " + impact, async () => {
  const initTexture = vi.fn(() => item.dispose());
  const gl = { initTexture } as unknown as T.WebGLRenderer;
  const art = new WinterArt(new T.Group(), impact ? null : gl);
  const item = impact ? new RainImpact(art, new T.Camera(), gl, false) : art;
  await Promise.all([art.ready, item.ready]);
  if (impact) art.dispose();
  expect(initTexture).toHaveBeenCalledOnce();
});

it("returns stones once when disposed inside link", async () => {
  const f = arena(), stone = new T.BoxGeometry(), release = vi.spyOn(stone, "dispose");
  const spy = vi.spyOn(meteor, "loadStones").mockResolvedValue([stone, new T.BoxGeometry(), new T.BoxGeometry()]);
  f.host.warm = async () => view.close();
  const view = openSkill(f, "frost-lance");
  try { await view.ready; expect(release).toHaveBeenCalledOnce(); }
  finally { spy.mockRestore(); f.dispose(); }
});

for (const command of [true, false]) it("returns instanced geometry before load, command = " + command, async () => {
  const layer = new T.Group(), camera = new T.Camera();
  const host = { layer, camera, caster() {}, release() {}, impact() {} };
  const view = command ? new SwordCommandFx(host, () => {}) : new SwordRainMassFx(host, "high");
  const mesh = layer.children[0]!.children[0] as T.InstancedMesh;
  const free = vi.spyOn(mesh.geometry, "dispose");
  view.dispose();
  await view.ready;
  expect(free).toHaveBeenCalledOnce();
});

it("retains no pending command or weapon swap after bridge disposal", async () => {
  const f = arena(), swap = vi.spyOn(SwordSkillFx.prototype, "setWeapon");
  const close = vi.spyOn(SwordCommandFx.prototype, "dispose");
  try {
    const view = openSkill(f, "thien-ha-kiem-vu");
    view.close();
    const early = close.mock.calls.length;
    await view.ready;
    expect(early).toBe(1);
    expect(await swap.mock.results[0]?.value).toBe(false);
  } finally { close.mockRestore(); swap.mockRestore(); f.dispose(); }
});
