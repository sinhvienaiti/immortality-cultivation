// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale4-arms.ts sha256 42d0fecfba0c (26/12/2026, approved r6).
import * as THREE from "three";
import { type Blow, soft } from "./gale4-plan";
import type { Works } from "./wind-cloud-palm-stage";

// Applied after the clip sampler, in world space, without moving the caster's root.
export class GaleArms {
  private readonly p=new THREE.Vector3();
  private readonly q=new THREE.Quaternion();
  private readonly inv=new THREE.Quaternion();
  private readonly axis=new THREE.Vector3();
  private readonly goal=new THREE.Vector3();
  private readonly identity=new THREE.Quaternion();
  private aim(bone:THREE.Object3D,child:THREE.Object3D,x:number,y:number,z:number,gain:number){
    this.axis.subVectors(child.getWorldPosition(this.axis),bone.getWorldPosition(this.p)).normalize();
    bone.parent!.getWorldQuaternion(this.inv).invert();
    this.goal.set(x,y,z).normalize().applyQuaternion(this.inv);
    this.q.setFromUnitVectors(this.axis.applyQuaternion(this.inv),this.goal).slerp(this.identity,1-gain);
    bone.quaternion.premultiply(this.q);
    bone.updateWorldMatrix(true,true);
  }
  update(actor:THREE.Object3D,w:Works,list:Blow[],f:number){
    const k=soft((f-51)/25)*(1-soft((f-170)/22));
    if(!k)return;
    for(const s of [-1,1]){
      const side=s>0?"r":"l", upper=actor.getObjectByName("upperarm_"+side),lower=actor.getObjectByName("lowerarm_"+side),hand=actor.getObjectByName("hand_"+side);
      if(!upper||!lower||!hand)continue;
      let push=0;
      for(const b of list.slice(0,10)){
        if(b.left!==(s<0))continue;
        const d=f-b.f0-b.g;
        push+=soft((d+9)/9)*(1-soft(d/10));
      }
      this.aim(upper,lower,s*(.78-.44*push),.28+.23*push,-.34-.65*push,k);
      this.aim(lower,hand,s*.18,1.-.93*push,-.07-.96*push,k);
      hand.getWorldPosition(this.p);
      w.flares.add(0,this.p,1.24+.66*push,(.28+.51*push)*k*w.gain);
      w.flares.add(1,this.p,.52+.24*push,push*.72*k*w.gain);
    }
  }
}
