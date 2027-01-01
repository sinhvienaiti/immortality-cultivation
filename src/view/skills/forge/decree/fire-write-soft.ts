import * as THREE from "three";
import { SoftFire } from "../sea/fire-sea-soft";
import { folds, SplitVolume } from "../split-volume";
import { field, WriteFire } from "./fire-write-fire";

const detail = folds(field, "local-(cameraPosition-mid)", /* glsl */ `
      written=all(equal(wall,vec4(0.))) && all(greaterThan(run,LONG+4.));
      fall=max(.2,-dir.y);
      vec4 nearFire=vec4(0.);
      for(int k=0;k<4;k++){
        vec3 p=cameraPosition+dir*(first+(float(k)-1.)*stepSize), rgb;
        if(any(greaterThan(abs(p-mid),halfBox))) continue;
        float s=body(p,rgb);
        if(s<0.) nearFire+=vec4(rgb,1.)*((1.-nearFire.a)*(1.-exp(2.*s*stepSize)));
      }`, "(surface-.8)");

export class DecreeFire extends SoftFire {
  readonly fire: WriteFire;
  readonly apart = [this.scene];
  private readonly volume?: SplitVolume;

  constructor(parent: THREE.Object3D, eye: THREE.Camera, order: number, split = true) {
    super(parent, eye, order);
    this.fire = new WriteFire(this.scene);
    if (split) this.volume = new SplitVolume(this.scene, this.fire.mesh, detail);
  }

  override dispose() {
    super.dispose();
    this.volume?.dispose();
  }
}
