// Source: captures/tu-tien/fire-sea-r10/r10-src/fire-sea-soft.ts sha256 2ee080c4e8fd @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The marched fire in its own half-size picture (round 7, 24/12/2026; after meteor-fall-half.ts). Marched straight to the screen, the uneven start of
 * each ray showed as grain on thin flame edges and as a comb where fire passed behind a tree. Here a quarter of the pixels get almost twice the
 * steps, and one quad brings colour and depth back up through nine soft samples, so foes, trees and stones still cut the fire at full size. */
import { hookScene } from "../../../scene-hooks";
import * as THREE from "three";

const soft = /* glsl */ `
  precision highp sampler2D;
  uniform sampler2D fire, far; uniform vec2 px; varying vec2 at;
  vec4 sum; float all, deep, body;
  void tap(vec2 o,float k) {
    vec2 q=at+o*px; vec4 c=textureLod(fire,q,0.);
    float w=k/(1.+.45*max(c.r,c.g)); sum+=c*w; all+=w; // a lone hot sample melts into its neighbours, a hot body stays hot
    float a=c.a*k; deep+=a*textureLod(far,q,0.).r; body+=a;
  }
  void main() {
    sum=vec4(0.); all=deep=body=0.;
    tap(vec2(-1.3,-.5),.6); tap(vec2(.5,-1.3),.6); tap(vec2(1.3,.5),.6); tap(vec2(-.5,1.3),.6); tap(vec2(0.),1.3);
    if(sum.a<.002) discard;
    tap(vec2(-.7,.7),1.); tap(vec2(.7,.7),1.); tap(vec2(.7,-.7),1.); tap(vec2(-.7,-.7),1.);
    gl_FragDepth=deep/body;
    gl_FragColor=sum/all;
  }
`;

export class SoftFire {
  /** Volumes live here instead of in the picture. They write colour (premultiplied) and depth. */
  readonly scene = new THREE.Scene();
  private readonly target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(8, 8, THREE.UnsignedIntType) });
  private readonly quad;
  private hooked: THREE.Scene | null = null;
  private due = false;
  private readonly size = new THREE.Vector2();
  private readonly was = new THREE.Color();
  constructor(
    parent: THREE.Object3D,
    /** The eye that draws the page itself, not the one brought into the skill's frame. */
    private readonly camera: THREE.Camera,
    order: number,
  ) {
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        uniforms: { fire: { value: this.target.texture }, far: { value: this.target.depthTexture }, px: { value: new THREE.Vector2(1, 1) } },
        vertexShader: "varying vec2 at; void main() { at=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }",
        fragmentShader: soft,
      }),
    );
    this.quad.name = "fire-soft";
    this.quad.renderOrder = order;
    this.quad.frustumCulled = this.quad.visible = false;
    parent.add(this.quad);
  }
  /** After every volume has been set for this frame. */
  frame() {
    // Another skill that leaves may have put back the scene's hook as it found it, and ours with it: take it again.
    this.missed = this.due ? this.missed + 1 : 0;
    if (this.missed > 4 && this.hooked && this.hooked.onBeforeRender !== this.mine) {
      const scene = this.hooked;
      this.hooked = null;
      this.missed = 0;
      this.hook(scene);
    }
    this.due = this.quad.visible = this.scene.children.some((o) => o.visible);
  }
  /** Nothing burns any more. */
  idle() {
    this.due = this.quad.visible = false;
    for (const o of this.scene.children) o.visible = false;
  }
  private missed = 0;
  private mine: THREE.Scene["onBeforeRender"] | null = null;
  private unhook?: () => void;
  /** Draws the fire just before `scene`, with the camera exactly as that frame has it. */
  hook(scene: THREE.Scene) {
    if (this.hooked === scene) return;
    this.unhook?.();
    this.hooked = scene;
    this.unhook = hookScene(scene, "onBeforeRender", (renderer, _scene, camera) => {
      if (this.due && camera === this.camera) this.draw(renderer);
    });
    this.mine = scene.onBeforeRender;
  }
  /** Links and draws every volume once, hidden ones too, into its own picture. */
  warm(r: THREE.WebGLRenderer) {
    const { children } = this.scene,
      was = children.map((o) => o.visible);
    for (const o of children) o.visible = true;
    this.draw(r);
    children.forEach((o, i) => {
      o.visible = was[i]!;
    });
  }
  dispose() {
    this.idle();
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.unhook?.(); this.unhook = undefined; this.mine = null;
    this.hooked = null;
  }
  private draw(r: THREE.WebGLRenderer) {
    this.due = false;
    const { target, size, was } = this;
    r.getDrawingBufferSize(size);
    const w = Math.max(1, Math.ceil(size.x / 2)),
      h = Math.max(1, Math.ceil(size.y / 2)),
      back = r.getRenderTarget(),
      alpha = r.getClearAlpha(),
      auto = r.autoClear;
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    (this.quad.material.uniforms.px!.value as THREE.Vector2).set(1 / w, 1 / h);
    r.getClearColor(was);
    r.setClearColor(0, 0);
    r.autoClear = true;
    r.setRenderTarget(target);
    r.render(this.scene, this.camera);
    r.setRenderTarget(back);
    r.setClearColor(was, alpha);
    r.autoClear = auto;
  }
}
