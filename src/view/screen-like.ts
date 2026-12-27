import * as THREE from "three";

/**
 * Without bloom (Low) the scene goes straight to the canvas, whose programs differ from the composer's: tone mapping and sRGB in
 * each material. three.js links the same ones for a target with this flag, so whatever is drawn ahead of time (prewarm.ts,
 * keep-resident.ts) finds or leaves the canvas's own programs and nothing shows on the visible canvas.
 */
export function screenLike(gl: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const size = gl.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { samples: gl.getContextAttributes?.()?.antialias ? 4 : 0, colorSpace: gl.outputColorSpace });
  return Object.assign(target, { isXRRenderTarget: true });
}
