import { Color, Mesh, MeshStandardMaterial, Vector2, type Object3D, type Scene } from "three";

/** The hero's own body answers a soul: its edge lights a step per drop, and at the end robe and hair lift. */
export interface HeroAnswer { readonly glow: { value: Color }; readonly lift: { value: Vector2 } }
const answers = new WeakMap<Scene, HeroAnswer>();
export function heroAnswer(scene: Scene): HeroAnswer {
  let a = answers.get(scene);
  if (!a) {
    a = { glow: { value: new Color(0) }, lift: { value: new Vector2() } };
    // Tests load a hero without a scene.
    if (scene) answers.set(scene, a);
  }
  return a;
}
/** Once, when the hero has loaded: before its programs are linked, so nothing compiles in a fight. */
export function prepareHeroAnswer(scene: Scene, root: Object3D) {
  const answer = heroAnswer(scene), done = new Set<MeshStandardMaterial>();
  root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    for (const m of [node.material].flat()) {
      if (!(m instanceof MeshStandardMaterial) || done.has(m)) continue;
      done.add(m);
      const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
      m.onBeforeCompile = (shader, renderer) => {
        before(shader, renderer);
        shader.uniforms.uSoulGlow = answer.glow;
        shader.uniforms.uSoulLift = answer.lift;
        // World heights: hem below the knee, hair at the crown. x is the strength, y the clock.
        shader.vertexShader = "uniform vec2 uSoulLift;\n" + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
          if (uSoulLift.x > .001) {
            vec4 soulAt = modelMatrix * vec4(transformed, 1.);
            float hem = smoothstep(.95, .35, soulAt.y) * smoothstep(.06, .22, soulAt.y), hair = smoothstep(1.32, 1.62, soulAt.y);
            float wave = .72 + .28 * sin(soulAt.x * 7. + soulAt.z * 5. - uSoulLift.y * 13.);
            mvPosition.xyz += (normalize(transformedNormal) * (hem * .15 + hair * .05) + mat3(viewMatrix) * vec3(0., hem * .24 + hair * .11, 0.)) * uSoulLift.x * wave;
            gl_Position = projectionMatrix * mvPosition;
          }`);
        shader.fragmentShader = "uniform vec3 uSoulGlow;\n" + shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          float soulEdge = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
          totalEmissiveRadiance += uSoulGlow * (.10 + .95 * soulEdge * soulEdge);`);
      };
      m.customProgramCacheKey = () => "soul-answer|" + key;
      m.needsUpdate = true;
    }
  });
}
