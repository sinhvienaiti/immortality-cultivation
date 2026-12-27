import * as T from "three";
import { expect, it, vi } from "vitest";
import { warmTextures } from "../../src/view/warm-textures";

it("retries an interrupted bitmap even if the renderer retained its allocation", async () => {
  class Bitmap { width = 4096; height = 2304; }
  vi.stubGlobal("ImageBitmap", Bitmap);
  const t = new T.Texture(new Bitmap() as ImageBitmap), abort = new AbortController();
  t.needsUpdate = true;
  let version = -1, complete = 0, copies = 0;
  const gl = {
    properties: { has: () => version !== -1 }, capabilities: { maxTextureSize: 8192 },
    initTexture(map: T.Texture) {
      if (version === map.version) return;
      version = map.version;
      if (map.source.dataReady) complete++;
    },
    copyTextureToTexture() { copies++; abort.abort(); },
  } as unknown as T.WebGLRenderer;
  try {
    await warmTextures(gl, [t], undefined, abort.signal);
    expect(copies).toBe(1);
    await warmTextures(gl, [t]);
    expect(complete).toBe(1);
  } finally { vi.unstubAllGlobals(); t.dispose(); }
});
