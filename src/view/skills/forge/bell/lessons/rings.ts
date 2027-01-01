/** Rings of script one above the other, like lenses on one axis, instead of one flat ring on the floor (lesson 8). Each is a thick band: dark gold body, characters of light, two uneven molten edges. In the metres of the skill. */
import * as THREE from "three";
import { gameImages } from "../../../../game-assets";
import { volumeNoise } from "../../../volume-noise";
import { MARKS, SIGN } from "../heaven-bell-kit";
const TAU = Math.PI * 2;
export class RingStack {
  readonly group = new THREE.Group(); readonly loaded: Promise<void>; private readonly rings: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = []; private readonly marks = { value: null as THREE.Texture | null };
  constructor(parent: THREE.Object3D, files: string, count: number, upload: (t: THREE.Texture) => void) {
    const P: number[] = [], I: number[] = [], N = 160; for (let i = 0; i <= N; i++) { const a = i / N; P.push(a, 0, 0, a, 1, 0, a, 1, 1); if (i) { const o = i * 3; I.push(o - 3, o, o - 2, o - 2, o, o + 1, o - 2, o + 1, o - 1, o - 1, o + 1, o + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); const smoke = volumeNoise();
    for (let i = 0; i < count; i++) { const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uMarks: this.marks, uSmoke: { value: smoke }, uIn: { value: 1 }, uOut: { value: 2 }, uDrop: { value: .5 }, uDraw: { value: 0 }, uGain: { value: 0 }, uHot: { value: 0 }, uTime: { value: 0 }, uSigns: { value: 24 }, uSeed: { value: i * 5 } }, vertexShader: /* glsl */ `
      uniform float uIn, uOut, uDrop; varying vec3 vQ; void main() { vQ = position; float a = position.x * 6.2831853, r = mix(uIn, uOut, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(a) * r, -position.z * uDrop, sin(a) * r, 1.); }`, fragmentShader: SIGN + /* glsl */ `
      uniform highp sampler3D uSmoke; uniform float uIn, uOut, uDrop, uDraw, uGain, uHot, uTime, uSigns, uSeed; varying vec3 vQ;
      void main() { float a = vQ.x, wall = step(.002, vQ.z), y = mix(vQ.y, vQ.z, wall); vec2 round = vec2(cos(a * 6.2831853), sin(a * 6.2831853)); vec3 n = texture(uSmoke, vec3(round * .52 + uSeed, y * .22 + uTime * .05)).rgb, m = texture(uSmoke, vec3(round * 1.9 - uTime * .04, y * .5 + uSeed)).rgb;
        float away = abs(a - .5) * 2., drawn = smoothstep(0., .05, uDraw * 1.08 - away), head = drawn * (1. - smoothstep(0., .16, uDraw * 1.08 - away)) * (1. - smoothstep(.92, 1.05, uDraw));
        float cell = a * uSigns, id = mod(floor(cell) * 3. + uSeed, 8.); vec2 f = vec2(fract(cell), 1. - (y - .02) / .66); float wide = 6.2831853 * mix(uIn, uOut, .5) / uSigns, tall = uOut - uIn; f = (f - .5) * vec2(wide / tall, 1.5) * 1.12 + .5; vec2 dx = dFdx(vec2(a * uSigns, y)) * vec2(wide / tall, 1.5) * 1.12, dy = dFdy(vec2(a * uSigns, y)) * vec2(wide / tall, 1.5) * 1.12; vec2 g = glyph(id, f, dx, dy) * step(abs(f.x - .5), .5) * step(abs(f.y - .5), .5) * (1. - wall);
        float e0 = mix(.055, .16, n.r) , inner = 1. - smoothstep(e0 * .4, e0, y), outer = smoothstep(1. - e0 * 1.5, 1. - e0 * .5, y); float edge = wall > .5 ? 1. - smoothstep(.02, .10 + .25 * n.g, y) : max(inner * .8, outer); float skirt = wall * pow(1. - y, 1.7) * smoothstep(.25, .75, m.g + .25 * n.r) * .55;
        float leaf = abs(fract(a * uSigns * .5) - .5) * 2., tip = .70 + .30 * (1. - pow(1. - leaf, 1.7)); if (wall < .5) { float in_ = smoothstep(tip + .02, tip - .02, y); edge = max(inner * .7, max(in_ * smoothstep(tip - .10 - .10 * n.r, tip - .01, y), .45 * smoothstep(.05, 0., abs(y - .69)))); drawn *= in_; }
        float ink = smoothstep(.40, .68, g.x), soft = g.y * .5, fall = .5 + .5 * smoothstep(.25, .8, n.g);
        vec3 amber = vec3(.95, .33, .035), gold = vec3(1.55, .92, .26), pale = vec3(2.1, 1.75, 1.05);
        vec3 c = amber * (.10 * (1. - wall) * fall + .30 * soft + skirt) + gold * (ink * (.95 + .5 * uHot) + edge * (.62 + .5 * m.g)) + pale * (head * (.8 + ink) * 1.2 + uHot * (.35 * ink + .55 * edge)); float body = (1. - wall) * (.34 + .3 * ink) + edge * .4 + skirt * .3;
        gl_FragColor = vec4(c * drawn * uGain, clamp(body, 0., .85) * drawn * min(1., uGain)); }` })); mesh.frustumCulled = false; mesh.renderOrder = 6 + i; mesh.visible = false; this.rings.push(mesh); this.group.add(mesh); }
    parent.add(this.group); this.loaded = gameImages.loadAsync(files + MARKS).then(t => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; upload(t); this.marks.value = t; });
  }
  show(i: number, at: { readonly x: number; readonly y: number; readonly z: number }, inner: number, outer: number, drop: number, turn: number, draw: number, gain: number, hot: number, time: number) {
    const m = this.rings[i]!, u = m.material.uniforms; m.visible = gain > .01 && draw > .005; if (!m.visible) return; m.position.set(at.x, at.y, at.z); m.rotation.y = turn; u.uIn!.value = inner; u.uOut!.value = outer; u.uDrop!.value = drop; u.uDraw!.value = draw; u.uGain!.value = gain; u.uHot!.value = hot; u.uTime!.value = time; u.uSigns!.value = 2 * Math.round(.5 * TAU * (inner + outer) / 2 / ((outer - inner) * .82));
  }
  hide() { for (const m of this.rings) m.visible = false; }
}
