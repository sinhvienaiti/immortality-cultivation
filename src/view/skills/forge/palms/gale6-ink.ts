import { releaseQuad } from "../../../match-resources";
// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale6-ink.ts sha256 b119f5641b6b (26/12/2026, approved r6).
// r6: gale3-ink, but the golden hands keep their own colour in the print (their mask is pure red) and stand in an ink contour.
// const flash = new InkFlash(camera, brushMask, drawActorMask)  // one per view
// view.addOverlay(flash) before numbers. flash.solids.add(mesh.clone(false)) for world-space VFX.
// flash.prewarm(renderer) after loading. flash.enabled = true, flash.intensity = 1.
// flash.start(contactMetres, tick, castObject) at impact. Share castObject across its hits.
// flash.update(tick, reduced) each frame (absolute 60 Hz). clear() on cancel, dispose() on unload.
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

type Mask = (r: THREE.WebGLRenderer, dst: THREE.WebGLRenderTarget) => void;

// Display values. Never mix the paper with grey on exit: progressively expose the
// original colours through holes in the print. Distort the same fibres at every step.
const fragmentShader = /* glsl */ `
uniform sampler2D picture, brush, figures;
uniform vec2 centre, pixel;
uniform float phase, gain;
varying vec2 v;
float stamp(vec2 q) {
  vec2 uv = .5 + q;
  return texture2D(brush, clamp(uv,.001,.999)).r * (1.-smoothstep(.45,.5,max(abs(q.x),abs(q.y))));
}
float light(vec2 uv) {return dot(texture2D(picture,uv).rgb,vec3(.26,.57,.17));}
void main(){
  vec3 src = texture2D(picture,v).rgb;
  if(phase < 0.) {gl_FragColor = vec4(src*(1.-gain*.25),1.);return;}
  vec2 p = (v-centre)*vec2(pixel.y/pixel.x,1.);
  float r = length(p);
  vec2 dir = p/max(.01,r);
  float twist = .128*r+.014*sin(r*18.+dir.y*7.);
  dir += vec2(-dir.y,dir.x)*twist;
  vec2 fibre = vec2(dir.x*dir.y,dir.x*dir.x-dir.y*dir.y);
  float grain = texture2D(brush,.5+.39*fibre+.079*p).r;
  vec2 q = p * (1.-.06*grain) + vec2(-p.y,p.x)*(.113*r+.012*grain);
  float tear = stamp(q/(1.45+.16*phase)) + .76*stamp(mat2(.78,.63,-.63,.78)*q/(2.3+.14*phase));
  vec4 m = texture2D(figures,v);
  #define HAND(t) step(.45,(t).a)*step(.9,(t).r)*step((t).g+(t).b,.2)
  if(HAND(m) > .5) {gl_FragColor=vec4(src*1.03,1.);return;}
  float beside = 0.; for(int i=0;i<8;i++){float w=float(i)*.7854;beside=max(beside,HAND(texture2D(figures,v+vec2(cos(w),sin(w))*pixel*5.)));}
  vec2 d = pixel*3.;
  float l = light(v);
  float edge = light(v+d.xy)+light(v-d.xy)+light(v+vec2(d.x,-d.y))+light(v+vec2(-d.x,d.y))-4.*l;
  float black = max(step(.44,tear),step(.35,edge));
  black = max(black,1.-step(.021+.064*smoothstep(.45,1.,r),l+.05*grain));
  // White actor coverage is solid. Cut paper highlights from the real lit material
  // of the other solids, keeping their unlit faces in front of the explosion.
  if(m.a>.45) black = (m.g>.92 || m.g<.032 || m.b<.103) ? 1. : 0.;
  black = max(black,beside);
  vec3 printCol = mix(vec3(.946,.903,.812),vec3(.035,.023,.052),black);
  float big = texture2D(brush,.5+.17*p+.05*dir).r, slant = texture2D(brush,.5+mat2(.31,.12,-.2,.27)*p+.11).r;
  float keep = .34*grain + .52*tear + .24*m.a + .46*(big-.35) + .40*(slant-.35) + .16*max(abs(p.x)*.62,abs(p.y)) + .10*black;
  float reveal = phase<1.5 ? 1. : step(phase<2.5 ? .20 : .69,keep);
  gl_FragColor = vec4(mix(src,printCol,gain*reveal),1.);
}`;

export class InkFlash {
  enabled = false;
  intensity = 1;
  readonly solids = new THREE.Scene();
  private readonly mask = new THREE.WebGLRenderTarget(1, 1);
  private readonly size = new THREE.Vector2();
  private readonly at = new THREE.Vector3();
  private readonly proj = new THREE.Vector3();
  private readonly counts = new WeakMap<object, number>();
  private last = -Infinity;
  private age = -1;
  private reduced = false;
  private readonly uniforms = {
    picture: { value: new THREE.FramebufferTexture(1, 1) }, figures: { value: this.mask.texture },
    brush: { value: null as THREE.Texture | null }, pixel: { value: new THREE.Vector2() },
    centre: { value: new THREE.Vector2() }, phase: { value: 0 }, gain: { value: 0 },
  };
  private readonly material = new THREE.ShaderMaterial({
    uniforms: this.uniforms, depthWrite: false, depthTest: false, blending: THREE.NoBlending,
    vertexShader: "varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}", fragmentShader,
  });
  private readonly quad = new FullScreenQuad(this.material);

  constructor(private camera: THREE.Camera, brush: THREE.Texture, private actors: Mask) {
    this.uniforms.brush.value = brush;
  }
  start(point: THREE.Vector3, tick: number, cast: object) {
    const n = this.counts.get(cast) ?? 0;
    if (!this.enabled || !(this.intensity > 0) || n >= 2 || tick - this.last < 180) return false;
    this.last = tick;
    this.at.copy(point);
    this.age = 0;
    this.counts.set(cast, n + 1);
    return true;
  }
  update(tick: number, reduced: boolean) {
    if (this.age < 0) return;
    this.reduced ||= reduced;
    this.age = Math.floor(tick - this.last + 1e-6);
    if (this.age >= 4 || !this.enabled) this.clear();
  }
  clear() { this.age = -1; this.reduced = false; }
  prewarm(r: THREE.WebGLRenderer) { this.paint(r, true); }
  draw(r: THREE.WebGLRenderer) {
    if (this.enabled && this.age >= 0 && this.intensity > 0) this.paint(r, false);
  }
  private paint(r: THREE.WebGLRenderer, warm: boolean) {
    const u = this.uniforms, old = r.getRenderTarget(), auto = r.autoClear;
    const { x: w, y: h } = r.getDrawingBufferSize(this.size);
    if (u.picture.value.image.width !== w || u.picture.value.image.height !== h) {
      u.picture.value.dispose();
      u.picture.value = new THREE.FramebufferTexture(w, h);
      this.mask.setSize(w, h);
      u.pixel.value.set(1 / w, 1 / h);
    }
    try {
      r.setRenderTarget(null);
      r.copyFramebufferToTexture(u.picture.value);
      if (!this.reduced || warm) {
        this.actors(r, this.mask);
        r.setRenderTarget(this.mask);
        r.autoClear = false;
        r.render(this.solids, this.camera);
      }
      this.proj.copy(this.at).project(this.camera);
      u.centre.value.set(.5 + .5 * this.proj.x, .5 + .5 * this.proj.y);
      u.phase.value = this.reduced ? -1 : this.age;
      u.gain.value = warm ? 0 : Math.min(1, this.intensity);
      r.setRenderTarget(null);
      r.autoClear = false;
      this.quad.render(r);
    } finally { r.autoClear = auto; r.setRenderTarget(old); }
  }
  dispose() {
    this.solids.clear();
    this.uniforms.brush.value?.dispose();
    this.mask.dispose(); this.uniforms.picture.value.dispose();
    releaseQuad(this.quad); this.material.dispose();
  }
}
