import type { Mesh, ShaderMaterial, Texture } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { createChainHud, type ChainDigits } from "../../src/ui/chain-hud";
import type { SoulOptions } from "../../src/ui/soul-bar";
import { DamageNumbers } from "../../src/view/damage-numbers";
import { createRenderer, type Overlay } from "../../src/view/renderer";
import { TestDocument } from "../ui/word-fx-dom";
import { Generations } from "./lifecycle/generations";

const close: (() => void)[] = [];
afterEach(() => {
  while (close.length) close.pop()!();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function arena(quality: "low" | "medium" = "medium", decode = vi.fn(async () => {})) {
  vi.stubGlobal("HTMLCanvasElement", Generations);
  vi.stubGlobal("self", { cancelAnimationFrame() {} });
  const canvas = new Generations();
  const view = createRenderer(canvas as unknown as HTMLCanvasElement, quality);
  close.push(() => view.dispose());
  const gl = view.stage.renderer, init = vi.spyOn(gl, "initTexture"), compile = vi.spyOn(gl, "compileAsync");
  const paint = { drawImage: vi.fn(), imageSmoothingQuality: "" };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => paint }) });
  vi.stubGlobal("Image", class { width = 2048; height = 1024; decode = decode; });
  const damage = () => {
    const numbers = new DamageNumbers(view);
    close.push(() => numbers.dispose());
    return numbers;
  };
  function chain(tier = quality) {
    let digits!: ChainDigits;
    const hud = createChainHud(new TestDocument().createElement("div") as unknown as HTMLElement, {
      quality: tier, gl, overlay(layer: Overlay) { digits = layer as ChainDigits; return view.addOverlay(layer); },
    } as SoulOptions);
    close.push(() => hud.dispose());
    return { hud, digits };
  }
  return { canvas, gl, init, compile, damage, chain, decode, paint, warm: () => view.prewarmOverlays!() };
}

it.each(["low", "medium"] as const)("shares only the %s sheet through last close, then reloads", async tier => {
  const a = arena(tier);
  for (const late of [false, true]) {
    const numbers = a.damage();
    if (late) await numbers.warm(a.gl);
    const { hud, digits } = a.chain();
    if (late) await digits.warm(a.gl);
    else await a.warm();
    expect(a.decode).toHaveBeenCalledTimes(late ? 2 : 1);
    expect(a.init).toHaveBeenCalledTimes(1);
    const texture = a.init.mock.calls[0]![0];
    expect(texture.image).toMatchObject(tier === "low" ? { width: 1024, height: 512 } : { width: 2048, height: 1024 });
    expect(a.compile).toHaveBeenCalledTimes(2);
    const meshes = a.compile.mock.calls.map(([scene]) => scene.children[0] as Mesh);
    const uniforms = meshes.map(m => (m.material as ShaderMaterial).uniforms);
    expect(uniforms.every(u => u.atlas!.value === texture)).toBe(true);
    expect(uniforms[0]!.viewport!.value).not.toBe(uniforms[1]!.viewport!.value);
    for (const key of ["geometry", "material"] as const) expect(meshes[0]![key]).not.toBe(meshes[1]![key]);
    expect(meshes[0]!.geometry.attributes.place!.array).not.toBe(meshes[1]!.geometry.attributes.place!.array);
    const drop = vi.spyOn(texture, "dispose");
    const [first, last] = late ? [numbers, hud] as const : [hud, numbers] as const;
    first.dispose(); first.dispose();
    expect(drop).not.toHaveBeenCalled();
    await a.warm();
    expect(a.init).toHaveBeenCalledTimes(1);
    last.dispose();
    expect(drop).toHaveBeenCalledTimes(1);
    expect(uniforms.every(u => u.atlas!.value === null)).toBe(true);
    a.compile.mockClear(); a.init.mockClear();
  }
  expect(a.paint.drawImage).toHaveBeenCalledTimes(tier === "low" ? 2 : 0);
  if (tier === "low") expect(a.paint.imageSmoothingQuality).toBe("high");
});

it("isolates simultaneous arenas and incompatible tiers even for the same URL", async () => {
  const a = arena();
  const first = a.damage(), second = a.chain(), half = a.chain("low");
  const b = arena();
  b.damage(); b.chain();
  await Promise.all([a.warm(), b.warm()]);
  const sources = [...a.init.mock.calls, ...b.init.mock.calls].map(([t]) => t.source);
  expect(sources).toHaveLength(3);
  expect(new Set(sources).size).toBe(3);
  const drop = vi.spyOn(b.init.mock.calls[0]![0], "dispose");
  first.dispose(); second.hud.dispose(); half.hud.dispose();
  expect(drop).not.toHaveBeenCalled();
  await b.warm();
  expect(b.init).toHaveBeenCalledTimes(1);
});

it("lets either waiter leave mid-decode and ignores an abandoned completion on replay", async () => {
  const pending: (() => void)[] = [];
  const a = arena("low", vi.fn(() => new Promise<void>(resolve => pending.push(resolve))));
  for (const both of [true, false]) {
    const numbers = a.damage(), { digits, hud } = a.chain();
    const one = numbers.warm(a.gl), two = digits.warm(a.gl);
    numbers.dispose();
    await one;
    if (both) { hud.dispose(); await two; }
    else {
      expect(pending).toHaveLength(2);
      pending[0]!();
      await Promise.resolve();
      expect(a.paint.drawImage).not.toHaveBeenCalled();
      pending[1]!();
      await two;
      expect(a.init).toHaveBeenCalledTimes(1);
      expect(a.compile).toHaveBeenCalledTimes(1);
    }
  }
});

it("shares retries, lets the last owner cancel and recovers after exhausting the schedule", async () => {
  vi.useFakeTimers();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const decode = vi.fn(async (): Promise<void> => { throw Error("bad image"); });
  const a = arena("medium", decode);
  const numbers = a.damage(), { hud } = a.chain();
  await vi.advanceTimersByTimeAsync(999);
  expect(decode).toHaveBeenCalledTimes(1);
  numbers.dispose();
  await vi.advanceTimersByTimeAsync(1);
  expect(decode).toHaveBeenCalledTimes(2);
  hud.dispose();
  await vi.advanceTimersByTimeAsync(3000);
  expect(decode).toHaveBeenCalledTimes(2);
  const next = a.damage(), other = a.chain();
  const job = a.warm();
  await vi.advanceTimersByTimeAsync(4000);
  await job;
  expect(decode).toHaveBeenCalledTimes(5);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(a.init).not.toHaveBeenCalled();
  decode.mockResolvedValueOnce(undefined);
  const retry = a.chain();
  await retry.digits.warm(a.gl);
  next.dispose(); other.hud.dispose();
  expect(a.init).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(0);
});

it("reuploads once per restored context and never deletes a lost handle", async () => {
  const a = arena();
  const numbers = a.damage(), { hud } = a.chain();
  const handles = [];
  for (let i = 0; i < 3; i++) {
    if (i) a.canvas.recover();
    await a.warm();
    const t: Texture = a.init.mock.calls[0]![0];
    const props = a.gl.properties.get(t) as { __webglTexture: object };
    handles.push(a.canvas.handles.get(props.__webglTexture)!);
  }
  hud.dispose(); numbers.dispose();
  expect(handles.map(h => h.born)).toEqual([0, 1, 2]);
  expect(handles.map(h => h.drops.length)).toEqual([0, 0, 1]);
  expect(a.init.mock.calls.filter(([t]) => t === a.init.mock.calls[0]![0])).toHaveLength(3);
  expect(a.decode).toHaveBeenCalledTimes(1);
});

it("warms both overlays after a successful retry and keeps Chain when damage is off", async () => {
  vi.useFakeTimers();
  const decode = vi.fn(async () => {}).mockRejectedValueOnce(Error("temporary"));
  const a = arena("low", decode);
  const numbers = a.damage(), { digits } = a.chain();
  numbers.configure("off");
  const done = Promise.all([numbers.warm(a.gl), digits.warm(a.gl)]);
  await vi.advanceTimersByTimeAsync(999);
  expect(a.init).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await done;
  expect(decode).toHaveBeenCalledTimes(2);
  expect(a.init).toHaveBeenCalledTimes(1);
  expect(a.compile).toHaveBeenCalledTimes(2);
});
