import * as THREE from "three";
import { screenLike } from "../../../screen-like";
import { hookScene } from "../../../scene-hooks";
import { disposeTree } from "../../../dispose-tree";
import type { LabHost } from "../lab/host";
import type { RefractPass } from "../sword-guard-v17-kit";
import type { Held } from "./storm-held";

/** The film needs the depth of the actual terrain and actors, even on Low.
 * Capture the one scene draw with depth, then run Held and refraction in
 * the lab's insertion order, before the other passes, bloom and HUD. */
export class StormFrame {
  private readonly field: THREE.WebGLRenderTarget;
  private readonly steel = new THREE.WebGLRenderTarget(8,8,{ type: THREE.HalfFloatType, depthBuffer: false });
  private readonly size = new THREE.Vector2();
  private readonly detach: (() => void)[] = [];
  private dest: THREE.WebGLRenderTarget | null = null;
  constructor(private host: LabHost & {low():boolean}, private held: Held, private frame: RefractPass) {
    this.field = host.low() && host.view ? screenLike(host.view.renderer)
      : new THREE.WebGLRenderTarget(8,8,{ type: THREE.HalfFloatType });
    this.field.depthTexture = new THREE.DepthTexture(this.field.width,this.field.height);
    const m = frame.material;
    m.fragmentShader = m.fragmentShader.slice(0,m.fragmentShader.lastIndexOf("}")) +
      "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}";
  }
  private resize(w:number,h:number) {
    this.field.setSize(w,h); this.steel.setSize(w,h);
    this.frame.setSize(w,h);
  }
  prepare(r: THREE.WebGLRenderer, group: THREE.Group) {
    const { scene,eye } = this.host, saved = r.getRenderTarget();
    const hidden: THREE.Object3D[] = [];
    try {
      for (const root of [this.held.scene, this.frame.scene]) root.traverse(o => {
        if (!o.visible) { hidden.push(o); o.visible = true; }
      });
      r.getDrawingBufferSize(this.size);
      this.resize(this.size.x,this.size.y);
      // Warm with the same sampled depth attachment as the live court.
      r.setRenderTarget(this.field);
      r.clear();
      this.held.warm(r,this.steel,this.field);
      r.compile(group,eye,scene);
      this.frame.renderToScreen = false;
      this.frame.render(r,this.field,this.steel);
    } finally {
      for (const o of hidden) o.visible = false;
      r.setRenderTarget(saved);
    }
    this.detach.push(hookScene(scene,"onBeforeRender",(gl,_,camera) => {
      if (!this.held.enabled || camera !== eye) return;
      this.dest = gl.getRenderTarget();
      gl.getDrawingBufferSize(this.size);
      this.resize(this.dest?.width ?? this.size.x,this.dest?.height ?? this.size.y);
      gl.setRenderTarget(this.field);
    }),hookScene(scene,"onAfterRender",(gl,_,camera) => {
      if (camera !== eye || gl.getRenderTarget() !== this.field) return;
      try {
        this.held.render(gl,this.steel,this.field);
        this.frame.renderToScreen = !this.dest;
        this.frame.render(gl,this.dest ?? this.field,this.steel);
      } finally { gl.setRenderTarget(this.dest); this.dest = null; }
    }));
  }
  dispose() {
    for (const off of this.detach.splice(0)) off();
    disposeTree([this.held.scene,this.frame.scene],[this.frame.material],this.host.view?.renderer.properties);
    this.frame.target.dispose(); this.held.dispose(); this.field.dispose(); this.steel.dispose();
  }
}
