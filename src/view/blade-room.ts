import { PMREMGenerator, type WebGLRenderer, type WebGLRenderTarget, type MeshStandardMaterial } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// The reflection is baked once, unlike post targets that are painted every frame.
// Three recreates an empty target after a loss. Re-bake after its restore listener.
export function bladeRoom(gl: WebGLRenderer, materials: MeshStandardMaterial[]) {
  function bake(): WebGLRenderTarget {
    const generator = new PMREMGenerator(gl), room = new RoomEnvironment();
    try { return generator.fromScene(room, .04); }
    finally { room.dispose(); generator.dispose(); }
  }
  let target = bake();
  function restore() {
    const old = target;
    target = bake();
    for (const m of materials) {
      if (m.envMap === old.texture) {
        m.envMap = target.texture;
        m.needsUpdate = true;
      }
    }
    // The lost context already freed the old target. Its dispose listener
    // still holds invalid handles and must never run on the new context.
  }
  gl.domElement.addEventListener("webglcontextrestored", restore);
  return {
    get texture() { return target.texture; },
    dispose() {
      gl.domElement.removeEventListener("webglcontextrestored", restore);
      target.dispose();
    },
  };
}
