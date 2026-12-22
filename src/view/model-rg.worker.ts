// Keep the glTF metallic (B) and roughness (G) bytes, without filtering or rescaling.
self.onmessage = ({ data: bitmap }: MessageEvent<ImageBitmap>) => {
  const { width, height } = bitmap;
  try {
    const ctx = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("No bitmap reader");
    ctx.drawImage(bitmap, 0, 0);
    const bytes = new Uint8Array(width * height * 2);
    for (let y = 0; y < height; y += 128) {
      const { data } = ctx.getImageData(0, y, width, Math.min(128, height - y));
      for (let i = 0, j = y * width * 2; i < data.length; i += 4) {
        if (data[i + 3] !== 255) throw new Error("Non-opaque map");
        bytes[j++] = data[i + 2]!;
        bytes[j++] = data[i + 1]!;
      }
    }
    self.postMessage(bytes, { transfer: [bytes.buffer] });
  } catch { self.postMessage(null); }
  finally { bitmap.close(); }
};
export {};
