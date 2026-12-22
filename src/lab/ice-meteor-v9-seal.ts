import * as T from "three";
import { WinterArt, blue, ease, fade, mint, out, snow, tau, vertex } from "./ice-meteor-v9-art";

/** Arc length along the engraving, then across its bevel. The lotus uses a
 * closed, fluted cross section instead of a transparent leaf on a quad. */
function relief(petal:boolean) {
  const xyz:number[]=[], uv:number[]=[], faces:number[]=[];
  const n=petal?36:144, m=petal?32:12;
  for(let i=0;i<=n;i++) {
    const u=i/n, a=tau*u;
    for(let j=0;j<=m;j++) {
      const b=j*tau/m, c=Math.cos(b), s=Math.sin(b);
      if(petal) {
        const swell=Math.pow(Math.max(0,Math.sin(Math.PI*u)),.69)*(.74+.37*u);
        const x=c*swell*.256;
        const y=.05*u+.28*u*u*u+swell*(.032*s+.12*c*c+.041*Math.exp(-Math.abs(c)*9));
        xyz.push(x,y,u+.065*swell*c*c); uv.push(u,c*.5+.5);
      } else {
        const r=.895+.105*Math.sign(c)*Math.pow(Math.abs(c),.42);
        xyz.push(r*Math.sin(a),.056*Math.sign(s)*Math.pow(Math.abs(s),.43),r*Math.cos(a));
        uv.push(u,j/m);
      }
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

function enamel(art:WinterArt,petal:boolean) {
  const mat=new T.ShaderMaterial({
    uniforms:{arc:{value:art.maps.arcs},vein:{value:art.maps.vein},ice:{value:art.maps.frost}},
    defines:petal?{LOTUS:1}:{},transparent:true,side:T.DoubleSide,depthWrite:true,
    vertexShader:vertex.replace("void main()", "varying vec3 N; varying vec3 P; void main()").replace("vTone=tone;",`
      P=position;
      N=normalMatrix*mat3(instanceMatrix)*normal;
      vTone=tone;`),
    fragmentShader:`
      uniform sampler2D arc,vein,ice;
      varying vec2 vUv; varying vec4 vTone; varying vec3 N,P;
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
        #ifdef LOTUS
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
        #else
          float l=length(P.xz);
          vec2 r=P.xz/max(.01,l);
          vec3 mark=texture2D(arc,.5+r*(.327+.099*(l-.79)/.21)).rgb;
          float glyph=texture2D(arc,vec2(.5)+r*(.34+.098*(1.-abs(P.y)/.056))).b;
          float rim=smoothstep(.978,.997,l)+1.-smoothstep(.79,.81,l);
          float bevel=smoothstep(.025,.054,abs(P.y));
          float flick=pow(max(.0001,flare),8.);
          col=base+azure*(.035+.19*spec+.041*bevel+.08*glyph);
          col+=mix(azure,pearl,flare)*mark.b*(.86+.56*flick);
          vec3 frost=texture2D(ice,vec2(u*5.+vTone.z,v*.54+t*.043)).rgb;
          col+=mix(azure,pearl,vTone.w)*frost.b*frost.b*(.18+.45*flare);
          col+=mix(vec3(.17,.42,.56),vec3(.85,.72,.41),vTone.w)*rim*(.039+.35*bevel+.19*flick);
        #endif
        if(vTone.y<.015) discard;
        gl_FragColor=vec4(min(vec3(.9),col),vTone.y);
      }`,
  });
  mat.forceSinglePass=true;
  return mat;
}

export class SkySeal {
  private readonly bands;
  private readonly petals;
  private readonly pose=new T.Object3D();
  private readonly pivot=new T.Object3D();
  private readonly point=new T.Vector3();
  constructor(private readonly art:WinterArt,private readonly camera:T.Camera) {
    this.bands=art.batch("arch",5,relief(false),enamel(art,false),8);
    this.petals=art.batch("lotus",40,relief(true),enamel(art,true),9);
  }

  draw(t:number,mode:string,x:number,y:number,z:number,seed:number,gain:number,collapse:number) {
    const rain=mode==="v9a", lotus=mode==="v9c";
    const open=out((t-.08)/.94), a=ease((t-.08)/.5)*gain;
    if(a<=.001) return;
    const b=this.pivot, p=this.pose;
    b.position.set(x,y,z);
    b.rotation.set(lotus?-.23*(1-collapse):rain?-.39:-.48,.08*Math.sin(t),rain?.28:.09*(1-collapse));
    b.updateMatrix();
    const radius=rain?5.45:lotus?6.65:6.05;
    for(let j=0;j<3;j++) {
      const r=radius*(1-.23*j)*out((t-.08-.115*j)/.72);
      if(r<.01) continue;
      const spin=(j%2?-1:1)*(.44*t+.16*j*t+seed);
      p.position.set(0,(lotus?j-2:j-1)*(lotus?.41:1.52)*open,0).applyMatrix4(b.matrix);
      p.quaternion.copy(b.quaternion); p.rotateY(spin);
      if(!lotus) p.rotateX((j-1)*.11);
      p.scale.set(r,r*(lotus?.69:1.04),r);
      this.bands.put(p,t*2,a*(lotus?.77:.94),j,j===1?1:.13);
      for(let k=0;k<8;k++) {
        const h=spin+tau*k/8;
        const pos=this.point.set(Math.sin(h)*r,(lotus?j-2:j-1)*(lotus?.41:1.52)*open+.16,Math.cos(h)*r).applyMatrix4(b.matrix);
        const spark=.5+.5*Math.cos(k*13+j+t*5);
        this.art.glint.stamp(pos.x,pos.y,pos.z,.48+spark,.48+spark,h,mint,a*spark,this.camera);
      }
    }
    if(lotus) {
      for(let j=0;j<3;j++) for(let i=0;i<10-j*2;i++){
        const h=tau*i/(10-j*2)+j*.34+seed+t*.34;
        const bud=out((t-.14-.17*j-.18*Math.sin(2*h+seed))/.94);
        const length=(7.45-1.56*j)*bud*(1+.039*Math.sin(i*23+seed));
        if(length<.04) continue;
        p.position.set(.42*Math.sin(h),-.22+j*.26,.42*Math.cos(h)).applyMatrix4(b.matrix);
        p.quaternion.copy(b.quaternion);
        p.rotateY(h); p.rotateX(-.08-j*.31-(1-bud)*.47+.06*Math.sin(i*7+t));
        p.rotateZ(.1*Math.cos(i+j+t*.8));
        p.scale.set(length*(.96+.16*j),length*(1-collapse*.68),length);
        const fracture=collapse*(1.13+.16*j+.15*Math.cos(h*3+seed));
        this.petals.put(p,t*1.67,a*.98,i+j*1.2,fracture);
        const tip=this.point.set(0,.33*length,length).applyQuaternion(p.quaternion).add(p.position);
        const glint=(.5+.5*Math.cos(i*2.4-t*4.1+j))*(1-collapse);
        this.art.glint.stamp(tip.x,tip.y,tip.z,.54+glint,.54+glint,h,snow,a*glint,this.camera);
        this.art.glow.stamp(tip.x,tip.y,tip.z,2.3,2.3,h,mint,a*.19*glint,this.camera);
      }
    }
    const s=open*radius;
    this.art.glow.stamp(x,y+.1,z,3.4*s,2.55*s,0,blue,a*.24,this.camera);
    this.art.fleck.stamp(x,y+.45,z,2.65*s,1.74*s,.24*t,snow,a*.56,this.camera);
  }
}
