import * as T from "three";
import { expect, it, vi } from "vitest";
import { backstage } from "../../src/view/backstage";
import { createTaotieFilms } from "../../src/view/taotie-films";
import { LENT } from "../../src/view/skills/forge/taotie-rig";
import { gameImages } from "../../src/view/game-assets";
import { arena, fixtures } from "./lifecycle/exit";

fixtures();

for (const fail of ["none", "constructor", "bronze"] as const) {
  for (const n of fail === "none" ? [0, 1, 2, 3] : fail === "constructor" ? [0, 1, 2] : [3]) {
    it("returns the bells unit once after " + n + " films, failure = " + fail, async () => {
      const f = arena(), body = new T.Group(), brass = new T.MeshStandardMaterial(), source = new T.BoxGeometry();
      const unit = source.clone(), free = vi.spyOn(unit, "dispose");
      vi.spyOn(source, "clone").mockReturnValue(unit);
      const calls: import("vitest").MockInstance<() => void>[] = [];
      const mount = f.stage.mount;
      f.stage.mount = p => { calls.push(vi.spyOn(p, "dispose")); mount(p); };
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const abort = new AbortController();
      const turn = backstage.turn;
      let made = 0;
      const stop = vi.spyOn(backstage, "turn").mockImplementation(async first => {
        await turn(first);
        expect(LENT.rig).toBeNull();
        if (made === n && fail === "none") { f.stage.dispose(); abort.abort(); }
      });
      if (fail === "bronze") vi.spyOn(brass, "clone").mockImplementation(() => { throw Error("bronze"); });
      try {
        const films = createTaotieFilms(f.renderer, body, { mouth: body, cauldron: body }, brass, source, {
          signal: abort.signal, shake() {}, cue() {}, reduced() {
            if (fail === "constructor" && made === n) throw Error("constructor");
            made++;
            return false;
          },
        });
        await films.ready;
        if (fail === "none") expect(warn).not.toHaveBeenCalled();
        else expect(warn).toHaveBeenCalledOnce();
        expect(made).toBe(n);
        expect(LENT.rig).toBeNull();
        f.stage.dispose();
        films.dispose(); films.dispose();
        expect(f.layer.children).toHaveLength(0);
        expect(f.counts().passes).toBe(0);
        expect(calls).toHaveLength(n);
        for (const call of calls) expect(call).toHaveBeenCalledOnce();
        expect(free).toHaveBeenCalledOnce();
      } finally {
        stop.mockRestore(); warn.mockRestore(); error.mockRestore();
        abort.abort(); source.dispose(); brass.dispose(); f.dispose();
      }
    });
  }
}

it("returns each uploaded film map only once even when also reachable through uniforms", async () => {
  const f = arena(), body = new T.Group(), brass = new T.MeshStandardMaterial(), source = new T.BoxGeometry();
  const maps = new Map<T.Texture, number>(), load = gameImages.loadAsync;
  const spy = vi.spyOn(gameImages, "loadAsync").mockImplementation(async url => {
    const map = await load(url);
    maps.set(map, 0);
    map.addEventListener("dispose", () => maps.set(map, maps.get(map)! + 1));
    return map;
  });
  const films = createTaotieFilms(f.renderer, body, { mouth: body, cauldron: body }, brass, source,
    { reduced: () => false, shake() {}, cue() {} });
  try {
    await films.ready;
    expect(maps.size).toBeGreaterThan(0);
    films.dispose();
    expect([...maps.values()].filter(n => n !== 1)).toEqual([]);
  } finally { spy.mockRestore(); films.dispose(); source.dispose(); brass.dispose(); f.dispose(); }
});

it("does not install late passes into the closed stage", async () => {
  const f = arena(), body = new T.Group(), bronze = new T.MeshStandardMaterial(), source = new T.BoxGeometry();
  const films = createTaotieFilms(f.renderer, body, { mouth: body, cauldron: body }, bronze, source,
    { reduced: () => false, shake() {}, cue() {} });
  try {
    f.stage.dispose();
    await films.ready;
    films.dispose();
    expect(f.counts().passes).toBe(0);
  } finally { films.dispose(); source.dispose(); bronze.dispose(); f.dispose(); }
});

it("does not touch a replacement stage if the rig was already aborted at construction", async () => {
  const f = arena(), body = new T.Group(), bronze = new T.MeshStandardMaterial(), source = new T.BoxGeometry();
  const drop = vi.spyOn(f.stage.dim, "drop");
  try {
    const films = createTaotieFilms(f.renderer, body, { mouth: body, cauldron: body }, bronze, source,
      { signal: AbortSignal.abort(), reduced: () => false, shake() {}, cue() {} });
    await films.ready;
    expect(drop).not.toHaveBeenCalledWith("taotie");
  } finally { source.dispose(); bronze.dispose(); f.dispose(); }
});

it("returns a cloned cauldron when computing its bounds fails", async () => {
  const f = arena(), body = new T.Group(), bronze = new T.MeshStandardMaterial(), source = new T.BufferGeometry();
  const unit = source.clone(), free = vi.spyOn(unit, "dispose");
  vi.spyOn(source, "clone").mockReturnValue(unit);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const films = createTaotieFilms(f.renderer, body, { mouth: body, cauldron: body }, bronze, source,
    { reduced: () => false, shake() {}, cue() {} });
  try {
    await films.ready;
    expect(warn).toHaveBeenCalledOnce();
    films.dispose();
    expect(free).toHaveBeenCalledOnce();
  } finally { warn.mockRestore(); films.dispose(); source.dispose(); bronze.dispose(); f.dispose(); }
});

it("returns a late card even if a sibling failed before the film settled", async () => {
  const f = arena(), body = new T.Group(), brass = new T.MeshStandardMaterial(), source = new T.BoxGeometry();
  const t = new T.Texture(), free = vi.spyOn(t, "dispose");
  let finish!: () => void;
  const load = vi.spyOn(gameImages, "loadAsync")
    .mockImplementationOnce(() => new Promise(r => { finish = () => r(t); }))
    .mockRejectedValueOnce(Error("card"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const films = createTaotieFilms(f.renderer, body, { mouth: body, cauldron: body }, brass, source,
    { reduced: () => false, shake() {}, cue() {} });
  try {
    await films.ready;
    expect(warn).toHaveBeenCalledOnce();
    films.dispose();
    finish();
    await new Promise(r => setImmediate(r));
    expect(free).toHaveBeenCalledOnce();
  } finally {
    load.mockRestore(); warn.mockRestore(); error.mockRestore();
    films.dispose(); source.dispose(); brass.dispose(); f.dispose();
  }
});
