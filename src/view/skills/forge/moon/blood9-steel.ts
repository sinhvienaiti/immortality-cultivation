// Source: games/.wt-ic-lab-void/src/lab/blood9-steel.ts sha256 4b2da5001bc1 @25/12/2026 (r4).
/** The steel of the blood sword r9 (Claude, 24/12/2026; the judges on r8: "orange plastic"). Copy of `rubySteel` (element-blood-charge.ts): the blade is the same dark blade with its hot vein; the hilt is real dark steel now, cold light on every
 * raised line, red light only down in the grooves. `uLit` 0…3: how many of its veins have drunk. `uAsh` 0…1: it cracks from the ground to the hilt and falls away as glowing ash. `uAhead`: its depth is taken that much nearer (m), so that a
 * lifted slab never cuts the blade in two. */
import * as THREE from "three";
import type { Sword } from "../light-skill-kit";

export function darkSteel(sword: Sword, /** Its end: glowing ash, or red vapour. */ red: boolean | "silver" = false) {
  const old = sword.material, end = old.vertexShader.lastIndexOf("}"); sword.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...old.uniforms, uSurge: { value: 0 }, uStill: { value: 0 }, uAhead: { value: 0 }, uLit: { value: 0 }, uAsh: { value: 0 }, uPulse: { value: 0 }, uCold: { value: 0 } },
    vertexShader: "uniform float uAhead;\n" + old.vertexShader.slice(0, end) + " if (uAhead > 0.) { float ez = uAhead - gl_Position.w; gl_Position.z = (projectionMatrix[2][2] * ez + projectionMatrix[3][2]) / -ez * gl_Position.w; } }", fragmentShader: /* glsl */ `
    uniform sampler2D uMap, uNoise, uProfile; uniform vec2 uLum; uniform float uTime, uErode, uGlow, uGuard, uBody, uFill, uMelt, uSurge, uStill, uCool, uSeed, uLit, uAsh, uPulse, uCold; // uCold 0…1: the blade shines cold white instead of red

    varying vec3 vN, vV, vP, vW, vAX, vAY, vAZ; varying vec2 vUv; varying float vY, vK, vS, vPre;
    void main() {
      if (vY < .012) discard;
      float L = vP.y + .5, t = uTime, half1 = max(texture2D(uProfile, vec2(L, .5)).r, .004), e = min(abs(vP.z) / half1, 1.), blade = 1. - smoothstep(uGuard - .035, uGuard - .005, L), along = clamp((uGuard - L) / uGuard, 0., 1.); vec2 p = vec2(vP.z, L) * uBody;
      float ash = 0.; if (uAsh > .001) { float g = texture2D(uNoise, p * ${red ? "vec2(.55, .60)" : "vec2(2.3, 1.1)"} + .2).r * .6 + texture2D(uNoise, p * ${red ? "vec2(1.5, 1.6)" : "vec2(5.5, 3.)"} + .4).g * .4, cut = L - (uAsh * 1.42 - .28) + .34 * (g - .5); if (cut < 0.) discard; ash = exp(-cut * 24.); float crack = smoothstep(.030, .006, abs(texture2D(uNoise, p * vec2(1.7, .8) + .7).r - .5)); ash = max(ash, crack * smoothstep(.42, .05, cut)); }
      float w = texture2D(uNoise, vec2(p.x * 1.1 + uSeed, p.y * .35 + t * .55)).r - .5, f1 = texture2D(uNoise, vec2(p.x * .9 + w * .5, p.y * .26 + t * 1.1)).g, f2 = texture2D(uNoise, vec2(p.x * 2.4 - w * .7 + .3, p.y * .7 + t * 2.1)).g, flow = f1 * .6 + f2 * .4;
      // The blade: dark; its veins light one after the other, from the point toward the guard.
      float third = clamp(uLit - floor(clamp(1. - along, 0., .999) * 3.), 0., 1.), run = smoothstep(0., 1., third), front = 4. * third * (1. - third), wide = mix(.30, .62, clamp(uSurge + uMelt * .8, 0., 1.)) * (1. - .30 * along * along) * (1. - .55 * uCool), q = e + w * .36 * (1. - .6 * uStill) - (flow - .4) * .20;
      float core = (1. - smoothstep(wide * .42, wide, q)), body = 1. - smoothstep(wide * .8, wide + .38, q), vein = smoothstep(.50, .82, f2 * .7 + f1 * .4) * (1. - core), rim = smoothstep(.76, .95, e), hot = max(run, uMelt);
      vec3 v = normalize(vV), n = normalize(vN); if (dot(n, v) < 0.) n = -n; vec3 r = reflect(-v, n), k3 = vec3(.3333); float spec = pow(max(dot(r, normalize(vec3(-.45, .8, .35))), 0.), 9.) + .6 * pow(max(dot(r, normalize(vec3(.7, .35, -.5))), 0.), 14.), fres = pow(1. - max(dot(n, v), 0.), 2.2);
      vec3 c = vec3(.013, .0065, .0085) + vec3(.050, .012, .014) * f1 + vec3(.30, .27, .28) * spec * .55 + vec3(.06, .03, .05) * fres; c += (vec3(1.05, .040, .040) * body * (.12 + .95 * flow) + vec3(2.3, .40, .16) * vein * .55) * hot; c += mix(vec3(2.1, .34, .13), vec3(4.0, 2.55, 1.35), core * core * (.35 + .65 * uMelt)) * core * (.35 + 1.05 * flow) * (hot + 1.3 * front); c = mix(c, vec3(.020, .0040, .0070) + vec3(.40, .36, .37) * spec * .7 + vec3(.45, .016, .020) * flow * flow * hot, rim * .85);
      // The hilt.
      float lum = dot(texture2D(uMap, vUv, -.4).rgb, k3), wide0 = dot(texture2D(uMap, vUv, 4.5).rgb, k3), carve = smoothstep(uLum.x, uLum.y, lum), line0 = smoothstep(.03, .15, lum - wide0), hollow = smoothstep(.015, .13, wide0 - lum), up = .5 + .5 * n.y; float beat = (.22 + .26 * uLit + 1.1 * uPulse + .8 * uMelt) * (1. - .8 * uCool);
      vec3 hilt = mix(vec3(.006, .006, .008), vec3(.046, .044, .052), clamp(.10 + .40 * carve + .35 * up * up - .50 * hollow, 0., 1.)) + vec3(.44, .42, .48) * (spec * spec * .7 + line0 * spec * .6) + vec3(.050, .046, .060) * line0 * (.3 + .7 * up) + vec3(.05, .04, .07) * fres + vec3(1.25, .030, .020) * hollow * (.25 + 1.1 * flow) * beat + vec3(1.9, .30, .10) * exp(-(L - uGuard) * (L - uGuard) / .0009) * exp(-e * e * 5.) * beat * (.25 + flow);
      c = mix(c, vec3(.045, .050, .060) + vec3(.80, .88, 1.0) * (dot(c, vec3(.45, .35, .2)) * 1.5 + spec * .9 + rim * .35 * fres), uCold); gl_FragColor = vec4(mix(hilt, c * uGlow, blade) * (1. - .45 * uCool) + (${red === "silver" ? "vec3(2.2, 2.7, 3.6) * ash * ash * ash + vec3(.10, .16, .30) * ash" : red ? "vec3(2.3, .42, .06) * ash * ash * ash + vec3(.80, .022, .010) * ash" : "vec3(3.4, 1.15, .24) * ash * ash * ash + vec3(1.3, .12, .03) * ash"}) * step(.001, uAsh), 1.);
    }` });
}
