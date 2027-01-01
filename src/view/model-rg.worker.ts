import { packChannels } from "./model-rg";

self.onmessage = ({ data: bitmap }: MessageEvent<ImageBitmap>) => {
  try {
    const bytes = packChannels(bitmap);
    self.postMessage(bytes, { transfer: [bytes.buffer] });
  } catch { self.postMessage(null); }
  finally { bitmap.close(); }
};
