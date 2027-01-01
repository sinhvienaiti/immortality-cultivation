// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale6-court.ts sha256 70c72edadf5d (26/12/2026, approved r6).
/** r6: the court of r5; from the contact of the last pair on it is broken: two pits in the shape of the hands, driven down with them, round them the slabs of gale6-slabs over a bed that glows. Until then not one number differs from r5. r5: the court of r4, a little darker and quieter while the palms fall (uCalm), so that gold stands on dark stone. Thousand Gale Palms: what the blows leave in the court. Every print is stamped into one picture of the court from above (height, second of the blow), its cracks into a second one, so thirty-seven
 * prints cost no more than one; the lab's own paving, light and shadows are drawn with that relief. The court heals from the edges in. Also: thrown slabs, struck again by the next blow while in the air; trees and stones thrown over. */
import * as THREE from "three";
import { type Blow, clamp, COURT, F, hash, RUN, soft } from "./gale6-plan";
import { cut, MOVE, Rims } from "./gale6-slabs";
import { grainMap, NOISE_GLSL, SPAN } from "./gale2-hands";
import { FIELD_FRAGMENT, FIELD_VERTEX, fieldEdges, fieldPaving } from "../lab/field";
/** The game's ground stays where it is, one closed sheet, and covers what lies below it. What sinks keeps its place on the picture and its order, but its depth is brought up to just above the ground. */
const ABOVE = ` { vec3 at9 = (modelMatrix * vec4(transformed, 1.)).xyz; if (at9.y < -.01) { float s9 = (cameraPosition.y + .01) / (cameraPosition.y - at9.y), k9 = s9 * .9994 + (1. - s9) * .012; vec4 q9 = projectionMatrix * vec4(mvPosition.xyz * k9, 1.); gl_Position.z = q9.z / q9.w * gl_Position.w; } }`;
const W = 42, D = 28;
export class ManyCourt {
  readonly u: Record<string, THREE.IUniform>; private mesh: THREE.Mesh | null = null; 
  private readonly relief: THREE.WebGLRenderTarget; private readonly crack: THREE.WebGLRenderTarget; private readonly scene = new THREE.Scene(); private readonly cam = new THREE.OrthographicCamera(-W / 2, W / 2, D / 2, -D / 2, 0, 1); private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly deep: THREE.ShaderMaterial; private readonly wide: THREE.ShaderMaterial; private readonly due: Blow[] = []; private wipe = true; slabs: THREE.Mesh | null = null; rims!: Rims;
  constructor(private readonly parent: THREE.Object3D, private readonly outline: THREE.DataTexture, time: THREE.IUniform) {
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false } as const; this.relief = new THREE.WebGLRenderTarget(W * 32, D * 32, o); this.crack = new THREE.WebGLRenderTarget(W * 16, D * 16, o);
    this.u = { tRelief: { value: this.relief.texture }, tCrack: { value: this.crack.texture }, uGrain: { value: grainMap() }, uT: time, uHeal: { value: 0 }, uGlow: { value: 0 }, uLane: { value: new THREE.Vector4(0, 0, 0, 0) }, uBroke: { value: 0 }, uTurn: { value: 0 }, uDusk: { value: 0 }, uOld: { value: 0 }, uCalm: { value: 0 }, tOut: { value: outline }, uPL: { value: new THREE.Vector4(0, 0, 1, 0) }, uPR: { value: new THREE.Vector4(0, 0, 1, 0) }, uHit: { value: -1 }, uHit2: { value: -1 }, uSink: { value: 0 }, uLeak: { value: 0 }, uPress: { value: 0 }, uDay: { value: 0 } };
    const su = { tOut: { value: outline }, uGrain: { value: grainMap() }, uB: { value: new THREE.Vector4() }, uC: { value: new THREE.Vector4() } }, vertexShader = "varying vec2 vP; uniform vec4 uB; void main() { vP = position.xy * 2.; gl_Position = projectionMatrix * vec4(uB.xy + position.xy * uB.z * 2., -.5, 1.); }";
    const head = NOISE_GLSL + /* glsl */ `varying vec2 vP; uniform sampler2D tOut; uniform vec4 uB, uC; /* uB: x, -z, half width, second · uC: cos, sin, size, mirror and strength */
      float dist(out vec2 q, out vec2 m) { m = vP * uB.z; vec2 r = vec2(m.x * uC.x + m.y * uC.y, -m.y * uC.x + m.x * uC.y); q = r / uC.z; q.x *= sign(uC.w); float d = texture2D(tOut, clamp(q / ${SPAN.toFixed(1)}, -1., 1.) * .5 + .5).r + max(0., max(abs(q.x), abs(q.y)) - ${SPAN.toFixed(1)}); vec2 w = m + uB.xy; return d * uC.z + (fb(w * 1.7) - .5) * .55; }`;
    this.deep = new THREE.ShaderMaterial({ uniforms: su, vertexShader, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, fragmentShader: head + /* glsl */ `void main() { vec2 q, m; float d = dist(q, m), s = abs(uC.w), deep = (.12 + .13 * s) * mix(1., 1.35, smoothstep(.0, .30, length(q - vec2(0., .16))) * step(d, 0.));
        float pit = smoothstep(.10, -.34, d), lip = smoothstep(-.05, .16, d) * smoothstep(.95 + s, .20, d) * (.05 + .09 * fb((m + uB.xy) * 1.1 + 5.)), h = lip * (.6 + s * .7) - pit * deep; float a = smoothstep(.51,.09,d);   if (a < .01) discard; gl_FragColor = vec4(h, uB.w, pit, a); }` });
    this.wide = new THREE.ShaderMaterial({ uniforms: su, vertexShader, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, fragmentShader: head + /* glsl */ `void main() { vec2 q, m; float d = dist(q, m), s = abs(uC.w), k = smoothstep(uC.z * (.22 + .25 * s), 0., d); gl_FragColor = vec4(k * (.35 + .75 * s), k > .03 ? uB.w : 0., 0., 0.); }` });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.deep); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  /** Cuts the slabs round the last pair; they are the same in every cast. */
  pair(list: readonly Blow[]) {
    const p = list.filter(b => b.pair); p.forEach((b, i) => (this.u[i ? "uPR" : "uPL"]!.value as THREE.Vector4).set(b.x, b.z, b.size, b.yaw)); this.dress(); if (this.slabs) return; /* the rocks and the wave need the rims on a stage without paving too */ this.rims = new Rims(this.outline, p); if (!this.mesh) return; const m = this.mesh.material as THREE.MeshStandardMaterial, mat = m.clone(); mat.defines = { ...mat.defines, SLAB: "" }; mat.onBeforeCompile = m.onBeforeCompile; mat.customProgramCacheKey = () => "many-court-6-slab"; mat.shadowSide = THREE.DoubleSide;
    const s = this.slabs = new THREE.Mesh(cut(this.rims), mat), deep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); s.name = "many-slabs-6"; s.position.y = this.mesh.position.y; s.frustumCulled = false; s.castShadow = s.receiveShadow = true; s.visible = false;
    deep.onBeforeCompile = o => { Object.assign(o.uniforms, this.u); o.vertexShader = o.vertexShader.replace("#include <common>", `#include <common>\n${this.own}\n${MOVE}`).replace("#include <begin_vertex>", "#include <begin_vertex>\n { vec3 nn = vec3(0., 1., 0.); slab(transformed, nn); }"); }; s.customDepthMaterial = deep; this.mesh.parent!.add(s);
  }
  private own = "";
  /** The state of the last pair: seconds since the contact and the second press, depth, light in the cracks, the weight of the hanging hands. */
  blow(hit: number, again: number, sink: number, leak: number, press: number) { const u = this.u; u.uHit!.value = hit; u.uHit2!.value = again; u.uSink!.value = sink; u.uLeak!.value = leak; u.uPress!.value = press; }
  /** The game: a fine sheet of the endless field's own paving that can give way. It has no edge: towards its rim it is the field again (`edge9`). */
  dress() {
    if (this.mesh) return; const field = fieldPaving(this.parent); if (!field) return; const rim = fieldEdges();
    const g = new THREE.PlaneGeometry(40, 26, 320, 208); g.setAttribute("uv1", g.getAttribute("uv")); const mat = field.material, u = this.u; Object.assign(u, field.uniforms, rim.uniforms);
    this.own = `uniform sampler2D tOut; uniform vec4 uPL, uPR; uniform float uHit, uHit2, uSink, uLeak, uPress; uniform sampler2D tRelief, tCrack; uniform float uHeal, uT, uGlow, uBroke, uTurn, uDusk, uOld, uCalm; uniform vec4 uLane; uniform float uDay; varying vec2 vAt;
        float young(float born) { return mix(.07, 1., smoothstep(uOld - .30, uOld + .01, born)); }
        float whole(vec2 w) { float edge = min(${COURT.w}. - abs(w.x), ${COURT.d}. - abs(w.y - (${COURT.z}.))) + 1.1 * sin(w.x * .83 + w.y * .41) + .9 * sin(w.y * 1.27 - w.x * .52 + 1.) + .5 * sin(w.x * 2.3 + w.y * 1.9); return smoothstep(0., 1., uHeal * 2.7 - clamp(edge / 13., 0., 1.) * 1.55); } float palm1(vec2 w, vec4 P, float mir) { vec2 m = w - P.xy; float c = cos(P.w), s = sin(P.w); vec2 q = vec2((m.x * c - m.y * s) * mir, m.x * s + m.y * c) / P.z; return (texture2D(tOut, clamp(q, -1., 1.) * .5 + .5).r + length(max(abs(q) - 1., 0.))) * P.z; } float palm(vec2 w) { return min(palm1(w, uPL, 1.), palm1(w, uPR, -1.)); }
        float edge9(vec2 w) { return smoothstep(0., 2.2, min(20. - abs(w.x), 13. - abs(w.y - (${COURT.z}.)))); } float broke(vec2 w) { return (1. - whole(w)) * edge9(w); }
        vec2 at(vec2 w) { return vec2(w.x / ${W}. + .5, -(w.y - (${COURT.z}.)) / ${D}. + .5); }`;
    mat.customProgramCacheKey = () => "many-court-6"; mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, u); const own = this.own + FIELD_VERTEX;
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${own}\n#ifdef SLAB\n${MOVE}\n#endif`).replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n#ifdef SLAB\n vec3 slabAt = position; slab(slabAt, objectNormal);\n#endif`).replace("#include <begin_vertex>", `#include <begin_vertex>\n#ifdef SLAB\n vAt = position.xz; transformed = slabAt;\n#else\n vAt = vec2(position.x, -position.y + (${COURT.z}.)); transformed.z += max(-.008, texture2D(tRelief, at(vAt)).r) * broke(vAt) * young(texture2D(tRelief, at(vAt)).g); if (uHit >= 0.) { float inn = smoothstep(.10, -.24, palm(vAt)), k = broke(vAt); transformed.z = mix(-.66 * k, transformed.z - uSink * k, inn); }\n#endif\n vField = (uField * vec4(vAt.x, 0., vAt.y, 1.)).xz;`).replace("#include <project_vertex>", `#include <project_vertex>\n vMapUv = vNormalMapUv = vRoughnessMapUv = fieldUv(vField);\n${ABOVE}`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\n${NOISE_GLSL}\n${this.own}\n${FIELD_FRAGMENT}\n${rim.declare} float kCalm, kPress, kDusk;
        vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
        /** Broken plates: x distance to the nearest crack, yz the number of the plate. */ vec3 plate(vec2 p) { p += (vec2(fb(p * .8), fb(p * .8 + 31.)) - .5) * .9; vec2 i = floor(p), f = fract(p), b = vec2(0.), o = vec2(0.); float a = 9., e = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + h2(i + g) - f; float d = dot(r, r); if (d < a) { a = d; b = r; o = i + g; } } for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 r = vec2(x, y) + h2(i + vec2(x, y)) - f; if (dot(r - b, r - b) > .001) e = min(e, dot(.5 * (r + b), normalize(r - b))); } return vec3(e, h2(o + 3.)); }
        float gH, gPit, gCr, gHot, gLeak; vec3 gN;
#ifdef SLAB
varying vec3 vF; varying float vRim, vUp, vBr; varying vec2 vTilt;
#endif
`)
        .replace("#include <map_fragment>", `#include <map_fragment>
        ${rim.paint} { float e9 = edge9(vAt); kCalm = uCalm * e9; kPress = uPress * e9; kDusk = uDusk * e9; diffuseColor.rgb *= 1. + uDay * e9; } { vec2 a = at(vAt), px = vec2(1. / ${W * 32}., 1. / ${D * 32}.); vec4 R = texture2D(tRelief, a); float keep = broke(vAt), sKeep = keep; keep *= young(R.g);
          #ifdef SLAB
          if (min(20. - abs(vAt.x), 13. - abs(vAt.y - (${COURT.z}.))) < 1.7 + .75 * (1.1 * sin(vAt.x * .83 + vAt.y * .41) + .9 * sin(vAt.y * 1.27 - vAt.x * .52 + 1.) + .8 * sin(vAt.x * .31 - vAt.y * .37 + 2.))) discard; // the broken court has an uneven shore
          keep *= step(R.g, 7.1); /* the last print is the pits, not the slabs */
          #endif
 vec2 C = texture2D(tCrack, a).rg; float hx = texture2D(tRelief, a + vec2(px.x * 2., 0.)).r - texture2D(tRelief, a - vec2(px.x * 2., 0.)).r, hy = texture2D(tRelief, a + vec2(0., px.y * 2.)).r - texture2D(tRelief, a - vec2(0., px.y * 2.)).r;
          if (uLane.z > .5 && uBroke > .5) { float l = abs(vAt.x - uLane.x) + step(uLane.w, vAt.y) * 90.; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.069, .050, .031), step(l, uLane.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.254, .235, .188), step(uLane.y, l) * step(l, uLane.y + .35)); }
          vec3 big = plate(vAt * .62), sml = plate(vAt * 1.9 + 17.); float s = C.x * sKeep * mix(.45, 1., smoothstep(uOld - .4, uOld, C.y)); gCr = smoothstep(.055 * s, .012, big.x) * smoothstep(.10, .5, s) + .75 * smoothstep(.075 * s, .02, sml.x) * smoothstep(.42, .95, s); gCr = clamp(gCr, 0., 1.);
          gH = R.r * keep; gPit = smoothstep(.05, .55, R.b) * keep; float grit = fb(vAt * 6.), lay = fb(vec2(vAt.x + vAt.y, gH * 9.) * 1.5); vec3 rock = mix(vec3(.04,.037,.03), vec3(.205,.167,.13), grit * .6 + lay * .4);
          float slab = (big.y - .5) * .29 * smoothstep(.12, .6, s); diffuseColor.rgb *= 1. + slab; diffuseColor.rgb = mix(diffuseColor.rgb, rock, clamp(gPit * .88 + smoothstep(.05, .4, gH) * .22, 0., 1.)); diffuseColor.rgb *= 1. - .50 * gCr;
          hx *= keep; hy *= keep; gN = vec3(-hx * 6.5 + (big.y - .5) * .7 * smoothstep(.15, .7, s) * (1. - gPit) + (grit - .5) * gPit * 1.3, 1., hy * 6.5 + (big.z - .5) * .7 * smoothstep(.15, .7, s) * (1. - gPit) + (fb(vAt * 6. + 40.) - .5) * gPit * 1.3);
          float age = max(uT - R.g, 0.), wall = smoothstep(.065, .21, abs(hx) + abs(hy)), fresh = step(.01, R.g) * exp(-age * 3.6), ember = step(.01, R.g) * exp(-age * (.9 + 2.6 * kCalm)); gHot = keep * (gPit * (.34 * fresh + .16 * ember) + wall * (1.0 * fresh + .16 * ember) + gCr * exp(-max(uT-C.y,0.)*4.)*step(.01,C.y)*.22 + (.45*exp(-age*(1.7+2.2*kCalm))+.20*exp(-age*.55)*step(7.1,R.g))*smoothstep(.028,.145,abs(hx)+abs(hy))*step(.01,R.g) + uGlow * (wall * .22 + gPit * (.026 + .06 * grit) + gCr * .08 * smoothstep(.3, .8, s)));
          float sh = fb(mat2(cos(uTurn), sin(uTurn), -sin(uTurn), cos(uTurn)) * (vAt - vec2(0., -5.)) * .16 + 20.); float sun=smoothstep(8.4,10.2,uT)*(1.-smoothstep(11.0,13.3,uT));
          float ray=fb(vec2(.6*(vAt.x+.57*vAt.y)-uT*.6,vAt.y*.03));
          diffuseColor.rgb *= 1.+vec3(1.1,.82,.45)*sun*edge9(vAt)*(.5+smoothstep(.36,.66,ray));
          diffuseColor.rgb *= 1. - kDusk * (.30 + .55 * smoothstep(.42, .66, sh)); float cool = kCalm * smoothstep(.15, .9, age) * clamp(gPit + smoothstep(.02, .10, gH), 0., 1.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.33))) * vec3(.74, .72, .72), cool * .8); /* an old print is stone again, not gold */ diffuseColor.rgb *= vec3(1.) - kCalm * vec3(.38, .40, .42);
          gLeak = 0.; float lateAt = 9.; if (kPress > 0.) diffuseColor.rgb *= 1. - .46 * kPress;
          if (uHit >= 0.) { float d = palm(vAt), g1 = fb(vAt * 2.3), g2 = fb(vAt * 7.); lateAt = uHit - max(d - .9, 0.) / ${RUN.toFixed(1)}; float leak = uLeak + 1.1 * step(0., lateAt) * exp(-max(lateAt, 0.) * 6.5); /* each crack flares as the wave opens it */
          #ifdef SLAB
            float top = step(.5, vF.x), chip = smoothstep(.03 + .15 * g1 * g2, .0, vF.y) * top * vBr; vec3 stone = mix(vec3(.092, .082, .070), vec3(.33, .295, .25), clamp(g1 * .8 + g2 * .5 - .15, 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, stone * (.62 + .5 * g2), chip * .62 * sKeep); diffuseColor.rgb *= clamp(1. + 2.1 * dot(vTilt, vec2(-.71, .70)) + .50 * clamp(vUp, -.5, 1.1), .26, 2.3);
            float layer = .72 + .5 * fb(vec2((vAt.x + vAt.y) * .7, vF.z * 5.)); if (top < .5) { diffuseColor.rgb = stone * layer * mix(1.05, .34, vF.z); gN = vec3(g2 - .5, 0., g1 - .5) * .7; }
            gLeak = leak * exp(-max(d, 0.) / 3.2) * vBr * (top > .5 ? smoothstep(.22, .0, vF.y) * .10 + .035 * clamp(vUp, 0., 1.) : .10 + .85 * vF.z * vF.z);
          #else
            float inn = smoothstep(.12, -.12, d); vec3 bed = mix(vec3(.030, .025, .020), vec3(.115, .094, .075), g1 * .7 + g2 * .3); float under = palm(vAt + vec2(-.58, .56) * uSink), dim = mix(1., mix(.50, 1., smoothstep(-.02, -.9, d)) * (1. - .40 * smoothstep(-.35, .15, under)), sKeep);
            diffuseColor.rgb = mix(mix(diffuseColor.rgb, bed, sKeep), diffuseColor.rgb * dim, inn); gN = mix(vec3((g2 - .5) * 1.2, 1., (g1 - .5) * 1.2), gN, inn);
            gLeak = leak * mix((.30 + .75 * smoothstep(.3, .7, g1)) * smoothstep(.0, .06, uHit - max(d - 1.6, 0.) / ${RUN.toFixed(1)}) * (.80 * exp(-max(d, 0.) / 2.4) + .28 * exp(-max(d, 0.) / 7.)), .0, inn);
          #endif
          } }`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n normal = normalize(normal + mat3(viewMatrix) * vec3(gN.x, 0., gN.z));`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n totalEmissiveRadiance += gPit * vec3(.034,.023,.013) + vec3(1.25, .78, .32) * gHot * gHot * .39 + vec3(.85, .43, .115) * gHot * .55 + vec3(2.7, 1.62, .52) * gLeak + vec3(1.5, 1.4, 1.05) * gLeak * gLeak;`);
    };
    this.mesh = new THREE.Mesh(g, mat); this.mesh.name = "many-court"; this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.set(0, .004, COURT.z); this.mesh.receiveShadow = true; this.mesh.visible = false; this.mesh.frustumCulled = false; mat.polygonOffset = true; mat.polygonOffsetFactor = mat.polygonOffsetUnits = -1; this.parent.add(this.mesh);
  }
  start() { this.dress(); this.blow(-1, -1, 0, 0, 0); this.due.length = 0; this.wipe = true; this.u.uBroke!.value = 0; }
  stamp(b: Blow) { this.due.push(b); this.u.uBroke!.value = 1; }
  /** Before the frame is drawn: the new prints go into the pictures. */
  print(r: THREE.WebGLRenderer) {
    if (!this.wipe && !this.due.length) return; const was = r.getRenderTarget(), auto = r.autoClear, c = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(); r.autoClear = false; r.setClearColor(0, 0);
    if (this.wipe) { for (const t of [this.relief, this.crack]) { r.setRenderTarget(t); r.clear(true, false, false); } this.wipe = false; }
    for (const b of this.due) { const u = this.deep.uniforms, s = b.left ? b.power : -b.power; (u.uB!.value as THREE.Vector4).set(b.x - COURT.x, -(b.z - COURT.z), b.size, b.f1 * F); (u.uC!.value as THREE.Vector4).set(Math.cos(b.yaw), Math.sin(b.yaw), b.size, s); this.quad.material = this.wide; r.setRenderTarget(this.crack); r.render(this.scene, this.cam); this.quad.material = this.deep; r.setRenderTarget(this.relief); r.render(this.scene, this.cam); }
    this.due.length = 0; r.setRenderTarget(was); r.autoClear = auto; r.setClearColor(c, al);
  }
  update(heal: number, glow: number, turn: number, dusk: number, old: number, calm = 0) { const u = this.u; u.uCalm!.value = calm; u.uOld!.value = old; u.uHeal!.value = heal; u.uGlow!.value = glow; u.uTurn!.value = turn; u.uDusk!.value = dusk; this.cover(true); }
  private cover(on: boolean) { if (!this.mesh) return; this.mesh.visible = on; if (this.slabs) this.slabs.visible = on && this.u.uHit!.value >= 0; }
  hide() { this.cover(false); }
  dispose() { this.relief.dispose(); this.crack.dispose(); this.deep.dispose(); this.wide.dispose(); this.quad.geometry.dispose(); }
}
/** How far a place of the court has healed at `heal` 0…1, the same rule as in the shader. */
export const wholeAt = (x: number, z: number, heal: number) => soft(heal * 2.6 - clamp(Math.min(COURT.w - Math.abs(x), COURT.d - Math.abs(z - COURT.z)) / 13) * 1.55);

const N = 460;
/** Slabs of the paving. They fly, are struck again, fall, lie, and sink back as the court closes. */
export class Thrown {
  readonly mesh: THREE.InstancedMesh; private readonly p = new Float32Array(N * 3); private readonly v = new Float32Array(N * 3); private readonly a = new Float32Array(N * 3); private readonly w = new Float32Array(N * 3); private readonly s = new Float32Array(N * 3); private readonly on = new Uint8Array(N); private next = 0; private readonly o = new THREE.Object3D();
  constructor(parent: THREE.Object3D) {
    const g = new THREE.BoxGeometry(1, 1, 1, 2, 1, 2), P = g.getAttribute("position"); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = hash(Math.round(x * 4) * 7 + Math.round(z * 4) * 13); P.setXYZ(i, x * (.72 + .5 * k), y * (.85 + .3 * hash(x * 9 + z * 5)), z * (.74 + .46 * hash(k * 31))); } g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x8b8a86, roughness: .93, flatShading: true }), N); this.mesh.name = "many-slabs"; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.visible = false; parent.add(this.mesh); const c = new THREE.Color(); for (let i = 0; i < N; i++) this.mesh.setColorAt(i, c.setHSL(.58, .05 + .05 * hash(i), .20 + .30 * hash(i * 3.3)));
  }
  start() { this.on.fill(0); this.next = 0; }
  /** The wave of earth runs from `was` to `now` (metres off the rims): what lies on the stone leaps as it passes; what lies on the cloud is swept off with it. */
  leap(rims: Rims, was: number, now: number, k: number) {
    const { p, v, w } = this; for (let i = 0; i < N; i++) { if (this.on[i] !== 1) continue; const x = p[i * 3]!, z = p[i * 3 + 2]!, d = rims.at(x, z); if (d < .1 && was < .1) { this.on[i] = 0; continue; } /* crushed */ const at = Math.max(d, .1); if (at < was || at >= now) continue; const o = rims.out(x, z), h = hash(i * 1.7 + k), off = Math.abs(x) > COURT.w || Math.abs(z - COURT.z) > COURT.d, u = off ? 15 + 9 * h : (1.5 + 4 * h) * k;
      v[i * 3] = o[0] * u; v[i * 3 + 2] = o[1] * u; v[i * 3 + 1] = (5.5 + 5 * hash(i * 3.1)) * k * (off ? 1.3 : 1); for (let j = 0; j < 3; j++) w[i * 3 + j] = (hash(i * 5 + j) - .5) * 9; this.on[i] = 2; }
  }
  /** Before the blow the loose stones begin to tremble. */
  shiver = 0; private tick = 0; /** the cloud has been thrown back: beside the court there is nothing to lie on */ open = false;
  strike(b: Blow, few: boolean) {
    if (b.pair) return;
    const r = b.size * .52, { p, v, w } = this; let again = 0;
    for (let i = 0; i < N; i++) { if (!this.on[i]) continue; const dx = p[i * 3]! - b.x, dz = p[i * 3 + 2]! - b.z, d = Math.hypot(dx, dz) || .1; if (d > r * 1.25 || p[i * 3 + 1]! > 5) continue; if (d < b.size * .46 && p[i * 3 + 1]! < 1.2) { this.on[i] = 0; continue; } /* crushed under the palm: no stone breaks up through the hand */ const k = (1.1 - d / (r * 1.6)) * (.6 + b.power), h = hash(i * 1.7 + b.n); v[i * 3] = dx / d * (5 + 9 * h) * k; v[i * 3 + 2] = dz / d * (5 + 9 * h) * k; v[i * 3 + 1] = (5 + 8 * hash(i + b.n * 3)) * k; for (let j = 0; j < 3; j++) w[i * 3 + j] = (hash(i * 5 + j + b.n) - .5) * 17; this.on[i] = 2; again++; }
    const n = Math.round((b.pair ? 70 : b.great ? 19 : 10) * (few ? .5 : 1)); for (let j = 0; j < n; j++) { const i = this.next; this.next = (this.next + 1) % N; const h = (k: number) => hash(b.n * 41 + j * 7.3 + k * 1.9), f = h(0) * 6.283, l = b.size * (.56 + .20 * h(1)), up = (4.5 + 8 * h(2)) * (.65 + .6 * b.power) * (h(17) < .24 ? 2.35 : 1), out = (3 + 9 * h(3)) * (.6 + .6 * b.power), z = (.34 + 1.05 * h(4) ** 2) * (b.great ? 1.25 : 1);
      p[i * 3] = b.x + Math.cos(f) * l; p[i * 3 + 1] = .2; p[i * 3 + 2] = b.z + Math.sin(f) * l; v[i * 3] = Math.cos(f) * out; v[i * 3 + 1] = up; v[i * 3 + 2] = Math.sin(f) * out; for (let k = 0; k < 3; k++) { w[i * 3 + k] = (h(5 + k) - .5) * 15; this.a[i * 3 + k] = h(9 + k) * 6; } this.s.set([z, z * (.16 + .16 * h(12)), z * (.6 + .5 * h(13))], i * 3); this.on[i] = 2; }
    return again;
  }
  update(dt: number, heal: number) {
    let any = false; this.tick++; const { p, v, a, w, s, o } = this; for (let i = 0; i < N; i++) { const k = i * 3; let size = 0; if (this.on[i]) { any = true;
      if (this.on[i] === 2) { v[k + 1]! -= 24 * dt; for (let j = 0; j < 3; j++) { p[k + j]! += v[k + j]! * dt; a[k + j]! += w[k + j]! * dt; } const low = s[k + 1]! * .5, void_ = this.open && (Math.abs(p[k]!) > COURT.w || Math.abs(p[k + 2]! - COURT.z) > COURT.d); if (void_ && p[k + 1]! < -14) { this.on[i] = 0; } if (!void_ && p[k + 1]! < low && v[k + 1]! < 0) { p[k + 1] = low; if (v[k + 1]! < -5) { v[k + 1]! *= -.28; v[k]! *= .5; v[k + 2]! *= .5; for (let j = 0; j < 3; j++) w[k + j]! *= .45; } else { this.on[i] = 1; a[k] = Math.round(a[k]! / Math.PI) * Math.PI + (hash(i) - .5) * .5; a[k + 2] = Math.round(a[k + 2]! / Math.PI) * Math.PI + (hash(i * 3) - .5) * .5; } } }
      const x = p[k]!, z = p[k + 2]!, off = Math.abs(x) > COURT.w || Math.abs(z - COURT.z) > COURT.d; size = heal > 0 ? 1 - (off ? soft(heal * 3) : wholeAt(x, z, heal)) : 1; if (off && p[k + 1]! < .3 && this.on[i] === 1) size = 0; }
      o.position.set(p[k]!, p[k + 1]! - (1 - size) * .25, p[k + 2]!); o.rotation.set(a[k]!, a[k + 1]!, a[k + 2]!); if (this.shiver > 0 && this.on[i] === 1) { const q = this.shiver, T = this.tick, e = (j: number) => (hash(i * 3.3 + j + T * 7.7) - .5) * q; o.position.x += .15 * e(1); o.position.z += .15 * e(2); o.position.y += .20 * q * hash(i + T * 1.9); o.rotation.x += .16 * e(3); o.rotation.z += .16 * e(4); } o.scale.set(s[k]! * size, s[k + 1]! * size, s[k + 2]! * size); if (size <= 0) o.scale.setScalar(0); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); }
    this.mesh.visible = any; this.mesh.instanceMatrix.needsUpdate = true;
  }
  hide() { this.mesh.visible = false; }
}
