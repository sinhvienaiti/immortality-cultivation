import { Canvas } from "./canvas";

// Keep one driver object across restore. Handles are unique objects, including
// when the same typed array is uploaded twice or by two different renderers.
export class Generations extends Canvas {
  epoch = 0;
  lost = false;
  phase = "open";
  draws = 0;
  private sequence = 0;
  readonly handles = new Map<object, {
    kind: string; born: number; phase: string; data?: ArrayBufferView;
    drops: { order: number; epoch: number; phase: string; lost: boolean }[];
  }>();
  private driver = super.getContext();
  override getContext() { return this.driver; }
  constructor() {
    super();
    let bound: object;
    const draw = () => { this.draws++; };
    Object.assign(this.driver, {
      isContextLost: () => this.lost,
      bindBuffer: (_: number, handle: object) => { bound = handle; },
      bufferData: (_: number, data: ArrayBufferView) => { this.handles.get(bound)!.data = data; },
      drawElements: draw, drawArrays: draw, drawArraysInstanced: draw, drawElementsInstanced: draw,
    });
    for (const kind of ["Buffer", "VertexArray", "Texture", "Framebuffer", "Renderbuffer"]) {
      this.driver["create" + kind] = () => {
        const handle = {};
        this.handles.set(handle, { kind, born: this.epoch, phase: this.phase, drops: [] });
        return handle;
      };
      this.driver["delete" + kind] = (handle: object) => {
        const entry = this.handles.get(handle);
        if (entry?.kind !== kind) throw new Error("Unknown or foreign " + kind);
        entry.drops.push({ order: ++this.sequence, epoch: this.epoch, phase: this.phase, lost: this.lost });
      };
    }
  }
  recover() {
    this.lost = true;
    this.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    this.epoch++;
    this.lost = false;
    this.dispatchEvent(new Event("webglcontextrestored"));
  }
}
