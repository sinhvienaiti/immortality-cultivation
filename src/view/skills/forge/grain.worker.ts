import { cloud, flat, volume } from "./grain-data";

self.onmessage = ({ data }: MessageEvent<"grain" | "cloud">) => {
  if (data === "cloud") {
    const heaps = cloud();
    self.postMessage({ heaps }, { transfer: [heaps.buffer] });
  } else {
    const plane = flat(256), cube = volume();
    self.postMessage({ plane, cube }, { transfer: [plane.buffer, cube.buffer] });
  }
};
