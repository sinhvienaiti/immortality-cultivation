/** 649e: isolated dev entry; no sim, player entry or build configuration changes.
 * Existing Tripo rigs and Firefly atlases supply the look. Code poses bones,
 * cuts the survival floor, and applies depth absorption to the shaft.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { createRenderer, disposeTree, placeCamera } from "../view/renderer";
import { OPEN_GROUND_URLS, openFloorMaterial } from "../view/open-ground";
import { cobraAt, cobraHeight, frameRotation, levelAim, type CobraShape } from "./xiangliu-cobra";
/** 649h axis diagnosis: the rest head is vertical. Its mesh runs y 1.2→1.63 with no forward
 * muzzle in x or z (±0.15), so the snout is the head bone's own axis (+Y, up at rest);
 * eye texels sit at x≈+0.05, z≈±0.077, so model +X is the top of the skull (dorsal).
 * Aiming must turn head +Y toward the hero and head +X to world up. */
const DORSAL = new THREE.Vector3(1, 0, 0);
/** Hero stand-in: lower screen, in front of the pit, at chest height. */
const hero = new THREE.Vector3(0, .3, 0); // placed at 2.5× pit radius once RADIUS is known
const SCALE = 3.2, NECK_LENGTH = 1.3, HEAD_SCALE = 1.3, STEP = 1 / 60;
/** Owner 28/11 "cái hố cần nhìn to hơn": the pit (shaft, decal, lip ring) is 1.6×; hero and camera keep the approved framing. */
const PIT_SCALE = 1.6, RADIUS0 = .8 * 1.18818 * SCALE * NECK_LENGTH;
const RADIUS = RADIUS0 * PIT_SCALE, DEPTH = RADIUS * 3.5;
// Boss spawns mid-map: the hero stands about 2.5 pit radii in front.
hero.set(0, .3, RADIUS0 * 2.5);

if (!import.meta.env.DEV) throw new Error("Xiangliu is a development-only lab.");
const DEBUG = new URLSearchParams(location.search).get("debug") === "1";
const SOURCE = "/art-src/kings/xiangliu-v4/tripo/";
const VFX = "/art-src/lab/vfx/";
const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!;
const status = document.querySelector<HTMLElement>("#status")!;
const view = createRenderer(document.querySelector<HTMLElement>("#lab")!, "high");
view.pinPixelRatio(1);
// The ticket explicitly requests 55°, even when the player's camera changes.
function frameCamera(): void {
  view.camera.fov = 28;
  placeCamera(view.camera, 55, 40, 0, RADIUS0 * .9, 3.4);
  view.camera.updateProjectionMatrix();
  cameraHome.copy(view.camera.position);
}
const cameraHome = new THREE.Vector3();
frameCamera();
// createRenderer's ResizeObserver refits first; restore the lab's authored camera.
const resizeObserver = new ResizeObserver(() => {
  if (recording) captureSize(true);
  else frameCamera();
});
resizeObserver.observe(view.canvas);

const textures = new Set<THREE.Texture>();
const textureLoader = new THREE.TextureLoader();
async function texture(url: string, srgb = true, tiled = false): Promise<THREE.Texture> {
  const t = await textureLoader.loadAsync(url);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (tiled) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  textures.add(t);
  return t;
}

// Shared GLSL formula makes the ground cut and the wall meet exactly.
const LIP = `float lipRadius(vec2 p) {
  float a = atan(p.y, p.x);
  return ${RADIUS.toFixed(6)} * (1.0 + 0.035*sin(a*7.0) + 0.02*sin(a*13.0));
}`;
type Standard = THREE.MeshStandardMaterial;
function worldPosition(material: Standard, key: string, fragment: string): void {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = "varying vec3 vShaftWorld; varying vec3 vRigRest;\n" + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>",
      "vShaftWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vRigRest = position;\n#include <project_vertex>");
    shader.fragmentShader = "varying vec3 vShaftWorld; varying vec3 vRigRest;\n" + LIP + "\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", fragment + "\n#include <opaque_fragment>");
  };
  material.customProgramCacheKey = () => key;
}

async function buildPit(): Promise<void> {
  const [floor, normal, roughness, crack] = await Promise.all([
    texture(OPEN_GROUND_URLS.floor, true, true), texture(OPEN_GROUND_URLS.normal, false, true),
    texture(OPEN_GROUND_URLS.roughness, false, true),
    texture(VFX + "thunder/thunder-scorch-crack-top.atlas.png"),
  ]);
  // Reuse the survival floor's PBR shader, UVs, colour variation and normal scale.
  const groundMaterial = openFloorMaterial({ floor, normal, roughness, disc: floor, emissive: floor }, 649);
  worldPosition(groundMaterial, "649e-survival-hole", `
    if (length(vShaftWorld.xz) < lipRadius(vShaftWorld.xz)) discard;
  `);
  const groundGeometry = new THREE.PlaneGeometry(100, 100);
  groundGeometry.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.name = "survival-floor-with-real-hole";
  view.layers.ground.add(ground);

  const wallGeometry = new THREE.CylinderGeometry(RADIUS, RADIUS, DEPTH, 128, 32, true);
  wallGeometry.translate(0, -DEPTH / 2, 0);
  const positions = wallGeometry.getAttribute("position");
  const uv = wallGeometry.getAttribute("uv"), colors: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    const a = Math.atan2(positions.getZ(i), positions.getX(i));
    const depth = -positions.getY(i) / DEPTH;
    const r = RADIUS * (1 + .035 * Math.sin(a * 7) + .02 * Math.sin(a * 13)) * (1 - .12 * depth);
    positions.setX(i, Math.cos(a) * r); positions.setZ(i, Math.sin(a) * r);
    uv.setXY(i, uv.getX(i) * Math.PI * 2 * RADIUS / 8, depth * DEPTH / 8);
    const shade = .95 * Math.exp(-depth * 2.8);
    colors.push(shade, shade * .94, shade);
  }
  wallGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  wallGeometry.computeVertexNormals();
  const wallMaterial = new THREE.MeshStandardMaterial({
    map: floor, normalMap: normal, roughnessMap: roughness, roughness: 1,
    color: "#80767f", vertexColors: true, side: THREE.BackSide, normalScale: new THREE.Vector2(.7, .7),
  });
  worldPosition(wallMaterial, "649e-shaft-depth-fog", `
    float depth = max(0.0, -vShaftWorld.y);
    float absorption = exp(-depth * (0.12 + depth * 0.035));
    float angle = atan(vShaftWorld.z, vShaftWorld.x);
    float variation = 0.65 + 0.18*sin(angle*3.0 + depth) + 0.12*sin(angle*7.0);
    float innerGlow = smoothstep(0.0, 0.4, depth) * exp(-depth * 0.65) * variation;
    outgoingLight = outgoingLight * absorption + vec3(0.42, 0.11, 0.02) * innerGlow * (1.0 + 0.8 * smoothstep(0.3, 1.0, depth / 6.0));
  `);
  const wall = new THREE.Mesh(wallGeometry, wallMaterial); wall.name = "shaft-3.5-radii-deep";
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(RADIUS, 96), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  bottom.rotation.x = -Math.PI / 2; bottom.position.y = -DEPTH; bottom.name = "black-shaft-bottom";
  view.layers.ground.add(wall, bottom);

  // Uneven slabs bridge the cut edge. Keep the game's stone maps on every face.
  const rimPositions: number[] = [], rimUvs: number[] = [], rimColors: number[] = [];
  for (let i = 0; i < 34; i++) {
    const start = i * Math.PI * 2 / 34 + .012, end = (i + 1) * Math.PI * 2 / 34 - .012;
    const height = .13 + .17 * (.5 + .5 * Math.sin(i * 7.13));
    const width = .28 + .24 * (.5 + .5 * Math.cos(i * 4.7));
    const vertices: THREE.Vector3[] = [];
    for (const y of [height, -.14]) for (const [a, outer] of [[start, 0], [end, 0], [end, 1], [start, 1]]) {
      const r = RADIUS * (1 + .035 * Math.sin(a! * 7) + .02 * Math.sin(a! * 13)) + (outer ? width : -.035);
      vertices.push(new THREE.Vector3(Math.cos(a!) * r, y + (outer ? -.07 : 0), Math.sin(a!) * r));
    }
    for (const face of [[0, 1, 2, 3], [3, 2, 6, 7], [1, 0, 4, 5], [0, 3, 7, 4], [2, 1, 5, 6]]) {
      for (const corner of [0, 1, 2, 0, 2, 3]) {
        const p = vertices[face[corner]!]!;
        rimPositions.push(p.x, p.y, p.z);
        rimUvs.push(p.x / 8, (p.z + p.y) / 8);
        const shade = p.y > 0 ? .78 + .1 * Math.sin(i * 2.1) : .46;
        rimColors.push(shade, shade * .96, shade);
      }
    }
  }
  const rimGeometry = new THREE.BufferGeometry();
  rimGeometry.setAttribute("position", new THREE.Float32BufferAttribute(rimPositions, 3));
  rimGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(rimUvs, 2));
  rimGeometry.setAttribute("color", new THREE.Float32BufferAttribute(rimColors, 3));
  rimGeometry.computeVertexNormals();
  const rim = new THREE.Mesh(rimGeometry, new THREE.MeshStandardMaterial({
    map: floor, normalMap: normal, roughnessMap: roughness, roughness: 1, vertexColors: true,
    normalScale: new THREE.Vector2(.65, .65),
  }));
  rim.name = "broken-raised-stone-lip";
  view.layers.ground.add(rim);

  // Freeze the authored crack at its developed frame; brightness supplies RGB-only alpha.
  const cracks = new THREE.Mesh(new THREE.PlaneGeometry(RADIUS * 3.35, RADIUS * 3.35), new THREE.ShaderMaterial({
    vertexShader: smokeVertex, transparent: true, depthWrite: false,
    uniforms: { atlas: { value: crack } },
    fragmentShader: `uniform sampler2D atlas; varying vec2 vUv; varying vec3 vWorld;
      ${LIP}
      void main() {
        if (length(vWorld.xz) < lipRadius(vWorld.xz)) discard;
        vec3 paint = texture2D(atlas, (vec2(6.0, 2.0) + mix(vec2(.005), vec2(.995), vUv)) / vec2(8.0, 4.0)).rgb;
        float mask = smoothstep(.025, .28, max(paint.r, max(paint.g, paint.b)));
        float edge = smoothstep(0.0, .08, min(min(vUv.x, vUv.y), min(1.0-vUv.x, 1.0-vUv.y)));
        gl_FragColor = vec4(vec3(.022, .010, .032), mask * edge * .88);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  cracks.name = "authored-purple-black-radial-cracks";
  cracks.rotation.x = -Math.PI / 2; cracks.position.y = .012;
  view.layers.ground.add(cracks);
}

/** 28/11 dark set: each neck = its own rigid Tripo head (split in Blender: snout +X, neck axis +Y,
 * joint ring at the origin) + a tube baked from that head's own neck stub (vertically tileable maps,
 * the stub's cross-section at the joint), bent along a Bézier every frame. */
interface Neck {
  head: THREE.Object3D; jaw: THREE.Object3D; jawRest: THREE.Quaternion; cut: number; scale: number;
  tube: THREE.Mesh; rest: Float32Array; restN: Float32Array; tubeLength: number; visibleLength: number; slide: number;
  lip: THREE.Vector3; deep: THREE.Vector3; height: number; lean: number; spread: number;
  phase: number; index: number; biteLocal: THREE.Vector3; contact: THREE.Vector3; strikeReach: number;
  tip: THREE.Vector3; aim: THREE.Vector3; king: boolean; lungeNow: number; fan: number; minBend: number; diameter: number; hinge: THREE.Vector3; flare: Standard[];
  file: string; roll: number; persona: Persona;
}
const necks: Neck[] = [];
const rotation = new THREE.Quaternion();
/** Shared clock for the lava pulse (seconds). */
const lavaTime = { value: 0 };
/** Dark volcanic look: near-black scales, emissive driven by the base colour's own lava cracks. */
interface JointBlend { map: THREE.Texture; tileH: number; height: number; vPhase: number }
/** Per-neck variation so nine necks do not read as one stamp. moss: head-8's approved toxic-moss half keeps its green. */
interface NeckLook { moss: boolean; lavaGain: number; lavaPhase: number; seed: number; vPhase: number; headGain: number; headSat: number; seam: number }
/** blend: on a head, fade its stub into the tube's own skin over the last \`height\` above the joint
 * (cylindrical projection with the tube's UV layout), so the colour is identical across the joint. */
function darkMaterial(source: Standard, key: string, look: NeckLook, blend?: JointBlend, tube = false): Standard {
  const material = source.clone();
  for (const t of [material.map, material.normalMap, material.roughnessMap]) if (t) { t.anisotropy = 16; t.needsUpdate = true; }
  material.metalness = .12; material.roughness = 1; material.envMapIntensity = .35;
  material.emissive.set(0x000000); material.emissiveMap = null; material.emissiveIntensity = 1;
  material.aoMap = null;
  worldPosition(material, `xl-dark-${key}-${look.moss}-${tube}`, `
    float depth = max(0.0, -vShaftWorld.y);
    outgoingLight *= exp(-depth * (0.46 + depth * 0.32));
  `);
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.lavaTime = lavaTime;
    Object.assign(shader.uniforms, { lavaGain: { value: look.lavaGain }, lavaPhase: { value: look.lavaPhase }, tubeSeed: { value: look.seed }, tubePhase: { value: look.vPhase }, seamPattern: { value: look.seam }, albedoGain: { value: blend ? look.headGain : 1 }, satGain: { value: blend ? look.headSat : 1 } });
    if (blend) {
      Object.assign(shader.uniforms, { neckMap: { value: blend.map }, neckTile: { value: blend.tileH }, neckBlend: { value: blend.height }, neckPhase: { value: blend.vPhase } });
      // Radial (tube-like) normal in view space, so the stub shades like the tube right at the joint.
      shader.vertexShader = "varying vec3 vRadialView; varying vec3 vLocalN;\n" + shader.vertexShader.replace("#include <project_vertex>",
        "vRadialView = normalize(normalMatrix * normalize(vec3(position.x, 0.0, position.z) + vec3(1e-5))); vLocalN = normal;\n#include <project_vertex>");
    }
    shader.fragmentShader = (blend ? "#define JOINT_BLEND\nuniform sampler2D neckMap; uniform float neckTile; uniform float neckBlend; uniform float neckPhase;\n" : "")
      + (look.moss ? "#define KEEP_MOSS\n" : "") + "uniform float lavaGain; uniform float lavaPhase;\n"
      + (blend ? "varying vec3 vRadialView; varying vec3 vLocalN;\n" : "")
      + (tube ? "#define TUBE_VAR\n" : "")
      + "uniform float tubeSeed; uniform float tubePhase; uniform float seamPattern; uniform float albedoGain; uniform float satGain; float lavaVar = 1.0;\n"
      + "float xlHash(float n) { return fract(sin(n * 12.9898 + tubeSeed * 78.233) * 43758.5453); }\n"
      + "float xlH3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n"
      + "float xlN3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);\n"
      + "  return mix(mix(mix(xlH3(i), xlH3(i + vec3(1,0,0)), f.x), mix(xlH3(i + vec3(0,1,0)), xlH3(i + vec3(1,1,0)), f.x), f.y),\n"
      + "             mix(mix(xlH3(i + vec3(0,0,1)), xlH3(i + vec3(1,0,1)), f.x), mix(xlH3(i + vec3(0,1,1)), xlH3(i + vec3(1,1,1)), f.x), f.y), f.z); }\n"
      + "float xlFbm(vec3 p) { return .5 * xlN3(p) + .3 * xlN3(p * 2.03) + .2 * xlN3(p * 4.11); }\n"
      + "uniform float lavaTime; float lavaMask; float lavaCore;\n" + shader.fragmentShader
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      #ifdef JOINT_BLEND
        normal = normalize(mix(normal, normalize(vRadialView) * (gl_FrontFacing ? 1.0 : -1.0), .85 * (1.0 - smoothstep(0.0, neckBlend, vRigRest.y))));
      #endif`)
      .replace("#include <map_fragment>", `#include <map_fragment>
      #ifdef JOINT_BLEND
      {
        float wj = (1.0 - smoothstep(0.0, neckBlend, vRigRest.y)) * smoothstep(.25, .6, length(normalize(cross(dFdx(vRigRest), dFdy(vRigRest))).xz)) * smoothstep(.1, .55, length(normalize(vLocalN).xz));
        if (wj > 0.0) {
          // Tube layout (Blender export): u = (atan2(-z, x) + PI) / 2PI, V grows downward from the joint.
          float u = (atan(-vRigRest.z, vRigRest.x) + 3.14159265) / 6.2831853;
          vec2 tuv = vec2(u, -vRigRest.y / neckTile + neckPhase);
          vec2 g0 = vec2(dFdx(u), dFdy(u)), g1 = vec2(dFdx(fract(u + .5)), dFdy(fract(u + .5)));
          vec2 gu = dot(g0, g0) < dot(g1, g1) ? g0 : g1;
          vec4 neck = textureGrad(neckMap, tuv, vec2(gu.x, dFdx(tuv.y)), vec2(gu.y, dFdy(tuv.y)));
          diffuseColor.rgb = mix(diffuseColor.rgb, neck.rgb, wj);
        }
      }
      #endif
      { float l0 = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = mix(vec3(l0), diffuseColor.rgb, satGain); }
      float veinShift = 0.0, tint = 1.0;
      #ifdef TUBE_VAR
      {
        // Per-segment random V offset (cross-faded over the first 18 % of each tile, so it still tiles seamlessly),
        // plus slow noise on tint, lava strength and vein width. Off on the top tile so the joint stays matched.
        float vv = vMapUv.y - tubePhase, seg = floor(vv), f = vv - seg;
        float o1 = seg >= 1.0 ? xlHash(seg) : 0.0, o0 = seg >= 2.0 ? xlHash(seg - 1.0) : 0.0;
        vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv);
        vec4 a = textureGrad(map, vMapUv + vec2(0.0, o1), gx, gy), b = textureGrad(map, vMapUv + vec2(0.0, o0), gx, gy);
        diffuseColor.rgb = mix(b.rgb, a.rgb, smoothstep(0.0, .18, f));
        float fade = smoothstep(1.0, 2.0, vv);
        float n1 = .5 + .3 * sin(vv * .9 + tubeSeed * 6.1) + .2 * sin(vv * 2.3 + tubeSeed * 2.7);
        float n2 = .5 + .3 * sin(vv * 1.3 + tubeSeed * 3.3 + 1.1) + .2 * sin(vv * 3.1 + tubeSeed);
        float n3 = .5 + .35 * sin(vv * .7 + tubeSeed * 4.9 + 2.0) + .15 * sin(vv * 2.9 + tubeSeed * 1.9);
        tint = mix(1.0, mix(.5, 1.4, n1), fade);
        veinShift = (n2 - .5) * .26 * fade;
        lavaVar = mix(1.0, mix(.22, 1.75, n3), fade);
        // Per-head identity (round 8): each neck's own lava is concentrated along one seam pattern —
        // 1 dorsal keel line, 2 spiral, 3 paired flank seams, 4 broken rings, 5 belly line.
        float ang = vMapUv.x * 6.2831853 - 3.14159265, sm = 1.0;
        if (seamPattern > .5 && seamPattern < 1.5) sm = exp(-pow((abs(ang) - 3.14159) / .45, 2.0));
        else if (seamPattern < 2.5 && seamPattern > 1.5) sm = smoothstep(.55, 1.0, sin(vv * 2.1 + ang));
        else if (seamPattern < 3.5 && seamPattern > 2.5) sm = exp(-pow((abs(ang) - 1.5708) / .4, 2.0));
        else if (seamPattern < 4.5 && seamPattern > 3.5) sm = smoothstep(.6, 1.0, sin(vv * 3.14159)) * (.6 + .4 * sin(ang * 3.0 + vv));
        else if (seamPattern > 4.5) sm = exp(-pow(ang / .5, 2.0));
        if (seamPattern > .5) lavaVar *= mix(1.0, mix(.18, 2.1, sm), fade);
      }
      #endif
      {
        vec3 s = sqrt(max(diffuseColor.rgb, 0.0)); // ~sRGB for thresholds
        float hot = smoothstep(.16 + veinShift, .36 + veinShift, s.r - max(s.g * .8, s.b * 1.1)) * smoothstep(.5, .72, s.r);
        lavaMask = hot;
        lavaCore = smoothstep(.2, .4, s.r - s.b) * smoothstep(.45, .7, s.g) * smoothstep(.86, .98, s.r);
        // Scales toward obsidian black; lava (and head-8's approved toxic moss) keep their own colour.
        float keep = hot;
        #ifdef KEEP_MOSS
        {
          // Head-8 toxic moss on the creature's left half (+angle side), with an fbm-noised organic edge.
          #ifdef JOINT_BLEND
            float ma = atan(-vRigRest.z, vRigRest.x), mv = -vRigRest.y / neckTile + neckPhase;
          #else
            float ma = vMapUv.x * 6.2831853 - 3.14159265, mv = vMapUv.y;
          #endif
          vec3 P = vec3(cos(ma) * 2.6, sin(ma) * 2.6, mv * 1.6);
          float f = xlFbm(P) + .5 * xlFbm(P * 2.3 + 7.1);
          float m = smoothstep(-.06, .06, sin(ma) + (f / 1.5 - .5) * 2.4);
          float gsrc = smoothstep(.04, .14, s.g - s.b) * smoothstep(-.1, .02, s.g - s.r);
          float lm = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
          vec3 mossC = mix(vec3(.5, .95, .14) * lm * 2.1, diffuseColor.rgb, gsrc);
          vec3 darkC = mix(diffuseColor.rgb, vec3(lm * .55, lm * .5, lm * .5), gsrc);
          diffuseColor.rgb = mix(darkC, mossC, m * (1.0 - hot));
          keep = max(keep, m * (1.0 - hot));
        }
        #endif
        float lum = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
        diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, mix(.12, 1.0, keep)) * mix(.36 * tint * albedoGain, .75, keep); // scales black, not brown
      }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * 1.15, .64, 1.0);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance *= .015 + 2.4 * lavaMask; // strike tell / flinch flare lights the cracks and eyes, not the scales
      {
        // Lava light card: warm glow from deep in the shaft on downward-facing skin near the pit (no real light).
        vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        float nearPit = 1.0 - smoothstep(${(RADIUS * .9).toFixed(3)}, ${(RADIUS * 1.25).toFixed(3)}, length(vShaftWorld.xz));
        float low = 1.0 - smoothstep(-.5, 2.6, vShaftWorld.y);
        totalEmissiveRadiance += vec3(.55, .13, .02) * nearPit * low * max(0.0, -nW.y) * diffuseColor.rgb * 2.6;
      }
      {
        float pulse = lavaVar * lavaGain * (.78 + .22 * sin(lavaTime * 1.7 + lavaPhase + vShaftWorld.y * 1.3) * sin(lavaTime * .63 + lavaPhase * .7 + vShaftWorld.x * .7));
        // Slow, large-scale breakup so the cracks are not one even stamp along every neck.
        vec3 q = vShaftWorld * .55;
        float breakup = .5 + .25 * sin(q.x * 1.7 + q.y * 2.3 + lavaTime * .21 + lavaPhase) + .25 * sin(q.z * 2.1 - q.y * 1.3 + 1.7 + lavaPhase * 1.3);
        pulse *= mix(.35, 1.35, smoothstep(.15, .85, breakup));
        totalEmissiveRadiance += vec3(1.0, .26, .04) * lavaMask * .16 * pulse + vec3(1.0, .5, .14) * lavaCore * 1.5 * pulse;
      }`);
  };
  return material;
}
async function buildPitDecal(): Promise<void> {
  // Owner pick 28/11: lava-pit-b v1 try1 (Codex xm7) over the real shaft at the 1.6× pit size; its dark core
  // hides the neck roots below the lip while the cut floor and shaft keep the depth.
  const map = await texture("/art-src/kings/xiangliu-v4/pit/lava-pit-b.v1-try1-alpha-clean.png") // edge eroded 4 px + feathered dark (magick), owner pick kept;
  map.anisotropy = 16;
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(RADIUS * 3.1, RADIUS * 3.1),
    new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .95 }));
  for (const name of ["broken-raised-stone-lip", "authored-purple-black-radial-cracks"]) {
    const old = view.layers.ground.getObjectByName(name); if (old) old.visible = false;
  }
  // Lava cracks glow from the art's own orange: threshold the painted orange/red, cores brighter, slow pulse.
  const decalMaterial = decal.material as Standard;
  decalMaterial.onBeforeCompile = shader => {
    shader.uniforms.lavaTime = lavaTime;
    shader.fragmentShader = "uniform float lavaTime; float pitLava; float pitCore;\n" + shader.fragmentShader
      .replace("#include <map_fragment>", `#include <map_fragment>
        {
          vec3 c = sqrt(max(diffuseColor.rgb, 0.0));
          pitLava = smoothstep(.12, .32, c.r - max(c.g * .85, c.b * 1.2)) * smoothstep(.4, .65, c.r);
          pitCore = pitLava * smoothstep(.45, .7, c.g) * smoothstep(.85, .97, c.r);
          // The cut-out's light matte fringe: tighten the alpha and darken the soft edge.
          float ea = diffuseColor.a;
          float white = smoothstep(.68, .86, min(c.r, min(c.g, c.b)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .15, .15), white); // matte halo → rock grey
          // Round 8: erode the cut-out edge and feather it dark, so the pit sinks into the floor instead of a sticker rim.
          diffuseColor.rgb *= mix(.4, 1.0, smoothstep(.5, .95, ea));
        }`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        {
          vec2 q = vMapUv - .5;
          float pulse = .72 + .28 * sin(lavaTime * .8 + atan(q.y, q.x) * 3.0) * sin(lavaTime * .33 + length(q) * 11.0);
          totalEmissiveRadiance += (vec3(1.0, .3, .05) * pitLava * .9 + vec3(1.0, .55, .18) * pitCore * 1.8) * pulse;
        }`);
  };
  decalMaterial.customProgramCacheKey = () => "xl-lava-pit-b";
  decal.name = "lava-pit-b-v1-try1-decal"; decal.rotation.x = -Math.PI / 2; decal.position.y = .018; decal.renderOrder = 2;
  view.layers.ground.add(decal);
}
async function buildHeroMark(): Promise<void> {
  // Target stand-in uses the game's own formation-disc art, so the aim reads on screen.
  const map = await texture(OPEN_GROUND_URLS.disc);
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false }));
  mark.name = "hero-target-formation-disc"; mark.rotation.x = -Math.PI / 2; mark.position.set(hero.x, .02, hero.z);
  view.layers.ground.add(mark);
}
/** Owner 27/11 "Đầu to, cổ thon": heads 1.6× the rig scale. */
const HEAD_BIG = 1.6;
/** King height factor: tallest, crown ≥ 40 px inside the 55° frame (crownPx). */
const KING_H = .78;
/** Model units above the joint over which a head's stub fades into its tube's skin. */
const QS = new URLSearchParams(location.search);
const JOINT_BLEND = QS.has("noblend") ? 1e-4 : .2, SLEEVE = QS.has("nosleeve") ? 1e-4 : .06;
const DARK = "/art-src/kings/xiangliu-v4/dark/tripo/";
/** Measured in Blender 28/11 (farthest jaw-height vertex, eyes forward, side renders): every split head has its snout on local +X. */
const SNOUT_SIGN = 1;
/** Closed mouths: the Tripo heads have no modelled jaw cavity. */
const JAW_SIGN = -1, JAW_RANGE = 0;
/** head-7 (design C, Tripo 28/11) split and baked like the others. Set back to "head-1" to use the placeholder. */
const HEAD_7 = "head-7";
/** Scale albedo trim per head: head-7's face/crest texture is paler bone than the others. */
// Sampled 28/11 from the Tripo base colour (non-lava texels): head-7 luminance .161 vs head-1 .163 (gain 1.01),
// median saturation .569 vs .458 (×.80). Its bone face reads paler in play, so the gain keeps a small extra trim.
const HEAD_GAIN: Record<string, number> = { "head-7": .82 };
const HEAD_SAT: Record<string, number> = { "head-7": .8 };
/** Round 8 per-head neck identity: lava seam pattern (bands on 4 and 6 are sculpted plates; head-8 keeps its moss). */
const SEAM: Record<string, number> = { "head-1": 1, "head-2": 2, "head-3": 3, "head-5": 5, "head-7": 4, "head-9": 2, "head-4": 0, "head-6": 3, "head-8": 0 };
/** Ring slot → head file. Slot 0 is the king (head-5, centre back); 1 and 2 are the strikers. */
const SLOT_HEADS = ["head-5", "head-1", "head-2", "head-3", "head-4", "head-6", "head-8", "head-9", HEAD_7];
async function buildNecks(): Promise<void> {
  const loader = new GLTFLoader();
  const files = [...new Set(SLOT_HEADS)];
  const loaded = new Map<string, { head: THREE.Object3D; tube: THREE.Mesh }>();
  await Promise.all(files.map(async file => {
    const [h, t] = await Promise.all([loader.loadAsync(`${DARK}${file}.head.glb`), loader.loadAsync(`${DARK}${file}.neck.glb`)]);
    let tube: THREE.Mesh | undefined; t.scene.traverse(o => { if (!tube && o instanceof THREE.Mesh) tube = o; });
    tube!.updateWorldMatrix(true, false);
    loaded.set(file, { head: h.scene, tube: tube! });
  }));
  // Bases: the king tallest in the middle-back; eight necks around the lip, back ones taller.
  // Coordinator 28/11: bases spread evenly round the whole lip (more negative space), heights varied more;
  // the king stays tallest, centre-back, low enough that its crown clears the 55° frame.
  const ring = [
    { a: Math.PI, r: .05, h: KING_H, lean: .1 },
    { a: -.4, r: .62, h: .55, lean: .12, fan: 1.2 }, { a: .4, r: .62, h: .78, lean: .1, fan: 1.2 },
    { a: -1.2, r: .66, h: .98, lean: .2, fan: 2.0 }, { a: 1.2, r: .66, h: .62, lean: .14, fan: 2.0 },
    { a: -1.85, r: .66, h: .7, lean: .16, fan: 1.9 }, { a: 1.85, r: .66, h: .92, lean: .16, fan: 1.9 },
    { a: -2.3, r: .66, h: .42, lean: .12, fan: 2.3 }, { a: 2.3, r: .66, h: .56, lean: .14, fan: 2.3 },
  ];
  for (let i = 0; i < 9; i++) {
    const king = i === 0, spot = ring[i]!, file = SLOT_HEADS[i]!, source = loaded.get(file)!;
    const head = clone(source.head);
    const scale = SCALE * NECK_LENGTH * (king ? 1.5 : 1 + .04 * Math.sin(i * 2.7));
    const cut = king ? 1 : 1.13; // neck length unit (kept from the approved layout)
    const striker = STRIKERS.includes(i);
    // Seamless tube: whole tiles of the baked stub skin stacked end to end at true scale (V continues).
    // Round 8 (owner "Làm lại cổ"): the segment is the Blender-sculpted neck (head-N.neck.glb): the baked tube
    // as basis plus a "sculpt" shape key (flattened section, dorsal keel, flat belly scutes, armored bands on 4/6).
    const piece = source.tube.geometry.clone().applyMatrix4(source.tube.matrixWorld);
    piece.deleteAttribute("normal");
    piece.computeBoundingBox();
    // Per-neck variation: scale size ±10 % (tile height), pattern phase (V offset), lava gain and pulse phase.
    const vScale = 1 + .1 * Math.sin(i * 2.17 + .4), vPhase = (i * .618) % 1;
    const look: NeckLook = { moss: file === "head-8", lavaGain: .7 + .55 * ((i * .37 + .21) % 1), lavaPhase: i * 1.93, seed: (i * .7548 + .13) % 1, vPhase, headGain: HEAD_GAIN[file] ?? 1, headSat: HEAD_SAT[file] ?? 1, seam: SEAM[file] ?? 0 };
    piece.translate(0, -piece.boundingBox!.min.y, 0).scale(1, vScale, 1);
    const pieceH = piece.boundingBox!.max.y - piece.boundingBox!.min.y; // translate/scale already refreshed the box
    const total = (king ? 3 : striker ? 4 : 2) * cut;
    const n = Math.ceil(total / pieceH);
    // Built top-down from the joint so the top tile's edge always meets the head at the same texel row.
    // c = -1 is a short sleeve above the joint that dives inside the head's stub (hidden), so the stub's
    // jagged scale edge overlaps real tube skin instead of ending on a flat cut line.
    // Scales grow toward the pit (coordinator 28/11): tile c is up to 1.4× taller; the top tile stays 1× for the joint.
    const tiles: { c: number; top: number; h: number }[] = [{ c: -1, top: total + pieceH, h: pieceH }];
    for (let c = 0, top = total; top > -pieceH && c < 4 * n; c++) { const h = pieceH * (1 + .4 * THREE.MathUtils.smoothstep(c, 0, 5)); tiles.push({ c, top, h }); top -= h; }
    void n;
    const geometry = mergeVertices(mergeGeometries(tiles.map(({ c, top, h }) => {
      const g = piece.clone().scale(1, h / pieceH, 1).translate(0, top - h, 0), uv = g.getAttribute("uv") as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) + c + vPhase); // glTF V is flipped: continue downward
      if (c < 0) { const p = g.getAttribute("position") as THREE.BufferAttribute; for (let k = 0; k < p.count; k++) p.setY(k, Math.min(p.getY(k), total + SLEEVE)); }
      return g;
    }))!, 1e-5);
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    const rest = new Float32Array(position.array.length);
    const visibleFrom = striker ? total / 2 : king ? 2 * cut : 0; // strikers keep a reserve inside the pit
    const k = scale * HEAD_BIG;
    let radius = 0;
    const sculpt = geometry.morphAttributes.position?.[0] as THREE.BufferAttribute | undefined;
    for (let v = 0; v < position.count; v++) {
      const y = position.getY(v);
      // Below the joint ≥ the stub: exactly the stub's section at the head, thickening smoothly to +40 % at the pit.
      const u = THREE.MathUtils.clamp((y - visibleFrom) / (total - visibleFrom), 0, 1);
      const taper = (1 + .4 * (1 - THREE.MathUtils.smoothstep(u, 0, .9))) * (1 - .3 * THREE.MathUtils.smoothstep(y, total, total + SLEEVE));
      // The sculpted form fades in below the collar so the joint ring still equals the head stub.
      const w = 1 - THREE.MathUtils.smoothstep(y, total - .24, total - .02);
      const x = position.getX(v) + (sculpt ? sculpt.getX(v) * w : 0), z = position.getZ(v) + (sculpt ? sculpt.getZ(v) * w : 0);
      rest[v * 3] = x * k * taper; rest[v * 3 + 1] = Math.max(0, y) * k; rest[v * 3 + 2] = z * k * taper;
      if (y > total - .01 && y <= total) radius = Math.max(radius, Math.hypot(position.getX(v), position.getZ(v)));
    }
    geometry.morphAttributes = {};
    // Normals from the sculpted rest shape (keel and scute steps shade as form).
    (position.array as Float32Array).set(rest); position.needsUpdate = true; geometry.computeVertexNormals();
    position.setUsage(THREE.DynamicDrawUsage);
    // Head and tube share the dark material settings; each keeps its own maps.
    head.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.material = darkMaterial(o.material as Standard, `head-${king}`, look,
        { map: (source.tube.material as Standard).map!, tileH: pieceH, height: JOINT_BLEND, vPhase }); o.frustumCulled = false;
    });
    const tubeMaterial = darkMaterial(source.tube.material as Standard, "tube", look, undefined, true);
    const mesh = new THREE.Mesh(geometry, tubeMaterial); mesh.frustumCulled = false;
    mesh.name = `${file}-slot${i}-tube`;
    head.name = `${file}-slot${i}-head`;
    head.matrixAutoUpdate = false;
    // Bite point: the snout tip measured from the mesh (farthest +X vertex).
    const tipLocal = new THREE.Vector3(-Infinity, 0, 0);
    head.updateMatrixWorld(true);
    head.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const a = o.geometry.getAttribute("position") as THREE.BufferAttribute, p = new THREE.Vector3();
      for (let j = 0; j < a.count; j++) { p.fromBufferAttribute(a, j).applyMatrix4(o.matrix); if (p.x > tipLocal.x) tipLocal.copy(p); }
    });
    const jaw = new THREE.Group(); jaw.name = "mouth-anchor"; head.add(jaw);
    const flare: Standard[] = [];
    head.traverse(o => { if (o instanceof THREE.Mesh && !Array.isArray(o.material)) flare.push(o.material as Standard); });
    // Lip base on the pit edge, angle 0 = toward the hero (+Z).
    const dir = new THREE.Vector3(Math.sin(spot.a), 0, Math.cos(spot.a));
    const lip = dir.clone().multiplyScalar(spot.r * RADIUS * .9).setY(.2);
    const deep = dir.clone().multiplyScalar(spot.r * RADIUS * .75).setY(-1.6);
    const tubeLength = total * k, visibleLength = (total - visibleFrom) * k;
    necks.push({ head, jaw, jawRest: jaw.quaternion.clone(), cut, scale, tube: mesh, rest, restN: Float32Array.from((geometry.getAttribute("normal") as THREE.BufferAttribute).array), tubeLength, visibleLength, slide: 0,
      lip, deep, height: spot.h, lean: spot.lean, spread: spot.a, phase: i * 2.39996, index: i,
      biteLocal: tipLocal, contact: new THREE.Vector3(), strikeReach: 0, tip: new THREE.Vector3(), aim: new THREE.Vector3(), king, lungeNow: 0, fan: (spot as { fan?: number }).fan ?? 1, minBend: 0, diameter: 2 * radius * k * 1.05, hinge: new THREE.Vector3(0, 0, 1), flare, file, roll: 0, persona: PERSONAS[i]! });
    view.layers.actors.add(head, mesh);
  }
}

interface AtlasSpec { file: string; cols: number; rows: number; frames: number; fps: number }
interface Smoke { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; spec: AtlasSpec; phase: number; ring: boolean; angle: number }
type ImpactKind = "dust" | "crack" | "ring" | "spark";
interface Dust { mesh: Smoke["mesh"]; neckIndex: number; upright: boolean; crack?: boolean; kind: ImpactKind; rot: number; frames: number }
interface Ember { mesh: Smoke["mesh"]; angle: number; phase: number }
const embers: Ember[] = [];
const smoke: Smoke[] = [];
const dust: Dust[] = [];
const smokeVertex = `varying vec2 vUv; varying vec3 vWorld;
  void main() { vUv = uv; vec4 world = modelMatrix * vec4(position, 1.0); vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world; }`;
const smokeFragment = `uniform sampler2D atlas; uniform vec2 grid; uniform float frame;
  uniform float frames; uniform float alpha; uniform vec3 tint; uniform float ring;
  varying vec2 vUv; varying vec3 vWorld;
  vec4 cell(float index) {
    vec2 c = vec2(mod(index, grid.x), grid.y - 1.0 - floor(index/grid.x));
    vec2 inset = mix(vec2(0.005), vec2(0.995), vUv);
    return texture2D(atlas, (c + inset) / grid);
  }
  void main() {
    vec4 ink = mix(cell(floor(frame)), cell(mod(floor(frame)+1.0, frames)), fract(frame));
    float edge = smoothstep(0.0, 0.10, min(min(vUv.x,vUv.y),min(1.0-vUv.x,1.0-vUv.y)));
    float hole = mix(1.0, smoothstep(${(RADIUS * .93).toFixed(3)}, ${(RADIUS * 1.03).toFixed(3)}, length(vWorld.xz)), ring);
    gl_FragColor = vec4(ink.rgb * tint, ink.a * alpha * edge * hole);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
async function buildSmoke(): Promise<void> {
  const specs: AtlasSpec[] = [
    // Owner 28/11: slow dark volcanic smoke columns curling up from the rim (library soft smoke loops, tinted ash).
    { file: "beast/beast-death-ink-smoke", cols: 8, rows: 4, frames: 31, fps: 0 },
    { file: "meta/meditation-heart-demon-smoke-loop", cols: 8, rows: 8, frames: 48, fps: 7 },
    { file: "boss/boss-death-ink-smoke-ring", cols: 8, rows: 4, frames: 31, fps: 6 },
  ];
  const maps = await Promise.all(specs.map(spec => texture(VFX + spec.file + ".atlas.png")));
  for (let i = 0; i < 12; i++) {
    const ring = i >= 10, specIndex = ring ? 2 : i % 2, spec = specs[specIndex]!;
    const material = new THREE.ShaderMaterial({
      vertexShader: smokeVertex, fragmentShader: smokeFragment, transparent: true,
      depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: { atlas: { value: maps[specIndex]! }, grid: { value: new THREE.Vector2(spec.cols, spec.rows) },
        frames: { value: spec.frames }, frame: { value: 0 }, alpha: { value: 0 },
        tint: { value: new THREE.Color(ring ? "#2a1d1a" : "#4a3a34") }, ring: { value: ring ? 1 : 0 } },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.name = ring ? "ink-smoke-mouth-ring" : `rising-${spec.file}`;
    if (ring) { mesh.rotation.x = -Math.PI / 2; mesh.position.y = .025 + (i - 10) * .015; mesh.scale.setScalar(RADIUS * 2.9); }
    view.layers.fx.add(mesh);
    smoke.push({ mesh, spec, phase: i * .618, ring, angle: i * Math.PI * 2 / 10 });
  }
  // Strike impact (coordinator 28/11): layered library art, all tinted dark ember and additive —
  // rock-ring ground dust, three ember spark sprays, a cracked-ground decal that lingers, and a short shockwave ring.
  const [dustMap, sparkMap, crackMap, ringMap, emberMap] = await Promise.all([
    texture(VFX + "earth/earth-ground-impact.atlas.png"), texture(VFX + "fire/fire-spark-spray.atlas.png"),
    texture(VFX + "thunder/thunder-scorch-crack-top.atlas.png"), texture(VFX + "fire/fire-ring-burst.atlas.png"),
    texture(VFX + "cutin-mat/cutin-ember-drift.atlas.png"),
  ]);
  const layer = (map: THREE.Texture, cols: number, rows: number, frames: number, tint: string) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    vertexShader: smokeVertex, fragmentShader: smokeFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, uniforms: { atlas: { value: map }, grid: { value: new THREE.Vector2(cols, rows) },
      frames: { value: frames }, frame: { value: 0 }, alpha: { value: 0 }, tint: { value: new THREE.Color(tint) }, ring: { value: 0 } } }));
  for (const neckIndex of STRIKERS) {
    const add = (kind: ImpactKind, mesh: Smoke["mesh"], frames: number, rot = 0, upright = false) => {
      mesh.name = `strike-${kind}-${neckIndex}`; mesh.visible = false;
      if (!upright) mesh.rotation.x = -Math.PI / 2;
      view.layers.fx.add(mesh); dust.push({ mesh, neckIndex, upright, kind, rot, frames, crack: kind === "crack" });
    };
    add("crack", layer(crackMap, 8, 4, 31, "#c8501c"), 31);
    add("dust", layer(dustMap, 8, 4, 32, "#e06a24"), 32);
    add("ring", layer(ringMap, 8, 4, 32, "#ff7a2e"), 32);
    for (const rot of [-.5, 1.4, 3.3]) add("spark", layer(sparkMap, 4, 6, 24, "#ffb060"), 24, rot, true);
  }
  // Owner 28/11: ember sparks floating up out of the pit (library fire-embers-rising loop), subdued.
  for (let i = 0; i < 14; i++) {
    const mesh = layer(emberMap, 8, 8, 48, "#ff8a3a"); (mesh.material.uniforms.tint!.value as THREE.Color).setRGB(2.6, 1.15, .4);
    mesh.name = `pit-embers-${i}`;
    view.layers.fx.add(mesh); embers.push({ mesh, angle: i * Math.PI * 2 / 14 + .3, phase: i * .37 });
  }
}

const GROUND_CLEAR = .6;
/** Strike pose: collar height; the snout dip is per style (STYLES.dip), tuned so probe().mouthY ≈ 1.3 m at contact (round 10). */
const STRIKE_COLLAR_Y = Number(QS.get("collar") ?? .55), STRIKE_DIP_DEG = Number(QS.get("dip") ?? 33);
const smooth = (t: number) => { const x = THREE.MathUtils.clamp(t, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
/** Round 9 (owner: "8 cái cứ lắc lư lắc lư nhìn y hệt nhau"): every head has its own rest silhouette, idle
 * behaviour and strike style. Offsets are in units of the neck's height H (forward = toward the hero). */
type PoseKind = "king" | "upright" | "hook" | "side" | "rear" | "J" | "droop";
type IdleKind = "regal" | "breathe" | "dart" | "weave" | "tilt" | "hiss" | "watch";
type StrikeStyle = "snap" | "rise" | "hook";
interface Persona { pose: PoseKind; idle: IdleKind; lenK: number; seed: number; side: number; strike?: StrikeStyle }
const PERSONAS: Persona[] = [
  { pose: "king", idle: "regal", lenK: 1, seed: .11, side: 1 },
  { pose: "hook", idle: "dart", lenK: .9, seed: .37, side: -1, strike: "snap" },
  { pose: "rear", idle: "hiss", lenK: 1.1, seed: .73, side: 1 },
  { pose: "side", idle: "tilt", lenK: 1, seed: .19, side: -1, strike: "hook" },
  { pose: "upright", idle: "breathe", lenK: 1.12, seed: .58, side: 1, strike: "rise" },
  { pose: "J", idle: "weave", lenK: 1.05, seed: .91, side: -1 },
  { pose: "droop", idle: "watch", lenK: .86, seed: .44, side: 1 },
  { pose: "rear", idle: "breathe", lenK: .95, seed: .27, side: -1 },
  { pose: "hook", idle: "weave", lenK: .9, seed: .66, side: 1 },
];
const STRIKERS = [1, 4, 3]; // round 10: snap (front-left) and rise (right side) strike from opposite sides
const IDLE_GAIN = 3.6, IDLE_ANGLE_GAIN = 2.3; // round 10 "Cường điệu thêm": idle reads at play distance
/** Rest silhouettes: p2 (mid) and p3 (collar) offsets [forward, up, side] and a pitch bias (rad, + = snout up). */
const POSES: Record<PoseKind, { p2: [number, number, number]; p3: [number, number, number]; pitch: number }> = {
  king: { p2: [-.05, 0, 0], p3: [0, 0, 0], pitch: .05 },
  upright: { p2: [-.22, .15, 0], p3: [.08, .22, 0], pitch: .08 },      // tall upright S
  hook: { p2: [-.12, -.12, 0], p3: [.42, -.3, 0], pitch: -.12 },       // low coiled hook leaning forward
  side: { p2: [0, .14, .14], p3: [.04, .2, .26], pitch: 0 },         // leaning out to one side
  rear: { p2: [-.32, .08, 0], p3: [-.3, .12, 0], pitch: .22 },          // arched back, rearing cobra
  J: { p2: [-.18, .32, 0], p3: [.36, -.12, 0], pitch: -.2 },            // deep J: up high, then hooks down
  droop: { p2: [.1, -.3, 0], p3: [.5, -.48, 0], pitch: -.28 },          // drooping, predatory, near the ground
};
/** Hash in [0, 1). */
const h01 = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Smooth 1D value noise in [-1, 1] (eased between hashed knots). */
function vnoise(t: number, seed: number): number {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return (h01(i + seed * 97) * (1 - u) + h01(i + 1 + seed * 97) * u) * 2 - 1;
}
/** Piecewise-constant random target in [-1, 1] that changes every `period` s (jittered) with an eased `ease` s snap. */
function snapTarget(t: number, period: number, ease: number, seed: number): number {
  const k = Math.floor(t / period), local = t - k * period;
  const start = .15 * period * h01(k + seed * 31);  // when inside the slot the change happens
  const prev = h01(k - 1 + seed * 53) * 2 - 1, next = h01(k + seed * 53) * 2 - 1;
  const x = THREE.MathUtils.clamp((local - start) / ease, 0, 1);
  return prev + (next - prev) * x * x * (3 - 2 * x);
}
/** Occasional event envelope (0..1): in each `period` slot fires with probability `p`, rises/holds/falls over `dur`. */
function eventEnv(t: number, period: number, dur: number, p: number, seed: number): number {
  const k = Math.floor(t / period); if (h01(k + seed * 17) > p) return 0;
  const at = (period - dur) * h01(k + seed * 41), x = (t - k * period - at) / dur;
  if (x <= 0 || x >= 1) return 0;
  return Math.sin(Math.PI * x) ** 2;
}
interface Idle { fwd: number; up: number; side: number; yaw: number; pitch: number; roll: number }
const idleNow: Idle = { fwd: 0, up: 0, side: 0, yaw: 0, pitch: 0, roll: 0 };
/** Per-head idle behaviour (units of H for offsets, radians for angles). No shared sine, no shared phase. */
function idleMotion(neck: Neck, t: number, out: Idle): Idle {
  const P = neck.persona, s = P.seed * 10;
  out.fwd = out.up = out.side = out.yaw = out.pitch = out.roll = 0;
  // Everyone breathes a little, on its own slow period (2.3–5.3 s) plus noise.
  const breathP = 2.3 + 3 * P.seed;
  out.up += .025 * Math.sin(t * 2 * Math.PI / breathP + s) + .012 * vnoise(t * .6, s);
  switch (P.idle) {
    case "regal": // the king: slow, heavy, calm
      out.up += .04 * Math.sin(t * 2 * Math.PI / 5.1 + s); out.yaw = .06 * vnoise(t * .25, s); out.pitch = .03 * vnoise(t * .2, s + 3);
      break;
    case "breathe": // slow heavy breathing: the chest swells up and back, the head barely moves
      out.up += .07 * Math.sin(t * 2 * Math.PI / 3.7 + s) ** 3; out.fwd = -.04 * Math.sin(t * 2 * Math.PI / 3.7 + s);
      out.pitch = .05 * Math.sin(t * 2 * Math.PI / 3.7 + s + .6); out.yaw = .05 * vnoise(t * .3, s);
      break;
    case "dart": // twitchy look-around: quick eased snaps between gaze targets, small jitter
      out.yaw = .3 * snapTarget(t, 1.3 + .4 * P.seed, .16, s); out.pitch = .14 * snapTarget(t + .37, 1.9, .12, s + 5);
      out.fwd = .04 * snapTarget(t + .8, 2.1, .2, s + 9); out.side = .03 * vnoise(t * 2.2, s);
      break;
    case "weave": // low weave side to side: a slow figure-eight
      { const w = t * 2 * Math.PI / (3.1 + 1.6 * P.seed) + s;
        out.side = .13 * Math.sin(w); out.fwd = .05 * Math.sin(2 * w); out.yaw = -.25 * Math.cos(w); out.roll = .1 * Math.sin(w); }
      break;
    case "tilt": // head tilt and a tongue-flick pause: a cocked hold, then a tiny triple flick of the snout
      { const tilt = snapTarget(t, 3.3, .35, s), flick = eventEnv(t, 2.9, .45, .7, s + 2);
        out.roll = .32 * tilt; out.yaw = .12 * tilt; out.pitch = .08 * flick * Math.sin(t * 40); out.fwd = .05 * flick; }
      break;
    case "hiss": // hiss: rear back with a wide head, hold, then settle (repeats on its own clock)
      { const h = eventEnv(t, 4.3, 1.4, .85, s + 1);
        // ≈ 0.8 m rear-back at the 3.6 idle gain
        out.fwd = -.055 * h; out.up = out.up + .035 * h; out.pitch = .14 * h; out.yaw = .05 * vnoise(t * .5, s); }
      break;
    case "watch": // stares at the hero almost still, then snaps to a new angle and holds
      out.yaw = .3 * snapTarget(t, 4.7, .16, s); out.pitch = .08 * snapTarget(t + 2, 4.7, .16, s + 7);
      out.up += .008 * vnoise(t * 3, s);
      break;
  }
  // Judges (round 9): the idle read as near-static at play distance — scale every behaviour up so it reads at 55°.
  out.fwd *= IDLE_GAIN; out.up *= IDLE_GAIN; out.side *= IDLE_GAIN; out.yaw *= IDLE_ANGLE_GAIN; out.pitch *= IDLE_ANGLE_GAIN; out.roll *= IDLE_ANGLE_GAIN;
  // Occasional events: a glance at a neighbour, a short recoil.
  const glance = eventEnv(t, 6.1 + 2 * P.seed, 1.1, .5, s + 11);
  out.yaw += glance * (P.side > 0 ? .55 : -.55);
  const recoil = eventEnv(t, 7.3 + 3 * P.seed, .5, .35, s + 13);
  out.fwd -= .3 * recoil; out.up += .14 * recoil;
  return out;
}
/** Strike timing per style: anticipation (pull back), lunge, hold, recovery with follow-through. */
const STYLES: Record<StrikeStyle, { windup: number; lunge: number; hold: number; recover: number; rise: number; hookSide: number; dip: number }> = {
  snap: { windup: .34, lunge: .11, hold: .08, recover: .55, rise: -.45, hookSide: 0, dip: 22 },  // coils back low, then whips out
  rise: { windup: 1.25, lunge: .26, hold: .16, recover: .7, rise: .95, hookSide: 0, dip: 35 },  // rears to ~1.5× rest height, holds .3 s, lunges
  hook: { windup: .45, lunge: .22, hold: .1, recover: .55, rise: .1, hookSide: 1, dip: 26 },   // sideways hook bite
};
let strikeStyle: StrikeStyle = "snap", strikerIndex = 1, strikeCount = 0;
const styleOf = () => STYLES[strikeStyle];
const contactAt = () => styleOf().windup + styleOf().lunge;
const strikeDuration = () => { const st = styleOf(); return st.windup + st.lunge + st.hold + st.recover; };
function pickStriker(): void { strikerIndex = STRIKERS[strikeCount++ % STRIKERS.length]!; strikeStyle = PERSONAS[strikerIndex]!.strike ?? "snap"; }
let strikeRise = 0, strikeHook = 0, strikeArc = 0, flinchYaw = 0;
const WINDUP = .4, LUNGE = .22, JAW_OPEN = 0;
// Rear 400 ms → lunge 220 ms → hold 100 ms → recover 500 ms (ease-out, overshoot, settle).
const CONTACT = WINDUP + LUNGE, RECOVER_AT = CONTACT + .1, RECOVERY = .5;
const STRIKE_DURATION = RECOVER_AT + RECOVERY, DUST_DURATION = .72;
let time = 0, strikeStart = -Infinity, paused = false, ready = false, recording = false, disposed = false;
function strikeAmount(seconds: number): number {
  const st = styleOf();
  if (seconds < 0 || seconds >= strikeDuration()) return 0;
  if (seconds < st.windup) return 0;
  // Snap: an accelerating whip (ease-in-heavy); others ease in and out.
  if (seconds < st.windup + st.lunge) { const x = (seconds - st.windup) / st.lunge; return strikeStyle === "snap" ? 1 - (1 - x) ** 3 * (1 - x * .5) : smooth(x); }
  const recAt = st.windup + st.lunge + st.hold;
  if (seconds < recAt) return 1;
  const x = THREE.MathUtils.clamp((seconds - recAt) / st.recover, 0, 1);
  // Eased return that swings ~12 % past rest (follow-through) before settling.
  return 1 - smooth(x) - .12 * Math.sin(Math.PI * x) * x;
}
function windupAmount(seconds: number): number {
  const st = styleOf();
  if (seconds < 0 || seconds >= st.windup + st.lunge) return 0;
  return seconds < st.windup ? smooth(seconds / st.windup) ** 2 : 1 - smooth((seconds - st.windup) / st.lunge);
}
const UP = new THREE.Vector3(0, 1, 0), MAX_PITCH = THREE.MathUtils.degToRad(25), KING_PITCH = THREE.MathUtils.degToRad(22), SAMPLES = 48;
const pts = [0, 1, 2, 3, 4].map(() => new THREE.Vector3());
// Neck path = straight shaft segment (deep → lip, vertical) + one cubic Bézier (lip → collar).
// A Bézier can't kink: its tangents at both ends are fixed (up at the lip, crown axis at the collar).
const curve = new THREE.CurvePath<THREE.Vector3>();
const shaftLine = new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3());
const neckBez = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
/** Second segment (coordinator 28/11): the lip→collar cubic is split at t = .5 (identical curve at idle); on the
 * strike the two halves bow to opposite sides so the neck is a true S from above and from the side. */
const neckBez2 = new THREE.CubicBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
const cA = new THREE.Vector3(), cB = new THREE.Vector3(), cC = new THREE.Vector3(), cD = new THREE.Vector3(), sOff = new THREE.Vector3();
curve.add(shaftLine); curve.add(neckBez); curve.add(neckBez2);
let bendRelax = 0;
const SAMPLES_DUMMY = 0; void SAMPLES_DUMMY;
const samplesP = Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3());
const samplesD = Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3());
const samplesZ = Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3());
const samplesT = Array.from({ length: SAMPLES + 1 }, () => new THREE.Vector3());
const frontLip = new THREE.Vector3(), look = new THREE.Vector3(), radial = new THREE.Vector3(), toHeroFlat = new THREE.Vector3(), sideVec = new THREE.Vector3(), tmp = new THREE.Vector3(), tangentV = new THREE.Vector3();
const basis = new THREE.Matrix4(), headMatrix = new THREE.Matrix4(), xAxis = new THREE.Vector3(), zAxis = new THREE.Vector3();
/** Bend the straight tube along the curve with parallel-transported frames (dorsal +X faces back, then up). */
function deformTube(neck: Neck): void {
  for (let k = 0; k <= SAMPLES; k++) curve.getPointAt(k / SAMPLES, samplesP[k]!);
  curve.getTangentAt(0, tangentV);
  // Tube +X (pearl belly side of the Tripo neck) faces the hero and camera; jade back-scales behind.
  samplesD[0]!.copy(toHeroFlat).addScaledVector(tangentV, -toHeroFlat.dot(tangentV)).normalize();
  for (let k = 0; k <= SAMPLES; k++) {
    curve.getTangentAt(k / SAMPLES, tangentV);
    if (k > 0) {
      const prev = samplesD[k - 1]!;
      samplesD[k]!.copy(prev).addScaledVector(tangentV, -prev.dot(tangentV)).normalize();
    }
    samplesZ[k]!.crossVectors(samplesD[k]!, tangentV).normalize(); samplesT[k]!.copy(tangentV);
  }
  // Spread the residual twist along the neck so the top ring's +X (belly) matches the head's snout.
  const endT = samplesT[SAMPLES]!, endD = samplesD[SAMPLES]!;
  tmp.copy(neck.aim).addScaledVector(endT, -neck.aim.dot(endT)).normalize();
  const twist = Math.atan2(tmp2.crossVectors(endD, tmp).dot(endT), endD.dot(tmp));
  for (let k = 1; k <= SAMPLES; k++) {
    rotation.setFromAxisAngle(samplesT[k]!, twist * k / SAMPLES);
    samplesD[k]!.applyQuaternion(rotation); samplesZ[k]!.crossVectors(samplesD[k]!, samplesT[k]!).normalize();
  }
  const position = neck.tube.geometry.getAttribute("position") as THREE.BufferAttribute;
  const out = position.array as Float32Array, rest = neck.rest, curveLen = curve.getLength(), restN = neck.restN;
  const normalAttr = neck.tube.geometry.getAttribute("normal") as THREE.BufferAttribute, outN = normalAttr.array as Float32Array;
  for (let v = 0; v < position.count; v++) {
    const x = rest[v * 3]!, y = rest[v * 3 + 1]!, z = rest[v * 3 + 2]!;
    const f = THREE.MathUtils.clamp((y - neck.slide) / curveLen, 0, 1) * SAMPLES, k = Math.min(SAMPLES - 1, Math.floor(f)), t = f - k;
    const excess = Math.max(0, y - neck.slide - curveLen), TE = samplesT[SAMPLES]!;
    const P0 = samplesP[k]!, P1 = samplesP[k + 1]!, D0 = samplesD[k]!, D1 = samplesD[k + 1]!, Z0 = samplesZ[k]!, Z1 = samplesZ[k + 1]!;
    out[v * 3] = TE.x * excess + P0.x + (P1.x - P0.x) * t + (D0.x + (D1.x - D0.x) * t) * x + (Z0.x + (Z1.x - Z0.x) * t) * z;
    out[v * 3 + 1] = TE.y * excess + P0.y + (P1.y - P0.y) * t + (D0.y + (D1.y - D0.y) * t) * x + (Z0.y + (Z1.y - Z0.y) * t) * z;
    out[v * 3 + 2] = TE.z * excess + P0.z + (P1.z - P0.z) * t + (D0.z + (D1.z - D0.z) * t) * x + (Z0.z + (Z1.z - Z0.z) * t) * z;
    // Rotate the authored normal with the same frame (was left in rest space → wrong, grey shading).
    const nx = restN[v * 3]!, ny = restN[v * 3 + 1]!, nz = restN[v * 3 + 2]!;
    const T = samplesT[k]!;
    outN[v * 3] = D0.x * nx + T.x * ny + Z0.x * nz; outN[v * 3 + 1] = D0.y * nx + T.y * ny + Z0.y * nz; outN[v * 3 + 2] = D0.z * nx + T.z * ny + Z0.z * nz;
  }
  position.needsUpdate = true; normalAttr.needsUpdate = true;
  neck.tube.geometry.computeBoundingSphere();
}
/** Head base sits on the curve end; head +Y (snout, measured) along the aim, +X (skull top) up. */
function placeHead(neck: Neck): void {
  // The head's joint ring (its local origin) sits exactly on the tube's top ring, coaxial and untwisted.
  const end = tmp.copy(samplesP[SAMPLES]!), aim = neck.aim;
  zAxis.copy(UP).addScaledVector(aim, -UP.dot(aim)).normalize();   // level "up" for the skull
  if (neck.roll) zAxis.applyAxisAngle(aim, neck.roll);               // strike: cocked head (matches the neck's end tangent)
  // Owner 27/11 "đầu boss … bị ngược": the old map sent head +Y (the crown) at the hero, so the crest
  // led. Both heads are upright portraits: face +X, crown +Y. Map +X→aim, +Y→up.
  tmp3.copy(aim).multiplyScalar(SNOUT_SIGN);
  xAxis.crossVectors(tmp3, zAxis);                                    // world for local +Z = X × Y
  basis.makeBasis(tmp3, zAxis, xAxis);
  headMatrix.makeTranslation(end.x, end.y, end.z).multiply(basis)
    .multiply(tmp4.makeScale(neck.scale * HEAD_BIG * 1, neck.scale * HEAD_BIG * 1, neck.scale * HEAD_BIG * 1));
  neck.head.matrix.copy(headMatrix); neck.head.matrixWorldNeedsUpdate = true; neck.head.updateMatrixWorld(true);
}
const tmp4 = new THREE.Matrix4(), tmp3 = new THREE.Vector3(), tmp2 = new THREE.Vector3();
/** Idle cobra hold + strike: rear back, lunge along the aim at head height, hold, recover. */
/** Shape the five control points for a given lunge amount and hidden depth below the lip. */
let bobNow = 0;
function shapeNeck(neck: Neck, H: number, sway: number, rear: number, lunge: number, depth: number): void {
  // On the lunge the neck slides to the hero-side lip, so the reach comes from the pit, not stretch.
  const p1 = pts[1]!.copy(neck.lip).lerp(frontLip, lunge * .8);
  pts[0]!.copy(p1).setY(p1.y - depth); // straight below the lip: no fold-back
  const PZ = POSES[neck.persona.pose], sd = neck.persona.side, rise = strikeRise, hookS = strikeHook;
  const p2 = pts[2]!.copy(neck.lip).addScaledVector(UP, H * .55).addScaledVector(toHeroFlat, -H * .06 - rear * 1.1).addScaledVector(UP, rear * .5)
    .addScaledVector(toHeroFlat, H * PZ.p2[0]).addScaledVector(UP, H * PZ.p2[1]).addScaledVector(sideVec, H * PZ.p2[2] * sd)
    .addScaledVector(sideVec, H * idleNow.side * .5).addScaledVector(UP, H * rise * .35)
    .addScaledVector(sideVec, Math.tan(sway) * H * .5)
    // Share the outward fan with the head so the neck flows in one smooth arc (no plumbing elbow).
    .addScaledVector(radial.set(neck.lip.x, 0, neck.lip.z).normalize(), neck.king ? 0 : H * .2 * neck.fan);
  const p3 = pts[3]!.copy(neck.lip).addScaledVector(UP, H * .9 + rear * .6).addScaledVector(toHeroFlat, H * neck.lean * .7 * neck.fan - rear * 1.0)
    .addScaledVector(UP, bobNow)
    .addScaledVector(sideVec, Math.tan(sway) * H * .95)
    .addScaledVector(toHeroFlat, H * (PZ.p3[0] + idleNow.fwd)).addScaledVector(UP, H * (PZ.p3[1] + idleNow.up + rise * .55))
    .addScaledVector(sideVec, H * (PZ.p3[2] * sd + idleNow.side) + H * hookS * .9 * sd + H * strikeArc * .35 * sd)
    .addScaledVector(UP, H * strikeArc * .3).addScaledVector(radial.set(neck.lip.x, 0, neck.lip.z).normalize(), neck.king ? 0 : H * .3 * neck.fan);
  if (lunge !== 0) {
    // Lunge 60 % of the way to the hero, staying at head height (never down to the ground).
    // Target: 80 % of the lip-to-hero distance (reads ≥60 % from the 55° camera), at head height (≥ 2.5 m off the ground).
    const span = Math.hypot(hero.x - neck.lip.x, hero.z - neck.lip.z);
    const reach = tmp.copy(neck.lip).setY(0).addScaledVector(tmp3.subVectors(hero, neck.lip).setY(0).normalize(), Math.max(0, span - .5));
    reach.y = STRIKE_COLLAR_Y; // round 8: cobra strike at the hero's chest — the snout tip lands ≈ 0.9 m above the ground
    p3.lerp(reach, lunge);
    p2.lerp(tmp.lerpVectors(p1, p3, .45).addScaledVector(UP, H * .25), lunge * .8);
    // One continuous arc: along the ground direction lip → p2 → head must only move forward.
    const g = tmp3.subVectors(p3, p1).setY(0); const len = g.length();
    if (len > 1e-3) {
      g.divideScalar(len);
      const along = (v: THREE.Vector3) => (v.x - p1.x) * g.x + (v.z - p1.z) * g.z;
      const a2 = THREE.MathUtils.clamp(along(p2), len * .25, len * .6);
      const lift = p2.y;
      p2.copy(p1).addScaledVector(g, a2).setY(lift);
    }
  }
  // Face the camera-side of the hero: look target 60 % hero, 40 % camera.
  look.copy(hero).multiplyScalar(.6).addScaledVector(cameraHome, .4);
  levelAim(p3, look, neck.king ? KING_PITCH : MAX_PITCH, neck.aim);
  {
    // Persona: rest pitch bias and idle look offsets (yaw about up, pitch about the head's side axis), faded out on a lunge.
    const keep = 1 - smooth(Math.min(1, Math.max(0, lunge) * 1.5));
    neck.aim.applyAxisAngle(UP, idleNow.yaw * keep);
    neck.aim.applyAxisAngle(tmp3.crossVectors(neck.aim, UP).normalize(), (PZ.pitch + idleNow.pitch) * keep).normalize();
  }
  if (lunge > 0) {
    // Lunge: the head follows the neck line straight at the hero's head (pitch down up to 40°).
    const strikeAim = levelAim(p3, tmp3.copy(hero).setY(p3.y), THREE.MathUtils.degToRad(40), new THREE.Vector3());
    // Open jaws to the 55° camera: tip the head up at the peak (45° reads into the jaws from above).
    strikeAim.applyAxisAngle(tmp3.crossVectors(strikeAim, UP).normalize(), THREE.MathUtils.degToRad(-(QS.has("dip") ? STRIKE_DIP_DEG : styleOf().dip))); // snout dips into the bite: the crown leans forward so the neck enters the head from behind and above
    neck.aim.lerp(strikeAim, smooth(Math.min(1, lunge * 1.25))).normalize(); // eases back on recover (no end curl)
  }
  // The neck's last span follows the head's crown axis, so the collar sits on the tube end (no fold).
  // Coaxial with the head stub: the last stretch (≈ one head length) is straight along the crown axis,
  // then the S-curve begins. p3 is lowered so the head height stays where it was.
  const crown = tmp3.copy(UP).addScaledVector(neck.aim, -UP.dot(neck.aim)).normalize();
  // Strike: the head cocks (rolls about the snout) away from the lip-side swing, so the neck enters it from the
  // other side and the whole neck reads as one S.
  const strikeSide = neck.index % 2 ? 1 : -1, strikeL = lunge > 0 ? smooth(Math.min(1, lunge * 1.2)) : 0;
  // Idle head tilt (roll about the snout); the crown — and so the neck's end tangent — tilts with it, staying coaxial.
  neck.roll = idleNow.roll * (1 - strikeL);
  if (neck.roll) crown.applyAxisAngle(neck.aim, neck.roll);
  // Smooth hook: the end point sits one generous step along the crown axis above p3, so the last
  // span is near-straight and coaxial without a tight elbow (no mid point crowding the curve).
  pts[4]!.copy(p3).addScaledVector(crown, H * .1);
  const span = pts[4]!.distanceTo(pts[1]!);
  shaftLine.v1.copy(pts[0]!); shaftLine.v2.copy(pts[1]!);
  // One cubic lip → collar: c1 leaves the lip straight up, biased toward the S mid point; c2 enters along the crown.
  cA.copy(pts[1]!); cD.copy(pts[4]!);
  cB.copy(pts[1]!).addScaledVector(UP, span * (.35 + bendRelax * .2)).lerp(pts[2]!, .25 * (1 - bendRelax));
  cC.copy(pts[4]!).addScaledVector(crown, -span * (.4 + bendRelax * .25 + .14 * strikeL));
  // de Casteljau split at t = .5 → two cubics that trace exactly the same curve.
  neckBez.v0.copy(cA); neckBez.v1.lerpVectors(cA, cB, .5);
  neckBez2.v3.copy(cD); neckBez2.v2.lerpVectors(cC, cD, .5);
  const bc = tmp2.lerpVectors(cB, cC, .5);
  neckBez.v2.lerpVectors(neckBez.v1, bc, .5); neckBez2.v1.lerpVectors(bc, neckBez2.v2, .5);
  neckBez.v3.lerpVectors(neckBez.v2, neckBez2.v1, .5); neckBez2.v0.copy(neckBez.v3);
  if (strikeL > 0) {
    // Strike S: the lower half bows to one side and up, the upper half to the other side and down. The mid point's
    // handles move by opposite vectors (it stays their midpoint), so the tangent stays continuous and the collar coaxial.
    const d = (hookS > 0 ? neck.persona.side * 1.6 : strikeSide) * span * strikeL;
    neckBez.v1.addScaledVector(sideVec, d * .34).addScaledVector(UP, span * strikeL * .22);
    sOff.copy(sideVec).multiplyScalar(d * .2).addScaledVector(UP, span * strikeL * .1);
    neckBez.v2.add(sOff); neckBez2.v1.sub(sOff);
  }
  // Coordinator 28/11: the visible neck stays above the ground (hull ≥ 0.6 m; only the lip root is in the pit).
  for (const v of [neckBez.v1, neckBez.v2, neckBez.v3, neckBez2.v0, neckBez2.v1, neckBez2.v2, neckBez2.v3]) v.y = Math.max(v.y, GROUND_CLEAR);
  if (strikeL > 0) {
    // Coordinator 28/11: the striking neck stays raised — it climbs steeply out of the pit (no fold at the rim), the
    // S mid points stay ≥ 1.2 m (more at the peak), then it curves down into the head.
    neckBez.v1.y = Math.max(neckBez.v1.y, cA.y + span * .55 * strikeL);
    const midY = 1.2 + 1.6 * strikeL;
    // Lift the mid point and both its handles by one shared delta, so the S stays tangent-continuous there.
    const lift = Math.max(0, midY - Math.min(neckBez.v2.y, neckBez.v3.y, neckBez2.v1.y));
    neckBez.v2.y += lift; neckBez.v3.y += lift; neckBez2.v1.y += lift;
    neckBez2.v0.copy(neckBez.v3); // keep the joint shared
  }
  curve.updateArcLengths();
  (curve as unknown as { cacheLengths: null }).cacheLengths = null;
}
const bendA = new THREE.Vector3(), bendB = new THREE.Vector3(), bendT0 = new THREE.Vector3(), bendT1 = new THREE.Vector3();
/** Smallest radius of curvature along the current curve (visible part above the lip only). */
function minBendRadius(): number {
  const n = 64, len = curve.getLength(); let best = Infinity;
  for (let k = 1; k < n; k++) {
    curve.getPointAt(k / n, bendA); if (bendA.y < 0) continue;
    curve.getTangentAt((k - 1) / n, bendT0); curve.getTangentAt((k + 1) / n, bendT1);
    const ang = bendT0.angleTo(bendT1); if (ang < 1e-4) continue;
    best = Math.min(best, (2 * len / n) / ang);
  }
  void bendB; return best;
}
function poseNeck(neck: Neck, seconds: number, rear: number, lunge: number, jawOpen: number): void {
  neck.lungeNow = lunge;
  const H = neck.visibleLength * .44 * neck.height * neck.persona.lenK;
  frontLip.set(0, .2, RADIUS * .85).addScaledVector(sideVec.crossVectors(UP, tmp.set(0, 0, 1)), neck.lip.x * .25);
  toHeroFlat.subVectors(hero, neck.lip).setY(0).normalize();
  sideVec.crossVectors(UP, toHeroFlat).normalize();
  // Round 9: no shared sine sway — each head's own idle behaviour (idleMotion) drives the collar and the gaze.
  idleMotion(neck, seconds, idleNow);
  idleNow.yaw += flinchYaw;
  const sway = 0; bobNow = 0;
  // The unseen part of the neck lives in the shaft: pick the depth so the curve length equals the
  // tube (no stretch). On a long lunge the neck pays out of the pit; past the reserve, cap at 1.15×.
  // Depth for the idle pose: the curve carries exactly the visible tube (stretch 1.0).
  let lo = .2, hi = DEPTH * .9;
  for (let i = 0; i < 16; i++) {
    const m = (lo + hi) / 2; shapeNeck(neck, H, sway, rear, 0, m);
    if (curve.getLength() < neck.visibleLength) lo = m; else hi = m;
  }
  const depth = Math.max(1.6, lo); // tube bottom always well inside the shaft (no visible end)
  shapeNeck(neck, H, sway, rear, lunge, depth);
  // Lunge: the extra curve length is fed out of the pit from the hidden reserve (no stretch).
  // Past the reserve the lunge is shortened, never stretched.
  const reserve = neck.tubeLength - neck.visibleLength;
  if (curve.getLength() - neck.visibleLength > reserve) {
    let a = 0, b = lunge;
    for (let i = 0; i < 14; i++) { const m = (a + b) / 2; shapeNeck(neck, H, sway, rear, m, depth); if (curve.getLength() - neck.visibleLength > reserve) b = m; else a = m; }
    shapeNeck(neck, H, sway, rear, a, depth);
  }
  // Minimum bend radius ≥ 1.5 × neck diameter: relax this neck's fan until the curve is gentle.
  neck.minBend = minBendRadius();
  bendRelax = 0;
  while (neck.minBend < 1.5 * neck.diameter && bendRelax < 1) {
    bendRelax += .25; shapeNeck(neck, H, sway, rear, lunge, depth); neck.minBend = minBendRadius();
  }
  bendRelax = 0;
  neck.slide = Math.max(0, neck.tubeLength - curve.getLength());
  deformTube(neck); placeHead(neck);
  neck.tip.copy(neck.jaw.localToWorld(tmp.copy(neck.biteLocal)));
  // Jaw: up to 43° open on the strike.
  // Open about the lateral hinge: up to 45°.
  neck.jaw.quaternion.copy(neck.jawRest).multiply(rotation.setFromAxisAngle(neck.hinge, JAW_SIGN * JAW_RANGE * jawOpen));
  neck.head.updateMatrixWorld(true);
}
function prepareStrike(neck: Neck): void { neck.contact.set(0, 0, 0); }
const RAYS = DEBUG && new URLSearchParams(location.search).get("rays") === "1";
const rayGeometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(9 * 2 * 3), 3));
const rays = new THREE.LineSegments(rayGeometry, new THREE.LineBasicMaterial({ color: 0xff3355, depthTest: false }));
rays.renderOrder = 10; rays.visible = RAYS;
/** Debug proof: a ray from every mouth along its snout to the hero's height. */
function updateRays(): void {
  if (!RAYS) return;
  if (!rays.parent) view.layers.fx.add(rays);
  const a = rayGeometry.getAttribute("position") as THREE.BufferAttribute;
  necks.forEach((neck, i) => {
    const snout = tmp.set(SNOUT_SIGN, 0, 0).transformDirection(neck.head.matrixWorld);
    const len = neck.tip.distanceTo(hero);
    a.setXYZ(i * 2, neck.tip.x, neck.tip.y, neck.tip.z);
    a.setXYZ(i * 2 + 1, neck.tip.x + snout.x * len, neck.tip.y + snout.y * len, neck.tip.z + snout.z * len);
  });
  a.needsUpdate = true;
}
function pose(seconds: number): void {
  lavaTime.value = seconds; updateHaze(seconds);
  const strikeTime = seconds - strikeStart, attack = strikeAmount(strikeTime), coil = windupAmount(strikeTime);
  const impactAge = strikeTime - contactAt(); void attack; void coil;
  view.camera.position.copy(cameraHome);
  // Bite readability (round 10): a small FOV punch with the short shake, subtle.
  const punch = impactAge >= 0 && impactAge < .4 ? Math.sin(Math.PI * Math.min(1, impactAge / .4)) * (1 - impactAge / .4) : 0;
  if (Math.abs(view.camera.fov - (28 - 1.6 * punch)) > 1e-4) { view.camera.fov = 28 - 1.6 * punch; view.camera.updateProjectionMatrix(); }
  if (impactAge >= 0 && impactAge < .25) {
    const shake = .22 * (1 - impactAge / .25) ** 2;
    view.camera.position.x += Math.sin(impactAge * 113) * shake;
    view.camera.position.y += Math.sin(impactAge * 89) * shake * .55;
  }
  view.camera.updateMatrixWorld(true);
  for (const neck of necks) {
    // One striker per strike (cycling the three strike personalities), so the lunge reads as a single neck.
    const local = strikeTime;
    const active = neck.index === strikerIndex && local >= 0 && local < strikeDuration();
    if (active && local < STEP * 1.5) prepareStrike(neck);
    const nAttack = active ? strikeAmount(local) : 0, nRear = active ? windupAmount(local) : 0;
    const jaw = 0;
    // Style flavours: the rise style lifts high during its slow anticipation; the hook swings the collar sideways.
    const st = styleOf(), wind = active ? windupAmount(local) : 0;
    strikeRise = active ? st.rise * (local < st.windup ? smooth(local / Math.max(.2, st.windup - .3)) : 1 - smooth((local - st.windup) / st.lunge)) : 0;
    // Recovery follows a curved arc (up and out to the side) instead of retracing the lunge line.
    { const recAt = st.windup + st.lunge + st.hold, x = THREE.MathUtils.clamp((local - recAt) / st.recover, 0, 1); strikeArc = active && local > recAt ? Math.sin(Math.PI * x) : 0; }
    strikeHook = active ? st.hookSide * Math.sin(Math.PI * THREE.MathUtils.clamp(local / (st.windup + st.lunge * .8), 0, 1)) : 0;
    void wind;
    // Tell: eyes/face flare warm in the 300 ms before the lunge.
    const tell = active ? Math.max(0, Math.sin(Math.PI * THREE.MathUtils.clamp((local + .05) / (styleOf().windup + .1), 0, 1))) : 0;
    for (const m of neck.flare) m.emissive.setRGB(.9 * tell * .35, .35 * tell * .35, .05 * tell * .35);
    // Others flinch back a little when a strike lands.
    // Neighbours flinch when a strike lands — the nearer the striker, the sooner and harder.
    const near = Math.abs(neck.index - strikerIndex) <= 2 ? 1 : .5;
    const react = active ? 0 : near * Math.max(0, Math.sin(Math.PI * THREE.MathUtils.clamp((strikeTime - contactAt() + .1 - neck.index * .04) / .55, 0, 1)));
    // Others flinch; the crowned head rears high and its eyes flare.
    const flinch = react * (neck.king ? .3 : .45); // neighbours recoil ~0.4 m (rear is in metres); the king barely
    flinchYaw = react * (neck.index < strikerIndex ? -.45 : .45); // and turn their heads away from the striker
    if (neck.king) for (const m of neck.flare) m.emissive.setRGB(.3 * react, .12 * react, .02 * react);
    // 649i hook: open-mouth head visible at the lunge peak ±150 ms.
    poseNeck(neck, seconds, Math.max(nRear, flinch), nAttack, jaw);
    strikeRise = strikeHook = strikeArc = flinchYaw = 0;
  }
  updateRays();
  for (const layer of smoke) {
    const u = layer.mesh.material.uniforms;
    if (layer.ring) {
      // A death ring is not a loop: reset only while this copy is invisible.
      const life = ((seconds / 5 + layer.phase) % 1 + 1) % 1;
      u.frame!.value = 2 + life * 24;
      u.alpha!.value = .36 * smooth(life / .22) * smooth((1 - life) / .28);
    } else {
      // Slow dark column: rises from the rim over 9 s, drifts and curls, swells, fades in and out.
      const life = ((seconds / 9 + layer.phase) % 1 + 1) % 1;
      const r = RADIUS * (.92 + life * .12), curl = Math.sin(life * 4 + layer.phase * 5) * .35;
      layer.mesh.position.set(Math.sin(layer.angle + curl * .1) * r, -.3 + life * 4.2, Math.cos(layer.angle + curl * .1) * r);
      layer.mesh.quaternion.copy(view.camera.quaternion);
      layer.mesh.rotateZ(curl * .5);
      layer.mesh.scale.setScalar(3.4 + life * 4.6);
      u.frame!.value = layer.spec.fps === 0 ? Math.min(layer.spec.frames - 1.01, 2 + life * 26) : (seconds * layer.spec.fps + layer.phase * layer.spec.frames) % layer.spec.frames;
      u.alpha!.value = .6 * smooth(life / .2) * smooth((1 - life) / .45);
    }
  }
  for (const e of embers) {
    // Each mote band drifts upward out of the pit (band rotated to stream vertically), varied size, fading at the top.
    const u = e.mesh.material.uniforms, r = RADIUS * (.35 + .45 * ((e.phase * 7.3) % 1));
    const rise = ((seconds / (5 + 3 * ((e.phase * 3.1) % 1)) + e.phase) % 1);
    e.mesh.position.set(Math.sin(e.angle) * r, .4 + rise * 6, Math.cos(e.angle) * r);
    e.mesh.quaternion.copy(view.camera.quaternion); e.mesh.rotateZ(Math.PI / 2 + .25 * Math.sin(e.phase * 9));
    e.mesh.scale.setScalar(3 + 3.5 * ((e.phase * 5.7) % 1));
    u.frame!.value = (seconds * 18 + e.phase * 48) % 48;
    u.alpha!.value = .55 * smooth(rise / .15) * smooth((1 - rise) / .4);
  }
  const IMPACT: Record<ImpactKind, { dur: number; y: number; s0: number; s1: number; a: number }> = {
    crack: { dur: 1.8, y: .03, s0: 7, s1: 7.5, a: 1 }, dust: { dur: .95, y: .06, s0: 4.5, s1: 10, a: 1 },
    ring: { dur: .38, y: .08, s0: 2.5, s1: 12, a: .9 }, spark: { dur: .55, y: .5, s0: 3.6, s1: 4.2, a: 1 },
  };
  const strikerNow = strikerIndex;
  for (const layer of dust) {
    const k = IMPACT[layer.kind], life = impactAge / k.dur, u = layer.mesh.material.uniforms;
    layer.mesh.visible = life >= 0 && life < 1 && layer.neckIndex === strikerNow;
    if (!layer.mesh.visible) continue;
    const n = necks[layer.neckIndex]!;
    if (impactAge < STEP * 1.5 || n.contact.lengthSq() === 0) n.contact.copy(n.tip);
    layer.mesh.position.copy(n.contact).setY(k.y); // anchored where the bite landed: no sideways drift
    if (layer.upright) { layer.mesh.quaternion.copy(view.camera.quaternion); layer.mesh.rotateZ(layer.rot); }
    const grow = layer.kind === "ring" ? 1 - (1 - life) ** 3 : life;
    layer.mesh.scale.setScalar(k.s0 + (k.s1 - k.s0) * grow);
    u.frame!.value = Math.min(layer.frames - 1.01, (layer.kind === "crack" ? Math.min(1, life * 2.5) : life) * (layer.frames - 1));
    const fadeIn = smooth(life / (layer.kind === "crack" ? .04 : .06));
    u.alpha!.value = k.a * fadeIn * smooth((1 - life) / (layer.kind === "crack" ? .5 : .45));
  }
}
function strike(): boolean {
  if (!ready || paused || time - strikeStart < strikeDuration()) return false;
  pickStriker(); strikeStart = time;
  return true;
}
button("strike").onclick = strike;
button("pause").onclick = () => {
  if (recording) return;
  paused = !paused; button("pause").textContent = paused ? "Play" : "Pause";
};

// A separate 1080p canvas receives the postprocessed game frame, without HUD.
const capture = document.createElement("canvas"); capture.width = 1920; capture.height = 1080;
const captureContext = capture.getContext("2d")!;
const outputUrls = new Set<string>();
function output(blob: Blob, extension: string): void {
  const url = URL.createObjectURL(blob); outputUrls.add(url);
  const link = document.createElement("a"); link.href = url;
  link.download = `xiangliu-${extension === "png" ? "game-camera" : "10s"}-${Date.now()}.${extension}`;
  link.textContent = extension === "png" ? "Save photo" : "Save clip";
  document.querySelector("#downloads")!.append(link);
  link.click();
}
function captureSize(enabled: boolean): void {
  if (enabled) {
    view.stage.renderer.setPixelRatio(1); view.stage.composer.setPixelRatio(1);
    view.stage.renderer.setSize(1920, 1080, false); view.stage.composer.setSize(1920, 1080);
    view.camera.aspect = 16 / 9; frameCamera();
  } else { view.resize(); frameCamera(); }
}
function copyFrame(): void { captureContext.drawImage(view.canvas, 0, 0, 1920, 1080); }
button("photo").onclick = () => {
  if (!ready || recording) return;
  captureSize(true); pose(time); view.render(0); copyFrame(); captureSize(false);
  capture.toBlob(blob => { if (blob) output(blob, "png"); else status.textContent = "Photo encoding failed."; });
};

let recorder: MediaRecorder | undefined, captureStream: MediaStream | undefined;
let recordEnd = 0, recordStart = 0, recordTimer: number | undefined;
let recordingDone: Promise<{ bytes: number; mime: string; duration: number }> | undefined;
function stopRecording(): void {
  if (recorder?.state === "recording") recorder.stop();
}
function record(ms = 10_000, secondStrikeAt = 0): Promise<{ bytes: number; mime: string; duration: number }> {
  if (recordingDone && recording) return recordingDone;
  if (!ready || !DEBUG) return Promise.reject(new Error("Open xiangliu.html?debug=1 to record."));
  if (typeof MediaRecorder === "undefined" || !capture.captureStream) return Promise.reject(new Error("This browser does not support canvas recording."));
  const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/mp4"].find(type => MediaRecorder.isTypeSupported(type));
  if (!mime) return Promise.reject(new Error("No supported recording codec."));
  paused = false; button("pause").textContent = "Pause";
  recording = true; button("record").disabled = button("photo").disabled = button("pause").disabled = true;
  captureSize(true); pose(time); view.render(0); copyFrame();
  captureStream = capture.captureStream(30);
  recorder = new MediaRecorder(captureStream, { mimeType: mime, videoBitsPerSecond: 12_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  recordingDone = new Promise((resolve, reject) => {
    const finish = () => {
      clearTimeout(recordTimer); captureStream?.getTracks().forEach(track => track.stop());
      captureStream = undefined; recording = false; captureSize(false);
      button("record").disabled = button("photo").disabled = button("pause").disabled = false;
    };
    recorder!.onstop = () => {
      const duration = (performance.now() - recordStart) / 1000;
      const blob = new Blob(chunks, { type: mime }); finish();
      if (!disposed) { output(blob, mime.startsWith("video/mp4") ? "mp4" : "webm"); status.textContent = "10 s clip ready."; }
      resolve({ bytes: blob.size, mime, duration });
    };
    recorder!.onerror = () => { finish(); reject(new Error("Video encoding failed.")); };
  });
  recordStart = performance.now(); recordEnd = recordStart + ms;
  recorder.start(250);
  recordTimer = window.setTimeout(stopRecording, ms);
  pickStriker(); strikeStart = time + 1.2;
  if (secondStrikeAt > 0) window.setTimeout(() => { pickStriker(); strikeStart = time; }, secondStrikeAt * 1000);
  return recordingDone;
}
button("record").onclick = () => { void record().catch(error => { status.textContent = String(error); }); };

const point = new THREE.Vector3();
function diagnostics() {
  view.scene.updateMatrixWorld(true);
  return { ready, time, paused, recording, pit: { radius: RADIUS, depth: DEPTH, depthToRadius: DEPTH / RADIUS,
    radiusToRestNeckHeight: RADIUS / (1.18818 * SCALE * NECK_LENGTH) },
    strike: { windup: WINDUP, lunge: LUNGE, contact: CONTACT, recovery: RECOVERY },
    camera: { tilt: 55, fov: view.camera.fov, aspect: view.camera.aspect },
    renderer: { ...view.info(), toneMapping: view.stage.renderer.toneMapping, bloom: view.stage.bloom.strength },
    hero: hero.toArray(),
    heads: necks.map(neck => {
      const world = neck.tip.clone(); point.copy(world).project(view.camera);
      const snout = new THREE.Vector3(SNOUT_SIGN, 0, 0).transformDirection(neck.head.matrixWorld);
      const toHero = hero.clone().sub(world);
      const yaw = THREE.MathUtils.radToDeg(Math.abs(Math.atan2(snout.x * toHero.z - snout.z * toHero.x, snout.x * toHero.x + snout.z * toHero.z)));
      return { name: neck.head.name, mouth: world.toArray().map(v => +v.toFixed(2)), mouthHeight: world.y,
        snout: snout.toArray().map(v => +v.toFixed(3)), yawErrorDeg: yaw, angleToHeroDeg: THREE.MathUtils.radToDeg(snout.angleTo(toHero)),
        pitchDeg: THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(snout.y, -1, 1))), ndc: point.toArray() };
    }) };
}
if (DEBUG) {
  Object.assign(window, { __xiangliu: { diagnostics, strike, record,
    strikeAt(seconds: number, slot?: number) { if (slot !== undefined) { strikerIndex = slot; strikeStyle = PERSONAS[slot]!.strike ?? "snap"; } else pickStriker(); strikeStart = seconds; },
    strikeInfo() { return { strikerIndex, strikeStyle, contact: contactAt(), duration: strikeDuration() }; },
    /** Screen-space neck width (px) 0.6 m above and 0.6 m below each collar, measured from the meshes. */
    /** Screen y (px) of every head's highest point; the frame needs ≥ 40 px of margin. */
    headTops() { return necks.map(n => { let top = Infinity; const c = new THREE.Vector3();
      n.head.traverse(o => { if (!(o instanceof THREE.Mesh)) return; const a = o.geometry.getAttribute("position") as THREE.BufferAttribute;
        for (let k = 0; k < a.count; k += 7) { c.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld).project(view.camera); top = Math.min(top, (1 - c.y) / 2 * view.canvas.clientHeight); } });
      return Math.round(top); }); },
    crownPx() { const n = necks[0]!; const box = new THREE.Box3().setFromObject(n.head); const top = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2).project(view.camera); return Math.round((1 - top.y) / 2 * view.canvas.clientHeight); },
    collarWorld(i: number) { const n = necks[i]!; return new THREE.Vector3(0, 0, 0).applyMatrix4(n.head.matrixWorld).toArray(); },
    collarPoints() {
      return necks.map(n => {
        const crown = new THREE.Vector3(0, 1, 0).transformDirection(n.head.matrixWorld);
        const c = new THREE.Vector3(0, 0, 0).applyMatrix4(n.head.matrixWorld);
        const px = (v: THREE.Vector3) => { const q = v.clone().project(view.camera); return [Math.round((q.x + 1) / 2 * view.canvas.clientWidth), Math.round((1 - q.y) / 2 * view.canvas.clientHeight)]; };
        return { above: px(c.clone().addScaledVector(crown, .55)), below: px(c.clone().addScaledVector(crown, -.55)), above2: px(c.clone().addScaledVector(crown, .7)), below2: px(c.clone().addScaledVector(crown, -.8)) };
      });
    },
    setTubeTones(list: number[][]) { necks.forEach((n, i) => { const t = list[i]; if (t) (n.tube.material as Standard).color.setRGB(t[0]!, t[1]!, t[2]!, THREE.LinearSRGBColorSpace); }); },
    bends() { return necks.map(n => ({ name: n.head.name, minBend: +n.minBend.toFixed(2), diameter: +n.diameter.toFixed(2), ratio: +(n.minBend / n.diameter).toFixed(2), fan: +n.fan.toFixed(2) })); },
    collarWidths() {
      const out: Record<string, number>[] = [];
      for (const n of necks) {
        const crown = new THREE.Vector3(0, 1, 0).transformDirection(n.head.matrixWorld);
        const collar = new THREE.Vector3(0, 0, 0).applyMatrix4(n.head.matrixWorld);
        const side = new THREE.Vector3().crossVectors(crown, view.camera.getWorldDirection(new THREE.Vector3())).normalize();
        const width = (centre: THREE.Vector3, part: THREE.Object3D) => {
          // project every vertex within ±0.15 m of the slice onto the screen-side axis
          let lo = Infinity, hi = -Infinity; const v = new THREE.Vector3(), p = new THREE.Vector3();
          part.traverse(o => { if (!(o instanceof THREE.Mesh)) return; const a = o.geometry.getAttribute("position") as THREE.BufferAttribute;
            for (let i = 0; i < a.count; i += 3) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld);
              if (Math.abs(p.subVectors(v, centre).dot(crown)) > .15) continue;
              const s = p.copy(v).project(view.camera).x * view.canvas.clientWidth / 2; lo = Math.min(lo, s); hi = Math.max(hi, s); } });
          return Math.round(hi - lo);
        };
        out.push({ above: width(collar.clone().addScaledVector(crown, .9), n.head), below: width(collar.clone().addScaledVector(crown, -.6), n.tube) });
        void side;
      }
      return out;
    },
    probe(i: number) {
      const n = necks[i]!, startFlat = Math.hypot(hero.x - n.lip.x, hero.z - n.lip.z);
      const mouthFlat = Math.hypot(hero.x - n.tip.x, hero.z - n.tip.z);
      return { t: time, reachFrac: 1 - mouthFlat / startFlat, mouthY: n.tip.y, jawDeg: THREE.MathUtils.radToDeg(n.jaw.quaternion.angleTo(n.jawRest)),
        camDx: view.camera.position.x - cameraHome.x, dust: dust.filter(d => d.mesh.visible).length, tube: n.tubeLength };
    },
    /** Show only neck i (all when i < 0), for collar close-ups. */
    /** Debug: show only the tube (part 't') or only the head (part 'h') of every neck; '' shows both. */
    parts(part: string) { for (const n of necks) { n.tube.visible = part !== 'h'; n.head.visible = part !== 't'; } },
    fx() { return view.layers.fx.children.map(o => { const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined; return [o.name, o.visible, +(m?.uniforms?.alpha?.value ?? -1).toFixed(3), o.position.toArray().map(v => +v.toFixed(1)), +o.scale.x.toFixed(1), o.position.clone().project(view.camera).toArray().map(v => +v.toFixed(2))]; }); },
    solo(i: number) { necks.forEach((n, j) => { n.head.visible = n.tube.visible = i < 0 || j === i; }); },
    look(px: number, py: number, pz: number, tx: number, ty: number, tz: number) { cameraHome.set(px, py, pz); view.camera.position.set(px, py, pz); view.camera.lookAt(tx, ty, tz); view.camera.updateMatrixWorld(true); },
    setHero(x: number, z: number) { hero.set(x, .3, z); },
    seek(seconds: number) { if (recording) return; time = Math.max(0, seconds); pose(time); view.render(0); },
    pause(value = true) { if (!recording) { paused = value; button("pause").textContent = value ? "Play" : "Pause"; } },
  } });
}

/** Owner 28/11: faint heat haze above the pit — one cheap screen-space refraction pass (single extra texture tap,
 * pass-through outside an ellipse over the pit), inserted after the scene render and before bloom. */
const heatHaze = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, center: { value: new THREE.Vector2(.5, .5) }, radius: { value: new THREE.Vector2(.2, .15) }, time: { value: 0 }, strength: { value: .0013 } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 center; uniform vec2 radius; uniform float time; uniform float strength; varying vec2 vUv;
    void main() {
      vec2 d = (vUv - center) / radius; float r = dot(d, d);
      if (r > 1.0) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
      float m = (1.0 - r) * (1.0 - r) * smoothstep(-1.0, -.2, d.y);
      vec2 o = vec2(sin(vUv.y * 140.0 - time * 3.1) + .5 * sin(vUv.y * 310.0 - time * 5.3), cos(vUv.x * 90.0 + vUv.y * 60.0 - time * 2.4)) * strength * m;
      gl_FragColor = texture2D(tDiffuse, vUv + o);
    }`,
});
view.stage.composer.insertPass(heatHaze, 1);
const hazeA = new THREE.Vector3(), hazeB = new THREE.Vector3();
function updateHaze(seconds: number): void {
  // Ellipse over the pit mouth, from the ground up to ~4 m, in screen uv.
  hazeA.set(0, 2.2, 0).project(view.camera); hazeB.set(RADIUS * .9, 2.2, 0).project(view.camera);
  heatHaze.uniforms.center!.value.set(hazeA.x * .5 + .5, hazeA.y * .5 + .5);
  const rx = Math.abs(hazeB.x - hazeA.x) * .5; heatHaze.uniforms.radius!.value.set(rx, rx * view.camera.aspect * .55);
  heatHaze.uniforms.time!.value = seconds;
}
let previous: number | undefined, accumulator = 0, animation = 0;
function loop(now: number): void {
  if (disposed) return;
  const dt = previous === undefined ? 0 : Math.min(.1, (now - previous) / 1000); previous = now;
  if (ready) {
    if (!paused) { accumulator += dt; while (accumulator >= STEP) { time += STEP; accumulator -= STEP; } }
    pose(time + (paused ? 0 : accumulator)); view.render(dt);
    if (recording) {
      copyFrame(); status.textContent = `Recording · ${Math.max(0, (recordEnd - now) / 1000).toFixed(1)} s`;
      if (now >= recordEnd) stopRecording();
    }
    button("strike").disabled = paused || time - strikeStart < strikeDuration();
  }
  animation = requestAnimationFrame(loop);
}
addEventListener("pagehide", () => {
  disposed = true; cancelAnimationFrame(animation); stopRecording(); clearTimeout(recordTimer);
  captureStream?.getTracks().forEach(track => track.stop());
  resizeObserver.disconnect();
  view.scene.traverse(object => { if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose(); });
  disposeTree(view.scene); for (const t of textures) t.dispose();
  for (const url of outputUrls) URL.revokeObjectURL(url);
  view.dispose();
}, { once: true });

try {
  await Promise.all([buildPit(), buildNecks(), buildSmoke(), buildHeroMark()]);
  await buildPitDecal();
  ready = true; pose(0); view.render(0);
  for (const id of ["strike", "pause", "photo"]) button(id).disabled = false;
  button("record").disabled = !DEBUG;
  button("record").title = DEBUG ? "Capture 10 seconds at 1920 × 1080" : "Add ?debug=1 to enable recording";
  status.textContent = DEBUG ? "9 curved necks · stone shaft · capture ready" : "9 curved necks · add ?debug=1 to record";
  animation = requestAnimationFrame(loop);
} catch (error) {
  status.textContent = `Unable to load lab: ${String(error)}`;
  console.error(error);
}
