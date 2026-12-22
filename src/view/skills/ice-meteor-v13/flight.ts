// Source: src/lab/ice-meteor-v9-flight.ts (xa195, owner-approved v13, sha256 26b21b38558a1a928f3c55f976cf73b78c85d2d288004820ba5904d15e64c883). Picture unchanged; `gain` may change (reduced motion).
import * as T from "three";
import { WinterArt, blue, ease, fade, mint, sat, snow, tau } from "./art";

export class Fall {
  readonly from=new T.Vector3();
  readonly to=new T.Vector3();
  readonly axis=new T.Quaternion();
  readonly vector=new T.Vector3();
  start=0; hit=0; size=1; seed=0; span=0;
  setup() {
    this.vector.subVectors(this.from,this.to); this.span=this.vector.length();
    this.axis.setFromUnitVectors(up,this.vector.normalize());
  }
  progress(t:number,heavy:boolean) {
    const u=sat((t-this.start)/(this.hit-this.start));
    return heavy ? .21*u+.79*u**3 : u*(.52+.48*u);
  }
}
const up=new T.Vector3(0,1,0);

/** Integrate optical density in each falling volume's local frame. Its back
 * follows the swept centreline. Art samples drive rolling density and colour. */
function volume(art:WinterArt,heavy:boolean) {
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
    uniforms:{cloud:{value:art.maps.smoke}, frost:{value:art.maps.frost}, powder:{value:art.maps.dust}},
    defines:heavy?{STORM:1,STEPS:23}:{STEPS:12},
    vertexShader:`
      attribute vec4 tone;
      varying vec4 data;
      varying vec3 start,ray;
      void main(){
        data=tone;
        vec3 dims=vec3(tone.x,tone.y,tone.x);
        start=(position+vec3(0.,.5,0.))*dims;
        vec4 world=modelMatrix*instanceMatrix*vec4(start,1.);
        ray=(world.xyz-cameraPosition)*mat3(modelMatrix*instanceMatrix);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      uniform sampler2D cloud, frost, powder;
      varying vec4 data;
      varying vec3 start,ray;
      void main(){
        vec3 dir=normalize(ray+vec3(.00001));
        vec3 halfBox=.5*vec3(data.x,data.y,data.x);
        vec3 exitDist=(halfBox-sign(dir)*(start-vec3(0.,halfBox.y,0.)))/max(abs(dir),vec3(.00001));
        float stride=max(0.,min(exitDist.x,min(exitDist.y,exitDist.z)))/float(STEPS);
        vec3 stepRay=dir*stride;
        vec3 point=start+.5*stepRay;
        vec3 light=vec3(0.);
        float density=0., time=data.z;
        for(int j=0;j<STEPS;j++){
          vec2 q=point.xz/data.x;
          float v=clamp(point.y/data.y,0.,1.);
          float a=time-5.*v;
          vec2 drift=vec2(sin(a),cos(1.41*a));
          q-=drift*(.014+.14*v*v);
          #ifdef STORM
            float twist=3.2*v-.62*time+2.3*length(q);
            float sn=sin(twist),cs=cos(twist);
            q=mat2(cs,sn,-sn,cs)*q;
            vec2 st=q*vec2(1.2,1.7)+vec2(.51+v*.31,.27+v*1.26-time*.15);
            float swirl=texture2D(cloud,st).a;
            vec3 vein=texture2D(frost,st*.72+vec2(.28*swirl,.11*time)).rgb;
            vec2 filament=q+vec2(.1*cos(10.*v-time),.068*sin(13.*v-time));
            float snow=texture2D(powder,st.yx+vein.r*.17).a;
            float eddy=texture2D(cloud,st*2.1+vec2(vein.r*.38,sin(time+v)*.4)).a;
            float d=length(filament*vec2(.78,1.22));
            float mass=1.-smoothstep(.047,.264+swirl*.17,d);
            float flow=mass*(.045+swirl*1.3+snow*.65+vein.r*.28+eddy*1.72);
            float weight=flow*(.24+flow*.73)*smoothstep(.0,.19+q.x*.17,v)*(1.-smoothstep(.31,1.,v));
            vec3 col=mix(vec3(.028,.066,.55),vec3(.06,.67,.92),smoothstep(.03,.63,flow));
            col+=vec3(.62,.52,.46)*smoothstep(.44,1.17,flow+snow*.27);
          #else
            vec2 st=vec2(.5+q.x*1.8+q.y,.6+v*2.-time*.44);
            float w=texture2D(cloud,st).a;
            float d=length(q+.15*v*drift.yx);
            float core=1.-smoothstep(.005,.092*(1.-v)+.01,d);
            float haze=1.-smoothstep(.0,.22+.15*w,d);
            float weight=(core*2.35+haze*(.46+w*1.86))*smoothstep(.0,.082,v)*(1.-smoothstep(.07,.96,v));
            vec3 col=mix(vec3(.073,.11,.94),vec3(.13,.64,1.),haze);
            col+=vec3(1.,.66,.31)*core*(1.-smoothstep(.035,.31,v));
          #endif
          float amount=weight*stride/data.x;
          light+=amount*col; density+=amount; point+=stepRay;
        }
        #ifdef STORM
          vec3 energy=light*vec3(1.98,2.38,3.56)/(1.+density*.67);
        #else
          vec3 energy=light*4.15;
        #endif
        gl_FragColor=vec4(min(vec3(.9),energy*data.w),1.);
      }`,
  });
}

export class Drift {
  private readonly stream;
  private readonly pose=new T.Object3D();
  private readonly q=new T.Quaternion();
  private readonly head=new T.Vector3();
  private readonly point=new T.Vector3();
  constructor(private readonly art:WinterArt, private readonly camera:T.Camera,
    private readonly heavy:boolean, public gain:number) {
    this.stream=art.batch("volume",14,new T.BoxGeometry(),volume(art,heavy),10);
  }

  travel(d:Fall,t:number,seal:boolean) {
    const u=d.progress(t,this.heavy||seal), after=t-d.hit;
    const h=this.head.lerpVectors(d.from,d.to,u);
    const wide=this.heavy||seal, k=d.size, power=ease((t-d.start)/.16)*fade(after,0,wide?.38:.14);
    const {art,camera,pose}=this;
    if(power<=0) return;
    const span=Math.min((wide?6:12)*k,d.span*u+(wide?3:1)*k);
    if(!seal) {
      pose.position.copy(h); pose.quaternion.copy(d.axis);
      this.stream.put(pose,k*(wide?4.1:2.05),span,t*(wide?2.3:4.8)+d.seed,power);
    }
    const count=Math.ceil((wide?98:27)*this.gain);
    for(let j=0;j<count;j++) {
      const l=(j*.618034+d.seed+t*(wide?.32:.84))%1;
      const f=.045+.94*l;
      const a=j*2.4+d.seed+.34*t+.65*Math.sin(f*6+t*3+j);
      const offset=(seal?1.22:this.heavy?.56:.2)+.28*Math.sin(42*j+2.6*f);
      const width=k*(Math.abs(offset)+f*(wide?.44:.63));
      const pos=this.point.set(Math.sin(a)*width,span*f*(seal?.48:1),Math.cos(a)*width);
      if(!seal) pos.applyQuaternion(d.axis);
      pos.add(h);
      const alpha=power*ease(l/.16)*fade(l,.57,1);
      const s=(wide?.279:.196)*(1.28+Math.sin(j*5+t*7));
      art.glint.stamp(pos.x,pos.y,pos.z,s,s,j,snow,alpha*.88,camera);
      if(j%5===0) {
        const m=k*(wide?1.47:1.8);
        art.mist.stamp(pos.x,pos.y,pos.z,m,m,a,0x74b4ff,alpha*.19*this.gain,camera,5+l*36);
        art.fleck.stamp(pos.x,pos.y,pos.z,m*1.2,m,a,mint,.27*alpha,camera);
      }
      if(j%3===0) {
        this.q.copy(d.axis); pose.quaternion.copy(this.q); pose.rotateY(a);pose.rotateZ(.15+.16*Math.sin(j+f*4));
        art.wind.stamp(pos.x,pos.y,pos.z,k*(wide?.59:.91),span*(.22+.36*l),0,mint,alpha*(this.heavy?.26:.32),pose.quaternion);
      }
    }
    const patch=(wide?13:4.4)*(.8+.66*u)*(wide?1:k);
    art.shade.stamp(h.x,.032,h.z,patch*1.4,patch,0,0x081342,1,undefined,.49*power);
    art.floor.stamp(h.x,.073,h.z,patch,patch*.9,0,blue,(.061+.32*u)*power);
    if(this.heavy) for(let i=0;i<15;i++){
      const a=i*2.4+d.seed, radius=(.55+u*6.4)*(.24+.86*((i*.618)%1));
      const x=d.to.x+radius*Math.sin(a), z=d.to.z+radius*Math.cos(a);
      art.mist.stamp(x,.55,z,6.5,3.5,.09*Math.sin(a),0x84daff,.78*power*this.gain*ease(u*2),camera,8+u*30);
    }
  }
}
