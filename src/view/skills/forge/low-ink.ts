/** On Low the game draws straight to the canvas: its own materials end with the tone curve and the screen's encoding, a film's shaders with bare light, so they came out harsh and too dark. This gives them the same
 * end. `low.value`: 0 while the post chain draws the page (nothing changes), else the exposure in force. */
import * as THREE from "three";

/** Light read back from a photograph of the canvas (space/void-plate.ts on Low), taken at exposure 1: the screen's encoding undone, then the toe of three's neutral tone curve. Needs `uniform float uLow`. */
export const READ_BACK = "if (uLow > 0.) { pic = mix(pow((pic + .055) / 1.055, vec3(2.4)), pic / 12.92, step(pic, vec3(.04045))); float m9 = min(pic.r, min(pic.g, pic.b)); pic += m9 < .04 ? sqrt(m9 / 6.25) - m9 : .04; }";
/** three's NeutralToneMapping and the screen's encoding, over premultiplied colour. Light that is added has no toe and keeps its faint ends faint. */
const END = (over: string, added: boolean) => /* glsl */ ` if (uLow > 0.) { float a9 = ${over}; vec3 c9 = max(gl_FragColor.rgb, 0.) / max(a9, .004) * uLow; ${added ? "" : "float m9 = min(c9.r, min(c9.g, c9.b)); c9 -= m9 < .08 ? m9 - 6.25 * m9 * m9 : .04; "}float p9 = max(c9.r, max(c9.g, c9.b));
  if (p9 > .76) { float q9 = 1. - .0576 / (p9 - .52); c9 = mix(c9 * q9 / p9, vec3(q9), 1. - 1. / (.15 * (p9 - q9) + 1.)); } gl_FragColor.rgb = ${added ? "pow(c9, vec3(.80))" : "mix(1.055 * pow(c9, vec3(.41667)) - .055, c9 * 12.92, step(c9, vec3(.0031308)))"} * a9; } }`;

/** Every shader of the tree, once. Call it before they are linked. */
export function inkForLow(tree: THREE.Object3D, low: { value: number }, include?: (mesh: THREE.Object3D, material: THREE.ShaderMaterial) => boolean): void {
  const seen = new Set<THREE.Material>();
  tree.traverse(o => {
    const m = (o as THREE.Mesh).material; if (!(m instanceof THREE.ShaderMaterial) || seen.has(m) || !m.colorWrite || (include && !include(o, m))) return; seen.add(m);
    const last = m.fragmentShader.lastIndexOf("}"), added = m.blending === THREE.AdditiveBlending || m.blendDst === THREE.OneFactor && m.blending === THREE.CustomBlending, laid = m.blending === THREE.CustomBlending && m.blendSrc === THREE.OneFactor && !added || m.premultipliedAlpha && m.transparent && m.blending === THREE.NormalBlending;
    m.fragmentShader = (/uniform float uLow;/.test(m.fragmentShader) ? "" : "uniform float uLow;\n") + m.fragmentShader.slice(0, last) + END(laid ? "clamp(gl_FragColor.a, 0., 1.)" : "1.", added); m.uniforms.uLow = low; m.needsUpdate = true;
  });
}
