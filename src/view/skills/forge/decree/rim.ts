// Source: games/.wt-ic-lab-fire/src/lab/caster.ts (held rim, bound when the hero loads).
import * as THREE from "three";

const rims = new WeakMap<THREE.Scene, { value: THREE.Color }>();
export function decreeRim(scene: THREE.Scene) {
  let u = rims.get(scene);
  if (!u) { u = { value: new THREE.Color(0) }; if (scene) rims.set(scene, u); }
  return u;
}
export function prepareRim(scene: THREE.Scene, root: THREE.Object3D) {
  const rim = decreeRim(scene), done = new Set<THREE.Material>();
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const m of [node.material].flat()) {
      if (!(m instanceof THREE.MeshStandardMaterial) || done.has(m)) continue;
      done.add(m);
      const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
      m.onBeforeCompile = (shader, renderer) => {
        before(shader, renderer);
        shader.uniforms.uDecreeRim = rim;
        shader.fragmentShader = "uniform vec3 uDecreeRim;\n" + shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float rim = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
          totalEmissiveRadiance += uDecreeRim * (rim * rim * rim * rim);`);
      };
      m.customProgramCacheKey = () => "decree-rim|" + key;
      m.needsUpdate = true;
    }
  });
}
