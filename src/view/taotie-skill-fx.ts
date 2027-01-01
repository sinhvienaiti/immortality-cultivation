import { BossArt } from "./boss-art";
/** Taotie's skill grammar on the owner-approved Xiangliu skill kit (xiangliu-fx/skill-fx.ts, imported, never edited).
 * The kit's library art (blasts, shock fronts, trails, sheaths, glints, smoke, debris) is regraded to bronze and gold
 * in its own shaders, so Taotie reads as molten bronze and not as Xiangliu's fire. The kit's own ground formations are
 * detached: Taotie keeps its earth formations under the body (taotie-boss.ts).
 */
import * as THREE from "three";
import { createXiangliuSkillFx, type XiangliuSkillFx, type XiangliuSkillLook } from "./xiangliu-fx/skill-fx";
import { backstage } from "./backstage";
import { linkBehind } from "./prewarm";
import { uploadAllBehind } from "./upload-behind";
import type { Renderer3D } from "./renderer";

const KIT = "/assets/immortality-cultivation/fx/xiangliu/";

/** Max-channel preserving bronze ramp: deep bronze in the shade, bronze-gold body, pale gold at the HDR core.
 * Grey smoke and white flashes (low saturation) keep their own colour. */
const GRADE = `vec3 taotieGrade(vec3 c){
  float l=max(c.r,max(c.g,c.b));if(l<=1e-5)return c;
  float s=(l-min(c.r,min(c.g,c.b)))/l;
  vec3 ch=l<.5?mix(vec3(1.,.32,.06),vec3(1.,.46,.12),l*2.):l<1.6?mix(vec3(1.,.46,.12),vec3(1.,.6,.22),(l-.5)/1.1):mix(vec3(1.,.6,.22),vec3(1.,.7,.34),clamp((l-1.6)/2.,0.,1.));
  return mix(c,ch*min(l,1.3),smoothstep(.06,.3,s));
}
`;

export type TaotieSkillKind = "pull" | "lob" | "beam";
/** One look per skill so each reads on its own: a molten swirl for the suction, heavy smoking shells, a gold beam. */
const LOOKS: Record<TaotieSkillKind, XiangliuSkillLook> = {
  pull: { colour: new THREE.Color(1, .58, .17), spark: new THREE.Color(1, .74, .32), smoke: new THREE.Color("#3a2e1a"), dark: .3, residue: "fire", element: "fire" },
  // v8 (judges on v7: "muddy sepia ash, brown blotches"): the shells burn as molten bronze (fire art), not grey ash.
  lob: { colour: new THREE.Color(1, .56, .16), spark: new THREE.Color(1, .76, .36), smoke: new THREE.Color("#3a2c18"), dark: .35, residue: "fire", element: "fire" },
  beam: { colour: new THREE.Color(1, .64, .2), spark: new THREE.Color(1, .8, .4), smoke: new THREE.Color("#30281a"), dark: .3, residue: "fire", element: "fire" },
};

/** v8: which kit layers Taotie replaces or softens this frame; ages are seconds since each hit (Infinity: none). */
export interface TaotieTame { beam: boolean; impact: number; bite: number; rain: readonly number[] }
/** v8 (judges on v7: "flat white teardrop blobs hide the hero"): big white-hot kit flashes keep their peak at the centre
 * but shrink (0.72 linear, ~half the area), fall off as a gradient to gold, and decay faster (alpha^1.8). */
const HOT_VERTEX = (src: string) => src
  .replace("void main() {", `varying vec2 vLoc; varying float vHot; varying float vBig;
  void main() { float tl=max(iCol.r,max(iCol.g,iCol.b)); float ts=(tl-min(iCol.r,min(iCol.g,iCol.b)))/max(tl,1e-4);
    vHot=(1.-smoothstep(.08,.22,ts))*smoothstep(2.3,2.9,tl)*smoothstep(1.5,3.5,iMisc.x); vLoc=uv;
    vBig=(1.-vHot)*smoothstep(6.,11.,iMisc.x);`)
  .replace("* iMisc.x;", "* iMisc.x * mix(1., .72, vHot);");
const HOT_FRAGMENT = (src: string) => src
  .replace("varying vec4 vCol;", "varying vec4 vCol; varying vec2 vLoc; varying float vHot; varying float vBig;")
  .replace("gl_FragColor = vec4(min(c, vec3(4.0)), 1.0);", `if (vHot > .001) { vec3 tx = texture2D(uTex, vUv).rgb; float m = max(tx.r, max(tx.g, tx.b));
      vec3 hot = vCol.rgb * pow(vCol.a, 1.8) * m * m; c = mix(c, mix(hot * vec3(1., .72, .36), hot, smoothstep(.55, .95, m)), vHot); }
    c *= 1. - .45 * vBig; // the kit's 6–12 m soft halos are dimmer: they washed the hit area cream
    gl_FragColor = vec4(min(c, vec3(4.0)), 1.0);`);
/** v8 (judges on v7: "muddy brown blotches with dark outlines"): the blast flipbook's dark smoke curls turn translucent
 * (the bronze grade made them brown mud on the grey stone) while its lit flame keeps full cover. */
const BOOK_FRAGMENT = (src: string) => src.replace("else gl_FragColor = vec4(rgb, a * uOpacity);",
  `else { float lum = max(rgb.r, max(rgb.g, rgb.b)); gl_FragColor = vec4(rgb * 1.15, a * uOpacity * mix(.3, 1., smoothstep(.1, .5, lum))); }`);
/** Kit layers Taotie replaces with its own (taotie-strike-fx.ts): the vertical geyser smears and, for the beam, the band. */
// v9 (judges on v8: "flat discs with no height, B lost A's pillar"): the library fire-pillar eruption, the bite pillar
// and the flame tongues are back; only the stretched light columns stay replaced.
const GEYSER = /^xl-(hit-column|hit-wrap|rain-column-\d)$/;
/** v9 (judges: "thin, electric gold crack-lightning"): the kit's crack stills give way to Taotie's molten bronze mark. */
const THIN_CRACKS = /^xl-(crack|bite-crack)$/;
const BEAM_BAND = /^xl-(bite-band|neck-band|bite-core|bite-coil)$/;

export interface TaotieSkillFx {
  readonly kit: XiangliuSkillFx;
  look(kind: TaotieSkillKind): void;
  /** After the kit's calls this frame: hide the replaced layers, lighten the blasts' dark smoke, fade the scorch sooner. */
  tame(t: TaotieTame): void;
  dispose(): void;
}

export async function createTaotieSkillFx(renderer: Renderer3D, signal?: AbortSignal): Promise<TaotieSkillFx> {
  const art = new BossArt();
  try { return await buildTaotieSkillFx(art, renderer, signal); }
  catch (error) { art.dispose(); throw error; }
}

async function buildTaotieSkillFx(art: BossArt, renderer: Renderer3D, signal?: AbortSignal): Promise<TaotieSkillFx> {
  const kit = await createXiangliuSkillFx(KIT, url => art.acquire(url), renderer.camera);
  await backstage.turn();
  kit.group.name = "taotie-skill-kit";
  // Taotie draws its own layered earth formations; the kit's fire ones never reach the scene.
  for (const child of [...kit.group.children]) if (child.name.startsWith("xl-ground-formation-")) kit.group.remove(child);
  for (const name of ["xl-glints", "xl-sparks"]) {
    const m = (kit.group.getObjectByName(name) as THREE.Mesh | undefined)?.material as THREE.ShaderMaterial | undefined;
    if (m) { m.vertexShader = HOT_VERTEX(m.vertexShader); m.fragmentShader = HOT_FRAGMENT(m.fragmentShader); m.needsUpdate = true; }
  }
  for (const o of kit.group.children) if (/-book$/.test(o.name)) {
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial; m.fragmentShader = BOOK_FRAGMENT(m.fragmentShader); m.needsUpdate = true;
  }
  const blastAge = new Map<THREE.Mesh, "impact" | "bite" | number>();
  const biteMarks: THREE.Mesh[] = [], burns: THREE.Mesh[] = [], pillars: THREE.Mesh[] = [];
  const geysers: THREE.Object3D[] = [], bands: THREE.Object3D[] = [], darkBlasts: THREE.Mesh[] = [], books: THREE.Mesh[] = [], soft: THREE.Mesh[] = [];
  const scorch = new Map<THREE.Mesh, "impact" | "bite" | number>();
  for (const o of kit.group.children) {
    if (GEYSER.test(o.name)) geysers.push(o);
    else if (BEAM_BAND.test(o.name)) bands.push(o);
    else if (THIN_CRACKS.test(o.name)) geysers.push(o);
    else if (/^xl-(blast-\d|bite-blast)-[ab]$/.test(o.name)) {
      darkBlasts.push(o as THREE.Mesh);
      const k = /^xl-blast-(\d)/.exec(o.name)?.[1];
      blastAge.set(o as THREE.Mesh, k === undefined ? "bite" : k === "0" ? "impact" : Number(k));
    }
    else if (/^xl-(blast-\d|bite-blast)-book$/.test(o.name)) {
      books.push(o as THREE.Mesh);
      const k = /^xl-blast-(\d)/.exec(o.name)?.[1];
      blastAge.set(o as THREE.Mesh, k === undefined ? "bite" : k === "0" ? "impact" : Number(k));
    }
    else if (o.name === "xl-impact-rays" || o.name === "xl-hit-pool") soft.push(o as THREE.Mesh);
    // v9 (judges: "the foes vanish inside the impacts"): the bite's slash arcs and claw, the upright spark spray and the
    // hero's ring flash are support, not the accent.
    else if (/^xl-(bite-slash|bite-slash-2|bite-claw|fire-spray|hero-flash)$/.test(o.name)) biteMarks.push(o as THREE.Mesh);
    // v9: the kit's fire burn patches flared up as a second cream blast over the foes ~0.8 s after the hit; they stay
    // as a low glow under Taotie's molten bronze mark. The pillar eruption is support, below the core.
    else if (/^xl-(hit|bite)-burn-\d$/.test(o.name)) burns.push(o as THREE.Mesh);
    else if (/^xl-(pillar|bite-pillar|flame-tongue-\d)$/.test(o.name)) pillars.push(o as THREE.Mesh);
    else if (o.name === "xl-scorch" || o.name === "xl-core-scorch") scorch.set(o as THREE.Mesh, "impact");
    else if (o.name === "xl-bite-scorch") scorch.set(o as THREE.Mesh, "bite");
    else if (/^xl-rain-scorch-\d$/.test(o.name)) scorch.set(o as THREE.Mesh, Number(o.name.slice(-1)));
  }
  const graded = new Set<THREE.Material>();
  kit.group.traverse(o => {
    const mesh = o as THREE.Mesh;
    for (const mat of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []) {
      if (!(mat instanceof THREE.ShaderMaterial) || graded.has(mat)) continue;
      graded.add(mat);
      const src = mat.fragmentShader, end = src.lastIndexOf("}");
      if (end < 0 || !src.includes("gl_FragColor")) continue;
      mat.fragmentShader = GRADE + src.slice(0, end) + "\n  gl_FragColor.rgb = taotieGrade(gl_FragColor.rgb);\n" + src.slice(end);
      mat.needsUpdate = true;
    }
  });
  kit.setLook(LOOKS.pull);
  // Hidden until his first pose or attack: a kit nobody plays yet must not be linked and uploaded by the live frame.
  kit.group.visible = false;
  const detach = () => { signal?.removeEventListener("abort", detach); kit.group.removeFromParent(); };
  if (!signal?.aborted) {
    renderer.scene.add(kit.group);
    signal?.addEventListener("abort", detach, { once: true });
  }
  // Upload the kit's art and link its programs inside the preload gate, never at the first cast.
  const gl = renderer.stage.renderer;
  try {
    await uploadAllBehind(gl, kit.textures(), backstage, signal);
    await linkBehind(renderer, kit.group, signal);
  } catch (error) { detach(); kit.dispose(); throw error; }
  let current: TaotieSkillKind = "pull";
  return {
    kit,
    look(kind): void { kit.group.visible = true; if (kind !== current) { current = kind; kit.setLook(LOOKS[kind]); } },
    tame(t): void {
      for (const o of geysers) o.visible = false;
      if (t.beam) for (const o of bands) o.visible = false;
      // v9 (judges on v8: "pale cream light, no bronze mass, the foes vanish in the fill"): the blast's dark smoke is back
      // as the bronze mass round the light, and its centre burns away from ~0.1 s (a hot eroding edge) so the energy
      // sits at the ring and the foes inside show through.
      for (const m of darkBlasts) if (m.visible) {
        const u = (m.material as THREE.ShaderMaterial).uniforms, key = blastAge.get(m)!;
        const age = key === "impact" ? t.impact : key === "bite" ? t.bite : t.rain[key] ?? Infinity;
        u.uDark!.value *= .85; u.uGain!.value *= .4;
        if (Number.isFinite(age)) { const h = Math.min(1, Math.max(0, (age - .06) / .16)); u.uDis!.value = Math.max(u.uDis!.value, -.25 + .85 * h * h * (3 - 2 * h)); }
      }
      // The blast flipbook glows (additive) instead of laying its hot core as a flat tan disc over the stone.
      // The wide soft rays and ground pool are dimmed: they merged with the blast into one cream blob over the targets.
      for (const m of burns) if (m.visible) (m.material as THREE.ShaderMaterial).uniforms.uI!.value *= .1;
      for (const m of pillars) if (m.visible) (m.material as THREE.ShaderMaterial).uniforms.uI!.value *= .6;
      for (const m of biteMarks) if (m.visible) (m.material as THREE.ShaderMaterial).uniforms.uI!.value *= .4;
      for (const m of soft) if (m.visible) (m.material as THREE.ShaderMaterial).uniforms.uI!.value *= .3;
      // v9 (judges: "the soft white fill covers the foes"): the fireball flipbook only flashes in the first ~0.3 s; it no
      // longer lingers for seconds as a cream disc over the targets.
      for (const m of books) if (m.visible) {
        const mat = m.material as THREE.ShaderMaterial, key = blastAge.get(m)!;
        const age = key === "impact" ? t.impact : key === "bite" ? t.bite : t.rain[key] ?? Infinity;
        const k = Number.isFinite(age) ? 1 - Math.min(1, Math.max(0, (age - .05) / .13)) : 0;
        mat.blending = THREE.AdditiveBlending; mat.uniforms.uAdditive!.value = 1; mat.uniforms.uOpacity!.value = .35 * k; m.scale.multiplyScalar(.75);
        if (k <= 0) m.visible = false;
      }
      // The dark wash is lighter and gone by ~1.1 s; Taotie's own ember cracks and gold rim carry the aftermath.
      for (const [m, key] of scorch) {
        if (!m.visible) continue;
        const age = key === "impact" ? t.impact : key === "bite" ? t.bite : t.rain[key] ?? Infinity;
        const k = Number.isFinite(age) ? .5 * (1 - Math.min(1, Math.max(0, (age - .45) / .6))) : .5;
        (m.material as THREE.ShaderMaterial).uniforms.uI!.value *= k;
      }
    },
    dispose(): void { kit.clear(); detach(); kit.dispose(); art.dispose(); },
  };
}
