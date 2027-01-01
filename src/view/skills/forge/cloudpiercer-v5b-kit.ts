// Source: games/.wt-ic-lab-all/src/lab/cloudpiercer-v5b-kit.ts sha256 1b33c26ae7a4 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** K2 only. Reuse the frozen r1 body and the newer flowing metal without
 * writing either kit's shared clock, light or colour ramp. */
import * as THREE from "three";
import { buildNoise, LightBody, NOISE, ShockFront } from "./light-sword-kit";
import { mapTones, moltenMaterial, prepareBlade } from "./sword-guard-v17-kit";

const pearl = [
  [.016,.018,.03], [.16,.19,.26], [.66,.73,.89], [1.69,1.75,1.86], [4.85,4.72,4.48],
].map(c => new THREE.Vector3(...c));
const silver = [
  [.013,.014,.027], [.075,.086,.125], [.26,.3,.38], [.65,.69,.78], [.93,.92,.87],
].map(c => new THREE.Vector3(...c));

export class Pearl {
  readonly time = { value: 0 };
  readonly grain = { value: NOISE.value ?? buildNoise() };

  bind(root: THREE.Object3D) {
    root.traverse(obj => {
      if (!(obj instanceof THREE.Mesh && obj.material instanceof THREE.ShaderMaterial)) return;
      const u = obj.material.uniforms;
      if (u.uRamp) u.uRamp = { value: pearl };
      if (u.uMetal) u.uMetal = { value: silver };
      if (u.uTime) u.uTime = this.time;
      if (u.uNoise) u.uNoise = this.grain;
    });
  }
}

// The same straight taper and short grip as v4. Fit them before sampling
// the metal profile so the hot ridge tracks the sharpened edge.
const grip = .38 / 2.12;
export const edgeFraction = 1 / (1 + grip);
export function fitSword(source: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>) {
  const geo = source.geometry;
  geo.center();
  geo.computeBoundingBox();
  const length = geo.boundingBox!.getSize(new THREE.Vector3()).y;
  geo.scale(.74 / length, 1 / length, 1 / length);
  const points = geo.getAttribute("position");
  const {smoothstep, clamp, lerp} = THREE.MathUtils;
  for (let i = 0; i < points.count; i++) {
    const u = points.getY(i) + .5;
    const guard = smoothstep(u, .58, .66) * (1 - smoothstep(u, .685, .75));
    const tip = clamp(u / .106, 0, 1), blade = 1 - smoothstep(u, .57, .63);
    const width = (.04 + .023 * u) * tip;
    const z = points.getZ(i) * (1.04 + .28 * guard), x = points.getX(i);
    points.setXYZ(i, lerp(x, clamp(x, -.021 * tip, .021 * tip), blade),
      (u - .62) / (u < .62 ? .62 : 2.12), lerp(z, clamp(z, -width, width), blade));
  }
  geo.computeVertexNormals();
  source.removeFromParent();
  source.matrixAutoUpdate = true;
  source.position.setScalar(0);
  source.quaternion.identity();
  source.scale.setScalar(1);
  const shape = prepareBlade(source);
  shape.guard = edgeFraction;
  const m = source.material;
  const sword = new THREE.Mesh(shape.geometry, moltenMaterial(m.map!, m.normalMap, shape, mapTones(m.map!)));
  // On landing the grip cools first, keeping the caster visible through
  // the short foreshortened section behind the crossguard.
  const mat = sword.material;
  mat.uniforms.uGripCool = { value: 0 };
  mat.fragmentShader = "uniform float uGripCool;\n" + mat.fragmentShader.replace(
    "gl_FragColor = vec4(c * uGlow, 1.);", `
    float grip = smoothstep(uGuard - .03, uGuard + .055, L) * uGripCool;
    float planted = uGripCool * blade * (1. - smoothstep(.16,.63,uErode));
    // Edge on, separate the exposed bevel from the two hot banks.
    float bevel = smoothstep(.002,.009,abs(vP.x));
    c = mix(c, vec3(.12,.16,.21) + vec3(1.45,1.66,1.9) * (1. - bevel), planted);
    float foot = smoothstep(.73,.84,L) * uGripCool;
    gl_FragColor = vec4(c * uGlow * (1. - .89 * grip), 1. - .94 * max(grip,foot));`);
  // Preserve the GLB relief in the darker flats. The hot section follows
  // the profile even where a blade narrows to just a few screen pixels.
  mat.fragmentShader = mat.fragmentShader.replace("float heat = max(T1, T2)", `
    float ridgeHeat = (.75 + .16 * f1) * spine + .57 * edge;
    float steel = .11 + .13 * carve + .10 * f1 + .07 * gl;
    float temper = mix(steel, .25 + .24 * carve + .08 * env, 1. - blade);
    float film = max(ridgeHeat, temper) * filled * (1. - .82 * uCool);
    h = mix(h, .08 + .28 * carve + .13 * env + .38 * edge + .15 * gl, blade * filled);
    float heat = mix(max(T1, T2), film + front * .4, (.87 + .09 * blade) * (1. - burn))`);
  sword.renderOrder = 21;
  sword.frustumCulled = false;
  geo.dispose();
  m.dispose();
  return sword;
}

/** Keep r1's three flowing sheets and twelve filaments on one axis. The
 * pressure pulse runs through them once, leaving cool gaps between ridges. */
export function cleaveBody(parent: THREE.Group) {
  const body = new LightBody(parent);
  const sheet = body.sheet.material;
  body.u.uRun = { value: 0 };
  sheet.fragmentShader = "uniform float uRun;\n" + sheet.fragmentShader
    .replace("float s = abs(vS)", `
      float pulse = 1. - smoothstep(.02, .27, abs(vU - uRun));
      float opened = 1. - smoothstep(uRun, uRun + .15, vU);
      outline *= (.78 + .49 * pulse) * (.72 + .55 * f2);
      float s = abs(vS)`)
    .replace("float heat = .26", "float heat = .20 + .07 * pulse")
    .replace("ramp(heat) * a * uGain", `
      mix(vec3(.64,.77,.92),vec3(.94,.98,1.),core) * ramp(heat) *
      (.28 + .72 * opened) * (a + body * cut * (.061 + .11 * pulse)) * uGain`);
  const strands = body.strands.material;
  strands.vertexShader = strands.vertexShader
    .replace("float r = uWidth", "float r = .91 * uWidth")
    .replace("uWidth * .11", "uWidth * .19")
    .replace("uWidth * .42", "uWidth * .19")
    .replace("return uA + axis * u", "return uA + axis * min(u, 1.)");
  strands.fragmentShader = "uniform float uRun;\n" + strands.fragmentShader
    .replace("float w = .3 + .5 * n;", "float w = .37 + .52 * n;")
    .replace("ramp(heat) * (line", `vec3(.72,.84,.99) * ramp(heat) *
      ((.33 + .24 * (1. - smoothstep(.0,.22,abs(uRun - vX)))) * (1. - smoothstep(uRun, uRun + .11, vX))) * (line`);
  return body;
}

/** One horseshoe, continuous through the far nose. Both passes sample the
 * same folded surface. Leave the near ends open on either side of the hero. */
export function wall(parent: THREE.Group, warp: THREE.Scene) {
  const front = new ShockFront(parent, warp);
  const at = `
    float v = a * .15915494;
    float phi = (v - .5) * 5.28;
    float n = texture2D(uNoise, vec2(v * 2.3 + uSeed, u * .22 + uTime * .45)).r - .5;
    float h = texture2D(uNoise, vec2(v * 5. + uSeed, u * .22 - uTime * .68)).g;
    float hem = smoothstep(0., .14, v) * (1. - smoothstep(.86, 1., v));
    float roll = sin(3.14 * u);
    float r = uR * (.91 + .21 * n) + (.55 * roll + 1.22 * u + .9 * n) * hem;
    float y = uL * pow(u, uBow) * (.48 + .67 * n + .73 * h) * hem;
    float z = 6.15 + .31 * uR + (.81 * u + .9 * n) * hem;
    return vec3(sin(phi) * r, y, -cos(phi) * z);
  `;
  for (const mesh of [front.mesh, front.warp]) {
    const m = mesh.material;
    m.vertexShader = m.vertexShader.replace(/float n = texture2D[^]*?return vec3\(cos\(a\).*?;/, at);
    m.fragmentShader = m.fragmentShader.replace("float cut = ",
      "float cut = smoothstep(0., .13, vA) * (1. - smoothstep(.87, 1., vA)) * ");
  }
  return front;
}

// Draw the actual blade at sub-frame poses. A single batch samples the steel
// map, with erosion progressively exposing the broken trailing edge.
export function bladeEchoes(source: ReturnType<typeof fitSword>, palette: Pearl) {
  const m = new THREE.ShaderMaterial({
    uniforms: { steel: source.material.uniforms.uMap!, grain: palette.grain,
      fade: { value: 1 }, age: { value: 0 } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: `
      varying vec2 vUv; varying float along, lag;
      void main() {
        vUv = uv;
        lag = (float(gl_InstanceID) + .5) / 16.;
        along = .5 + position.y;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D steel, grain; uniform float fade, age;
      varying vec2 vUv; varying float along, lag;
      void main() {
        if (along > .83) discard;
        float n = texture2D(grain,vec2(along * 1.35 + lag * .24 + .26 * age,lag * .76)).g;
        float mask = smoothstep(lag * .57 + age * .48 - .16, lag * .57 + age * .48 + .19, n);
        mask *= .28 + .72 * n;
        float c = dot(texture2D(steel,vUv,1.8).rgb,vec3(.333));
        float a = (1. - lag) * mask * smoothstep(.0,.13,along) * (1. - smoothstep(.62,.83,along));
        gl_FragColor = vec4(vec3(.7,.82,.97), a * (.092 + .17 * c) * fade);
      }`,
  });
  const mesh = new THREE.InstancedMesh(source.geometry, m, 16);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.renderOrder = 7;
  mesh.name = "cp-blade-history";
  mesh.visible = mesh.frustumCulled = false;
  return mesh;
}
