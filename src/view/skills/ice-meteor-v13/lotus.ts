// Source: src/lab/ice-meteor-v13-lotus.ts (xa195, owner-approved v13, sha256 1239a3d93604c9066dc5a63fc60f6306e382723f70232868189b0200c19f3d78). Picture unchanged; `gain` may change (reduced motion).
import * as T from "three";
import { WinterArt, blue, ease, fade, mint, out, sat, snow, tau, vertex } from "./art";
import { Fall } from "./flight";
import type { LotusLight } from "./lotus-light";

// C's closed fluted petals, without the old pedestal.
export function petalShape(n=36,m=32) {
  const xyz:number[]=[], uv:number[]=[], faces:number[]=[];
  for(let i=0;i<=n;i++) {
    const u=i/n;
    for(let j=0;j<=m;j++) {
      const b=j*tau/m, c=Math.cos(b), s=Math.sin(b);
      const swell=Math.pow(Math.max(0,Math.sin(Math.PI*u)),.69)*(.74+.37*u);
      const x=c*swell*.256;
      const y=.05*u+.28*u*u*u+swell*(.032*s+.12*c*c+.041*Math.exp(-Math.abs(c)*9));
      xyz.push(x,y,u+.065*swell*c*c); uv.push(u,c*.5+.5);
      if(i<n&&j<m) {
        const k=i*(m+1)+j;
        faces.push(k,k+1,k+m+1,k+1,k+m+2,k+m+1);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2)); g.setIndex(faces); g.computeVertexNormals();
  return g;
}

function enamel(art:WinterArt) {
  const mat=new T.ShaderMaterial({
    uniforms:{arc:{value:art.maps.arcs},vein:{value:art.maps.vein},ice:{value:art.maps.frost}},
    transparent:true,side:T.DoubleSide,depthWrite:true,
    vertexShader:vertex.replace("void main()", "varying vec3 N; void main()").replace("vTone=tone;",`
      N=normalMatrix*mat3(instanceMatrix)*normal;
      vTone=tone;`),
    fragmentShader:`
      uniform sampler2D arc,vein,ice;
      varying vec2 vUv; varying vec4 vTone; varying vec3 N;
      void main(){
        float u=vUv.x,v=vUv.y,t=vTone.x;
        vec3 n=normalize(N+vec3(.00001));
        float facing=abs(n.z);
        float edge=1.-facing;
        float spec=pow(max(.0001,abs(dot(n,vec3(.39,.58,.715)))),12.);
        float flare=.5+.5*cos(6.283*u-t+vTone.z);
        vec3 base=vec3(.008,.026,.093);
        vec3 pearl=vec3(.84,.86,.9),azure=vec3(.06,.53,.88);
        vec3 col;
        vec3 grain=texture2D(ice,vec2(.64*u+.08*vTone.z,.38*v+.06*t)).rgb;
        float inlay=texture2D(vein,vec2(.5+.17*(v-.5)*sin(3.14159*u),.5+u*.445)).b;
        float lip=smoothstep(.928,.998,abs(2.*v-1.));
        float ridge=1.-smoothstep(.002,.034,abs(v-.5));
        float light=clamp(.36*u+grain.r*.57+edge*.31+.14*flare,0.,1.);
        col=mix(base,vec3(.009,.17,.49),light*light);
        col+=azure*(.29*grain.r+.34*inlay+.17*edge*edge);
        col+=pearl*(spec*.51+.34*ridge+.27*inlay*flare+lip*.73);
        col+=vec3(.39,.25,.04)*lip;
        col+=vec3(.48,.32,.11)*ridge*flare*flare;
        col*=.71+.29*smoothstep(.02,.51,u);
        col+=vec3(.19,.39,.63)*grain.r*grain.r;
        col+=mix(azure,pearl,flare)*texture2D(arc,vec2(.5)+vec2(v-.5,u-.5)*.84).b*.28;
        if(vTone.w>0. && grain.r+u*.3<vTone.w) discard;
        if(vTone.y<.015) discard;
        gl_FragColor=vec4(min(vec3(.9),col),vTone.y);
      }`,
  });
  mat.forceSinglePass=true;
  return mat;
}

/** The cast samples the same transform as the visible petals, including hover
 * and tilt. The cold wake samples it at the time each wisp left the flower. */
export class Lotus {
  private readonly petals;
  private readonly fog;
  private readonly pose=new T.Object3D();
  private readonly pivot=new T.Object3D();
  private readonly point=new T.Vector3();
  private readonly path=new Fall();
  private readonly tips=Array.from({length:10},()=>new T.Vector3());
  private readonly delta=new T.Vector3();
  private readonly delay:number;
  private readonly lean:number;
  constructor(private readonly art:WinterArt,private readonly camera:T.Camera,public gain:number,
    private readonly index:number,x:number,y:number,z:number,
    /** v14's light; null draws v13. */
    private readonly light:LotusLight|null=null) {
    this.path.from.set(x,y,z);
    this.delay=index*7/60;
    this.lean=Math.sign(x);
    this.petals=art.batch("lotus"+index,224,petalShape(),light?.material(index,enamel(art))??enamel(art),9);
    // Isolate B's blended Blender frames from rain mist for coverage checks.
    const template=art.mist.mesh.material;
    const mat=new T.ShaderMaterial({
      uniforms:{...template.uniforms}, defines:{...template.defines},
      transparent:true,depthWrite:false,toneMapped:false,blending:template.blending,
      vertexShader:template.vertexShader, fragmentShader:template.fragmentShader,
    });
    // B's drifting smoke texture breaks the edges of the simulation.
    mat.uniforms.cloud={value:art.maps.smoke};
    mat.fragmentShader="uniform sampler2D cloud;\n"+mat.fragmentShader.replace(
      "vec2 pad=clamp(uv,.008,.992);", `
        vec2 st=uv+vec2(.31,-.15)*frame*.09;
        float eddy=texture2D(cloud,2.1*st).a;
        vec2 pad=clamp(uv+${light?".034":".092"}*vec2(eddy,texture2D(cloud,st.yx).a),.008,.992);`);
    this.fog=art.batch("breath"+index,48,new T.PlaneGeometry(),mat,10);
  }

  private launch=0;
  prepare(contact:Fall,launch:number) {
    this.launch=launch;
    const d=this.path;
    d.start=contact.start; d.hit=contact.hit;
    d.to.copy(contact.to); d.seed=contact.seed+this.delay*13;
    d.setup();
  }

  private frame(d:Fall,t:number) {
    const b=this.pivot;
    const u=sat((t-d.start)/(d.hit-d.start)), fall=.32*u*u+.68*u**7;
    b.position.lerpVectors(d.from,d.to,fall);
    b.position.y+=(.96+.21*Math.sin(t*3+d.seed)+.69*ease((t-d.start+.31)/.34))*(1-fall);
    b.scale.setScalar(.81*.735*(1-.15*fall));
    b.rotation.set(-.29*(1-fall),.08*Math.sin(t+d.seed),-.09*this.lean*(1-fall));
    this.light?.float(b,this.index,t,fall,d.seed,this.opening(t));
    b.updateMatrix();
    return b;
  }

  get seed() { return this.path.seed; }
  opening(t:number) { return out((t-this.delay-.04)/.71); }
  /** The flower's frame at a moment of the cast. */
  where(t:number) { return this.frame(this.path,t); }

  private petal(t:number,seed:number,i:number,j:number) {
    const p=this.pose,b=this.pivot;
    const h=tau*i/(10-j*2)+j*.34+seed+t*.34;
    const bud=out((t-this.delay-.10-.11*j-.10*Math.sin(2*h+seed))/.69);
    const length=b.scale.x*(7.45-1.56*j)*bud*(1+.039*Math.sin(i*23+seed));
    p.position.set(.42*Math.sin(h),-.22+j*.26,.42*Math.cos(h)).applyMatrix4(b.matrix);
    p.quaternion.copy(b.quaternion);
    p.rotateY(h); p.rotateX(-.08-j*.31-(1-bud)*.47+.06*Math.sin(i*7+t));
    p.rotateZ(.1*Math.cos(i+j+t*.8));
    p.scale.set(length*(.96+.16*j),length,length);
    return h;
  }

  /** Sets the strike's start on the outer tip that faces it; returns that petal, 0–9. */
  source(meteor:Fall) {
    const d=this.path,t=meteor.start;
    const b=this.frame(d,t);
    // Pick an actual outer tip in world space. The inward bias keeps the
    // far corner shots from running along the outside of the formation.
    const dx=meteor.to.x-b.position.x-.32*d.from.x;
    const dz=meteor.to.z-b.position.z+.32*(d.to.z-d.from.z);
    let best=-Infinity, pick=0;
    for(let i=0;i<10;i++) {
      this.petal(t,d.seed,i,0);
      const p=this.pose;
      const tip=this.point.set(0,.33*p.scale.y,p.scale.z).applyQuaternion(p.quaternion).add(p.position);
      const score=dx*tip.x+dz*tip.z;
      if(score>best) {best=score;pick=i;meteor.from.copy(tip);}
    }
    return pick;
  }

  draw(t:number) {
    const d=this.path;
    const age=t-d.hit, seed=d.seed, {art,camera,pose:p}=this;
    const a=ease((t-this.delay-.04)/.39)*fade(age,.14,.54);
    if(age>=0 && age<1) this.fragments(d,age);
    if(a<=.001) return;
    const b=this.frame(d,t), u=sat((t-d.start)/(d.hit-d.start));
    const open=out((t-this.delay-.04)/.71);
    const light=(6+7*u*u)*open;
    // v14's petals read a tier; the burst keeps v13's enamel.
    const tier=this.light?16:0;
    if(!this.light) art.floor.stamp(b.position.x,.067,b.position.z,light,light*.9,0,blue,(.18+.21*u*u)*a*fade(age,0,.24));
    if(t>=this.launch && t-this.launch<.22) {
      const flash=fade(t-this.launch,0,.22)*this.gain;
      const size=this.gain<1?4.8:6;
      art.flare.stamp(b.position.x,b.position.y,b.position.z,size,size*.62,0,snow,flash,camera);
    }
    for(let j=0;j<3;j++) for(let i=0;i<10-j*2;i++) {
      const h=this.petal(t,seed,i,j), length=p.scale.z;
      if(length<.04) continue;
      const f=.5+.5*Math.cos(h*3+seed+i);
      const split=sat((age-j*.024)/(.31+.2*f));
      // Keep each root and tip continuous across contact. Peel the flutes
      // apart, then erode them on the grain before the fragments settle.
      const dist=out(split)*(6.7+11.2*f);
      p.position.x+=dist*(.76*Math.sin(h)-.48*d.vector.x);
      p.position.z+=dist*(.76*Math.cos(h)-.48*d.vector.z);
      p.position.y+=split*(1-split)*(6+11*f);
      p.rotateX(split*(1.2+f)); p.rotateZ(split*2*Math.sin(i*7));
      p.scale.multiplyScalar(1-.52*out(split));
      this.petals.put(p,t*1.67,a*.98,i+j*1.2+j*tier,1.24*ease(split*.88));
      const tip=this.point.set(0,.33*p.scale.y,p.scale.z).applyQuaternion(p.quaternion).add(p.position);
      if(!j) this.tips[i]!.copy(tip);
      const glint=(.5+.5*Math.cos(i*2.4-t*4.1+j))*(1-split);
      art.glint.stamp(tip.x,tip.y,tip.z,.33+.59*glint,.33+.59*glint,h,snow,a*glint,camera);
      art.glow.stamp(tip.x,tip.y,tip.z,1.48,1.48,h,mint,a*.14*glint,camera);
    }
    // Folded stamens and short downward sepals close the central opening.
    for(let i=0;i<13;i++) {
      const h=seed+i*2.4+t*.34, top=i<8;
      const len=b.scale.x*(top?1.98:1.62)*open*(1+.19*Math.sin(i*17));
      p.position.copy(b.position); p.position.y-=.108;
      p.quaternion.copy(b.quaternion); p.rotateY(h); p.rotateX(top?-1.03+.19*Math.sin(i):1.43);
      p.scale.set(len*1.22,len,len);
      this.petals.put(p,t*1.67,a,i+4*tier,1.46*ease(age/.22));
    }
    // Close the seams between the three offset tiers with a tight inner bud.
    for(let i=0;i<6;i++) {
      p.position.set(0,-.52*open,0).applyMatrix4(b.matrix);
      p.quaternion.copy(b.quaternion); p.rotateY(i*tau/6+t*.34); p.rotateX(-.54);
      const len=b.scale.x*open*1.12;
      p.scale.set(1.86*len,len,len);
      this.petals.put(p,t*1.67,a,i+3*tier,1.46*ease(age/.18));
    }
    art.glow.stamp(b.position.x,b.position.y+.48,b.position.z,2.2,1.75,0,mint,.32*a,camera);
    // Trail only the outer facets, with a short history of their actual
    // motion. Dimming before contact keeps the four wakes out of the core.
    if(u>0 && age<.08) {
      const power=.28*u*u*fade(age,-.08,.05)*this.gain;
      for(let step=1;step<=5;step++) {
        const past=t-step*.024;
        this.frame(d,past);
        for(let i=0;i<10;i++) {
          this.petal(past,seed,i,0);
          const tip=this.point.set(0,.33*p.scale.y,p.scale.z).applyQuaternion(p.quaternion).add(p.position);
          const last=this.tips[i]!;
          const v=this.delta.subVectors(last,tip);
          const span=v.length();
          // Follow the projected tangent, but keep the light attached to
          // the true 3D midpoint, so the flower still occludes its wake.
          v.transformDirection(camera.matrixWorldInverse);
          const angle=Math.atan2(v.y,v.x);
          art.glow.stamp((tip.x+last.x)*.5,(tip.y+last.y)*.5,(tip.z+last.z)*.5,
            .8+3.9*span*Math.hypot(v.x,v.y),.85,angle,this.light?0x3f9dff:mint,power*(1-step/6)*(.72+.28*Math.sin(i*7+seed)),camera);
          last.copy(tip);
        }
      }
    }
    this.breath(d,t,a,open,u);
  }

  private fragments(d:Fall,t:number) {
    const p=this.pose;
    for(let i=0;i<42*this.gain;i++){
      const f=(i*.75488+d.seed)%1, h=d.seed+2.4*i;
      const u=sat(t/(.48+.48*f)), r=(1.75+13*u)*(1+.39*Math.sin(14*i));
      const len=(.34+f*1.06)*ease(t/.08)*fade(u,.52,1);
      if(len<.01) continue;
      // Flatten the far side of the spray so the tips stay inside the
      // top edge of the 55-degree play camera at the apex.
      const dz=Math.cos(h), far=Math.max(0,-dz);
      p.position.set(d.to.x+r*Math.sin(h),.6+u*(1-u)*(14+23*f)*(1-.25*far),
        d.to.z+r*dz*(1-.2*far));
      p.rotation.set(i+7*u,h,u*11);
      p.scale.set(len*.72,len*.62,len);
      this.petals.put(p,t*2,1,i%8+(this.light?80:0),.19+u*.36);
    }
  }

  private breath(d:Fall,t:number,a:number,open:number,u:number) {
    const {art,camera,gain}=this;
    // Keep the wisp positions stable in reduced motion, soften opacity
    // and thin out the snow instead.
    const n=32+Math.ceil(84*gain);
    for(let i=0;i<n;i++){
      const fog=i<32;
      const phase=(t*(fog?.76:.91)+i*.618034+d.seed)%1;
      const delay=phase*(.22+.13*u);
      const b=this.frame(d,Math.max(0,t-delay));
      const h=d.seed+i*2.4+.34*t+phase*.43;
      const bank=.62+.38*Math.sin(2*h+.79*t);
      const r=open*(fog?6.8+phase*2.9+Math.sin(i*7):3.8+3.42*Math.sin(i*71));
      const y=fog?1.1+1.52*Math.sin(i*3.9)+phase*1.52:1.52-6*phase;
      const pos=this.point.set(Math.sin(h)*r,y*open,Math.cos(h)*r).applyMatrix4(b.matrix);
      const strength=a*ease(phase/.2)*fade(phase,.48,1);
      if(fog) {
        const w=open*b.scale.x*(5.35+1.17*Math.sin(i)+phase*2.4)*(this.light?1.75:1);
        this.fog.stamp(pos.x,pos.y,pos.z,w,w*(.61+u*.4),h*.23,this.light?0x7cc0ff:0xd5f3ff,(this.light?.42:.76)*strength*bank*gain*fade(t-d.hit,-.15,.02),camera,4+36*phase);
      } else {
        const w=.19+.13*Math.cos(i+t*6);
        art.glint.stamp(pos.x,pos.y,pos.z,w,w,h,mint,strength*.88,camera);
      }
    }
  }

  // Tiny low clusters crystallise behind the pressure front. Their angular
  // spread, size and growth lag differ from the airborne blossom.
  ground(d:Fall,age:number,cool:number) {
    const p=this.pose;
    for(let j=0;j<16;j++) {
      const turn=Math.sin(j*7.3+d.seed);
      const h=j*2.4+d.seed+.25*turn,r=3+10*((j*.75488+.2)%1);
      const x=d.to.x+r*Math.sin(h),z=d.to.z+r*Math.cos(h)*.6;
      const grow=ease((age-.17-r*.039)/.45);
      if(!grow||z>-2.4) continue;
      for(let i=0;i<6+j%5;i++) {
        const a=h+i*2.4+turn, len=grow*(1+.55*Math.sin(j*3.7)+.23*Math.sin(i*9+j));
        p.position.set(x,.065,z); p.rotation.set(0,a,0); p.rotateX(-.19-.44*(i%3)+.17*turn);
        p.scale.set(1.32*len,len,len);
        this.petals.put(p,age*1.6,cool*.92,i+1+(this.light?80:0),1.26*(1-cool));
      }
    }
  }
}
