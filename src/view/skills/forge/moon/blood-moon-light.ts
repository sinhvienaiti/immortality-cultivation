// Source: captures/tu-tien/blood-sword/huyet-nguyet-r4-src/blood-moon-light.ts sha256 71cc535b9f01 @25/12/2026 (r4).
/** The light of Trảm Huyết Nguyệt (Claude, 24/12/2026). `Grade`: the colour leaves the court from its rims inward while the moon drinks; after the fall real moonlight comes down through the place where it hung, silver-blue, and the colour of the world comes back in it
 * (after blood9-life.ts, in the refraction pass that runs anyway). `Shaft`: that moonlight in the air. `Slash`: the one sweep, a curved blade of white light with torn red after-images behind it, a 3D arc in the plane of the cut, so the moon hides what is inside it.
 * World metres. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";

const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
export class Grade {
  private readonly u = { uLifeAt: { value: new THREE.Vector4() }, uLife: { value: new THREE.Vector4() }, uSilver: { value: new THREE.Vector4() }, uGrey: { value: new THREE.Vector3(1.02, .985, 1.03) }, uWarm: { value: 0 }, uIvory: { value: 0 }, uOnly: { value: 0 } };
  constructor(material: THREE.ShaderMaterial) {
    Object.assign(material.uniforms, this.u); const end = "if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.);", main = "void main() {"; if (!material.fragmentShader.includes(end)) throw new Error("blood-moon: the refraction shader moved");
    material.fragmentShader = material.fragmentShader.replace(main, "uniform vec4 uLifeAt, uLife, uSilver; uniform vec3 uGrey; uniform float uWarm, uIvory, uOnly; float bone8(float a) { return smoothstep(.02, .20, 1. - a) * smoothstep(.40, .47, a); } void main() {").replace(end, /* glsl */ `
          if (uLife.x + uLife.y + uLife.w + uSilver.w > .003) {
            vec2 o9 = g.xz - uLifeAt.xy; float a9 = atan(o9.y, o9.x), r9 = length(o9), r8 = r9 + 6.5 * (texture2D(uNoise, vec2(a9 * .47746, r9 * .012 + uLifeAt.z)).r - .5) + 2.6 * (texture2D(uNoise, vec2(a9 * 1.90985, r9 * .05 + uLifeAt.z * 1.7)).b - .5), gone = mix(uLife.x, uLife.y, smoothstep(uLife.z + 1.8, uLife.z - 3.2, r8)), k9 = max(c.r, max(c.g, c.b));
            float own9 = max(smoothstep(.36, .62, (c.r - max(c.g, c.b)) / max(k9, .004)) * (1. - smoothstep(.10, .22, abs(c.g - c.b) / max(k9, .004)) * smoothstep(2.4, 1.3, k9)), max(smoothstep(.85, 1.35, k9) * smoothstep(-.04, .10, (c.r - c.b) / max(k9, .004)), .8 * smoothstep(.075, .030, k9 / max(uDim, .15)))), l9 = dot(c, vec3(.30, .58, .12)); own9 = max(own9, uWarm * smoothstep(.42, .62, (c.r - c.b) / max(k9, .004)) * smoothstep(.0, .12, (c.r - c.g) / max(k9, .004)) * smoothstep(.34, .62, k9)); own9 = max(own9, smoothstep(.03, .11, (c.b - c.r) / max(k9, .004)) * smoothstep(-.03, .05, (c.g - c.r) / max(k9, .004)) * smoothstep(.22, .5, k9)); if (uIvory > 0.) { float pink8 = smoothstep(.0, .06, (c.b - c.g) / max(k9, .004)), yellow8 = smoothstep(.36, .48, (c.g - c.b) / max(k9, .004)) * smoothstep(.20, .12, (c.r - c.g) / max(k9, .004)), pale8 = smoothstep(.62, .45, (c.r - max(c.g, c.b)) / max(k9, .004)); own9 *= 1. - uIvory * max(yellow8, max(pink8 * smoothstep(.93, .78, (c.r - max(c.g, c.b)) / max(k9, .004)), step(k9, 1.4) * pale8)); own9 = max(own9, uIvory * (1. - max(pink8, yellow8)) * bone8(texture2D(tDiffuse, vUv).a)); } if (uOnly > 0.) own9 *= 1. - uOnly * (1. - max(smoothstep(.50, .74, (c.r - c.g) / max(k9, .004)), bone8(texture2D(tDiffuse, vUv).a))); c = mix(c, l9 * mix(vec3(1.02, .985, 1.03), uGrey, smoothstep(27., 5., r9)), gone * (1. - own9));
            c *= 1. - uLifeAt.w * smoothstep(uLife.z - 2.5, uLife.z + 1.5, r8) * (1. - smoothstep(.5, 1.2, k9)); float b9 = (r8 - uLife.z) / (r8 > uLife.z ? 1.5 : 4.6); c *= 1. - uLife.w * exp(-b9 * b9) * (1. - .85 * smoothstep(.5, 1.2, k9));
            // Moonlight on the stones, broken by what still drifts above.
            if (uSilver.w > .003) { float s9 = length((g.xz - uSilver.xy) * vec2(1., 1.18)), n9 = .55 * texture2D(uNoise, g.xz * .030 + uLifeAt.z).r + .45 * texture2D(uNoise, g.xz * .085 - uLifeAt.z).g, lit9 = uSilver.w * smoothstep(uSilver.z, uSilver.z * .18, s9 + 7. * (n9 - .5)) * (.45 + 1.1 * smoothstep(.38, .62, n9)); lit9 *= 1. - .62 * uIvory * bone8(texture2D(tDiffuse, vUv).a); c += min(c, vec3(.5)) * lit9 * vec3(.55, .95, 1.75) + lit9 * vec3(.0025, .0050, .0110); }
          }
          ` + end);
  }
  /** `outside`, `inside`: how grey the court is beyond and within the front (0…1); `dark` how deep the front's own shadow is; `night` how much darker it is beyond. */
  set(at: THREE.Vector3, seed: number, outside: number, inside: number, front: number, dark: number, night = 0) { this.u.uLifeAt.value.set(at.x, at.z, seed, night); this.u.uLife.value.set(outside, inside, front, dark); }
  /** 1: gold light on the blood keeps its colour even where it is not bright. */
  warm(k: number) { this.u.uWarm.value = k; }
  /** 0…1: of all colours only blood red (and bone) is left: no yellow, no green, however brightly it is lit (blood-moon4.ts). */
  blood(k: number) { this.u.uOnly.value = k; }
  /** 1: bones keep their ivory (they write .5 into the alpha of the picture), and of the reds only blood keeps its colour, not flowers. */
  ivory(k: number) { this.u.uIvory.value = k; }
  /** What colour grey takes under this light. */
  grey(r: number, g: number, b: number) { this.u.uGrey.value.set(r, g, b); }
  silver(at: THREE.Vector3, r: number, gain: number) { this.u.uSilver.value.set(at.x, at.z, r, gain); }
  off() { this.u.uIvory.value = 0; this.u.uLife.value.set(0, 0, 0, 0); this.u.uSilver.value.set(0, 0, 1, 0); }
}

/** Soft beams that lean a little, each with its own width and breath; none has an edge. */
export class Shaft {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly u;
  constructor(parent: THREE.Object3D, t: Tone, order: number, n = 9) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; this.u = { uNoise: t.grain, uTime: t.time, uAt: { value: new THREE.Vector4() }, uGain: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: /* glsl */ `
      uniform vec4 uAt; uniform float uTime; varying vec2 vP; varying float vS; float h1(float i) { return fract(sin(i * 37.71 + 4.1) * 913.7); }
      void main() { float i = float(gl_InstanceID), a = h1(i) * 6.283, R = sqrt(h1(i + 9.)) * uAt.w * .72; vec3 foot = uAt.xyz + vec3(cos(a) * R, 0., sin(a) * R * .8), top = uAt.xyz + vec3(cos(a) * R * .55 - 3.5, 21., sin(a) * R * .45 - 5.), c = mix(foot, top, position.y), side = normalize(cross(top - foot, cameraPosition - c)); float w = (1.1 + 1.9 * h1(i + 3.)) * mix(1.25, .7, position.y); vP = vec2(position.x, position.y); vS = h1(i + 5.); gl_Position = projectionMatrix * viewMatrix * vec4(c + side * position.x * w, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGain; varying vec2 vP; varying float vS; void main() { float n = texture2D(uNoise, vec2(vP.x * .16 + vS * 3., vP.y * .20 - uTime * .03)).r * .6 + texture2D(uNoise, vec2(vP.x * .42 + vS, vP.y * .5 - uTime * .06)).g * .4, k = pow(max(0., 1. - vP.x * vP.x), 2.2) * smoothstep(0., .16, vP.y) * smoothstep(1., .35, vP.y) * (.3 + 1.2 * smoothstep(.36, .66, n)) * (.6 + .4 * sin(uTime * (.8 + vS) + vS * 20.)); gl_FragColor = vec4(vec3(.034, .062, .120) * k * uGain, 1.); }` }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "bm-shaft"; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, r: number, gain: number) { this.u.uAt.value.set(at.x, 0, at.z, r); this.u.uGain.value = gain; this.mesh.visible = gain > .01; } hide() { this.mesh.visible = false; }
}
