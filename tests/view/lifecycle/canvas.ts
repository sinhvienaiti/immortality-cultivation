// Only the driver is inert. Exercise the installed WebGLRenderer, including
// the real r170 registration, deduplication and deallocation paths.
export class Canvas extends EventTarget {
  width = 8; height = 8; clientWidth = 8; clientHeight = 8;
  style = {};
  ownerDocument = Object.assign(new EventTarget(), { documentElement: new EventTarget() });
  setAttribute() {}
  getContext() {
    const constants = new Map<string, number>();
    const gl: Record<string, unknown> = {
      canvas: this, getExtension: () => null, getShaderPrecisionFormat: () => ({ precision: 23 }),
      getContextAttributes: () => ({}), isContextLost: () => false,
      getParameter: (key: number) => key === gl.VERSION ? "WebGL 2.0" : key === gl.MAX_TEXTURE_SIZE ? 4096 :
        key === gl.VIEWPORT || key === gl.SCISSOR_BOX ? [0, 0, 8, 8] : 16,
      getProgramParameter: (_: unknown, key: number) => key === gl.LINK_STATUS ? true : 0,
      getProgramInfoLog: () => "", getShaderInfoLog: () => "",
    };
    return new Proxy(gl, { get(obj, key: string) {
      if (key in obj) return obj[key];
      if (/^[A-Z]/.test(key)) {
        if (!constants.has(key)) constants.set(key, constants.size + 1);
        return obj[key] = constants.get(key);
      }
      return key.startsWith("create") ? () => ({}) : () => {};
    } });
  }
}
