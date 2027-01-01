import { afterEach, expect, it, vi } from "vitest";
import { Stage3D } from "../../src/kit/three/stage";
import { enableKtx2, ktx2Enabled, textureTranscoder, type Ktx2Renderer } from "../../src/kit/three/model-loader";

function open(dxt = false, path = "/basis") {
  let closed = false;
  const has = vi.fn((name: string) => {
    if (closed) throw Error("extension read after disposal");
    return dxt && name === "WEBGL_compressed_texture_s3tc";
  });
  const canvas = new EventTarget();
  const renderer = { domElement: canvas, extensions: { has }, dispose() { closed = true; } } as unknown as Ktx2Renderer;
  enableKtx2(path, renderer);
  const close = () => Stage3D.prototype.dispose.call({
    renderer, pointScaleListeners: new Set(), composer: { dispose() {} },
  } as unknown as Stage3D);
  return { canvas, has, close };
}

afterEach(() => {
  expect(ktx2Enabled()).toBe(false);
  expect(textureTranscoder()).toBeNull();
});

it("detaches on all six stage exits, including exits before the first request", async () => {
  for (let i = 0; i < 6; i++) {
    const stage = open();
    expect(ktx2Enabled()).toBe(true);
    if (i % 2) await textureTranscoder();
    expect(stage.has.mock.calls.length > 0).toBe(Boolean(i % 2));
    stage.close();
    expect(ktx2Enabled()).toBe(false);
    expect(textureTranscoder()).toBeNull();
  }
});

it("hands an outstanding import to the new stage and ignores a late close", async () => {
  const first = open();
  const work = textureTranscoder();
  const second = open(true, "/next/");
  first.close();
  expect(textureTranscoder()).toBe(work);
  const basis = await work;
  expect(first.has).not.toHaveBeenCalled();
  expect(second.has).toHaveBeenCalled();
  expect(basis?.workerConfig.dxtSupported).toBe(true);
  expect(basis?.transcoderPath).toBe("/next/");
  second.close();
});

it("cancels a lone import without a probe and lets the following match load", async () => {
  const first = open();
  const work = textureTranscoder();
  first.close();
  await expect(work).rejects.toMatchObject({ name: "AbortError" });
  expect(first.has).not.toHaveBeenCalled();
  const next = open();
  expect(await textureTranscoder()).toBeTruthy();
  next.close();
});

it("shares the warmed decoder across consecutive matches with compatible formats", async () => {
  const first = open();
  const a = await textureTranscoder();
  first.close();
  const second = open(false, "/basis/");
  const b = await textureTranscoder();
  expect(a).toBeTruthy();
  expect(b).toBe(a);
  expect(second.has).toHaveBeenCalled();
  second.close();
});

it("keeps incompatible transcodes separate without terminating in-flight workers", async () => {
  const first = open();
  const a = (await textureTranscoder())!;
  const dispose = vi.spyOn(a, "dispose");
  first.close();
  const second = open(true);
  const b = (await textureTranscoder())!;
  expect(b).not.toBe(a);
  expect(a.workerConfig.dxtSupported).toBe(false);
  expect(b.workerConfig.dxtSupported).toBe(true);
  expect(dispose).not.toHaveBeenCalled();
  dispose.mockRestore();
  second.close();
});

it("probes the rebuilt context after loss and ignores later events from the old canvas", async () => {
  const first = open();
  const before = (await textureTranscoder())!;
  first.canvas.dispatchEvent(new Event("webglcontextlost"));
  expect(textureTranscoder()).toBeNull();
  first.has.mockImplementation(name => name === "WEBGL_compressed_texture_s3tc");
  first.canvas.dispatchEvent(new Event("webglcontextrestored"));
  const after = (await textureTranscoder())!;
  expect(after).not.toBe(before);
  expect(after.workerConfig.dxtSupported).toBe(true);
  const second = open();
  first.canvas.dispatchEvent(new Event("webglcontextlost"));
  first.close();
  expect(ktx2Enabled()).toBe(true);
  expect(await textureTranscoder()).toBeTruthy();
  second.close();
});

it("retries a failed support check without caching the error", async () => {
  const stage = open();
  stage.has.mockImplementationOnce(() => { throw Error("probe"); });
  await expect(textureTranscoder()).rejects.toThrow("probe");
  expect(await textureTranscoder()).toBeTruthy();
  stage.close();
});
