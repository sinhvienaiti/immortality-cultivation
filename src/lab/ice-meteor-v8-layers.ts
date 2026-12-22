/** Lab xa189. The three sky pools own the carved rims. Their maps, the
 * Blender atlases and the flight instance buffer still belong to v6. */
import * as THREE from "three";
import { smooth01 } from "../view/skills/fxkit";
import { loadLayers as loadV6 } from "./ice-meteor-v6-layers";

const tilt = -.55, centreZ = -2.7, spacing = 1.75;
const radii = [7.55, 5.45, 2.85], depths = [.98, .86, .68];

const blue = [.07,.39,.9] as const, silver = [.66,.81,.9] as const;
export const ceiling = (t:number) => 16.0 + 3.1*smooth01((t-.28)/.85);

// World coordinates on the continuous middle track after opening.
// The rear edge supplies distant targets so their descent stays visible.
export function aperture(x:number,z:number,t:number) {
  const localZ = (z < -5 ? -1 : 1)*Math.sqrt(radii[1]!**2-x*x);
  return {y:ceiling(t)-Math.sin(tilt)*localZ, sz:centreZ+Math.cos(tilt)*localZ};
}

function rimGeometry(level:number) {
  const radius=radii[level]!, half=depths[level]!*.5;
  const width=[.68,.54,.41][level]!;
  const pos:number[]=[], uv:number[]=[], finish:number[]=[], indices:number[]=[];
  // Radius, height, silver inlay, transverse coordinate of the engraved band.
  const profile=[
    [-1,-.72,.55,0],[-.82,-1,1,0],[.81,-1,.4,1],[1,-.7,.92,1],
    [1,-.52,.65,0],[.94,-.40,.06,.06],[.94,.40,.03,.94],[1,.52,.54,1],
    [1,.74,.98,1],[.82,1,.7,1],[.7,.93,.1,.96],[-.7,.93,.14,.04],
    [-.82,1,.86,0],[-1,.72,.49,0],[-1,-.72,.05,1],
  ];
  function sweep(a0:number,arc:number,steps:number,petal:boolean) {
    const first=pos.length/3;
    for(let j=0;j<=steps;j++) {
      const u=j/steps, a=a0+u*arc, crest=Math.sin(Math.PI*u);
      for(let k=0;k<profile.length;k++) {
        const [x,y,edge,v]=profile[k] as [number,number,number,number];
        const r=petal ? radius+width*.74+crest*(.86+.76*x)*(level===2?.8:.75) : radius+width*x;
        const lift=petal ? half*.42*y+crest*crest*(.4+.34*x) : half*y;
        pos.push(r*Math.cos(a),lift,r*Math.sin(a));
        uv.push(petal?u:a,v);
        finish.push(edge,petal?2:k>=4&&k<=7?1:0);
        if(j&&k){
          const i=first+j*profile.length+k, prev=i-profile.length;
          indices.push(prev-1,i,i-1,prev-1,prev,i);
        }
      }
    }
  }
  sweep(0,Math.PI*2,192,false);
  if(level!==1) for(let i=0;i<8;i++) sweep(i*Math.PI/4+.03,.72,24,true);
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute("finish",new THREE.Float32BufferAttribute(finish,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

const rimVertex = `
  attribute vec4 controls;
  attribute vec2 finish;
  varying vec3 world, N;
  varying vec2 st, relief;
  varying vec4 info;
  void main(){
    st=uv; relief=finish; info=controls;
    vec4 p=instanceMatrix*vec4(position,1.);
    world=p.xyz;
    N=mat3(instanceMatrix)*normal;
    gl_Position=projectionMatrix*modelViewMatrix*p;
  }`;
const rimFragment = `
  uniform sampler2D arcs, hexes, lotus, grain;
  uniform vec4 pulses[3];
  varying vec3 world, N;
  varying vec2 st, relief;
  varying vec4 info;
  void main(){
    vec3 n=normalize(N+vec3(1.e-5));
    vec3 view=normalize(cameraPosition-world+vec3(1.e-5));
    if(dot(n,view)<0.) n=-n;
    float a=st.x, v=st.y;
    vec2 ray=vec2(cos(a),sin(a));
    // The painted outer and inner inscriptions occupy different radii.
    float marks=texture2D(arcs,.5+ray*mix(.35,.41,v),-.8).r;
    float inner=texture2D(arcs,.5+ray*mix(.257,.304,v),-.9).r;
    vec2 octant=vec2(cos(mod(a+.393,.785398)-.393),sin(mod(a+.393,.785398)-.393));
    float seal=texture2D(hexes,.5+octant*mix(.274,.361,v),-.5).r;
    float ink=mix(marks,inner,step(.5,info.x));
    if(info.x>1.5) ink=seal;
    if(relief.y>.5) ink=marks;
    if(relief.y<1.5) ink*=smoothstep(.0,.125,v)*(1.-smoothstep(.88,1.,v));
    if(relief.y>1.5) ink=texture2D(lotus,vec2(.54+.41*v,.5+(st.x-.5)*.34),-.4).r;
    float sheen=texture2D(grain,world.xz*.049+.5).g;
    float sun=max(0.,dot(n,vec3(-.45,.72,.52)));
    float spec=dot(n,normalize(view+vec3(-.45,.72,.52)+vec3(1.e-5)));
    float rim=1.-clamp(dot(view,n),0.,1.);
    float flare=0.;
    for(int j=0;j<3;j++){
      float age=pulses[j].w;
      float d=distance(world,pulses[j].xyz);
      flare+= (1.-smoothstep(.15,1.55,abs(d-age*18.)))*(1.-smoothstep(.01,.43,age));
    }
    float gleam=.6+.4*sin(a*3.+info.y*2.+info.x);
    vec3 bed=mix(vec3(.006,.017,.065),vec3(.018,.061,.118),sun*.71+sheen*.29);
    vec3 silver=vec3(.32,.62,.82);
    vec3 col=bed+silver*(.1*rim+pow(max(.0001,spec),28.)*.77);
    col+=relief.x*silver*(.09+.26*sun+.13*gleam);
    col+=vec3(.8,.83,.71)*smoothstep(.023,.65,ink)*(.62+.36*gleam);
    col+=vec3(.23,.68,.9)*flare*info.z;
    gl_FragColor=vec4(min(vec3(.9),col),info.w*(.65+.29*max(ink,relief.x)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

type Port = {port:number; y:number; sz:number; start:number};
export function drawCrown(l:ReturnType<typeof loadLayers>,t:number,gain:number,rain:Port[]) {
  const open=smooth01((t-.21)/.78), fade=1-smooth01((t-4.49)/.52);
  if(open*fade<=0) return;
  const y=ceiling(t), base=l.base;
  let count=0;
  for(const p of rain) {
    const age=t-p.start;
    if(age>=0&&age<.43&&count<3) l.pulses[count++]!.set(p.port,p.y,p.sz,age);
  }
  while(count<3) l.pulses[count++]!.w=1;
  for(let i=0;i<3;i++) {
    const expand=smooth01((t-.18-(2-i)*.08)/.71);
    const opacity=expand*fade*(1-.24*smooth01((t-1.15)/.34));
    if(opacity<.001) continue;
    const turn=(i===1?-.52:.35+i*.17)*(t+1.46*expand)*gain;
    const lift=(i-1)*spacing*open;
    const m=l.pose;
    m.position.set(0,y+lift*Math.cos(tilt),centreZ+lift*Math.sin(tilt));

    m.rotation.set(tilt,turn,0,"XYZ");
    m.scale.setScalar(.17+.83*expand);
    m.updateMatrix();
    const layer=l.sky[i]!;

    layer.put(m.matrix,i,t,gain,opacity);
    for(let j=0;j<8;j++) {
      const a=j*Math.PI/4-turn, r=radii[i]!*m.scale.x, z=r*Math.sin(a);
      const px=r*Math.cos(a), py=m.position.y-z*Math.sin(tilt), pz=m.position.z+z*Math.cos(tilt);
      const pulse=.13+.87*Math.sin(4*t+2.4*j+i)**8;
      const size=.52+1.26*pulse;
      base.star.put(false,px,py+.53,pz,size,size,a,silver,pulse*opacity*gain);
      base.light.put(false,px,py+.32,pz,3,3,a,blue,opacity*(.29+.32*pulse)*gain);
      for(let k=0;k<Math.round(3*gain);k++) {
        const u=(.34*k+j*.618+t*(.47+i*.14))%1, phase=a+u*.16;
        const radius=r+u*.72, size=.26+.13*k, depth=radius*Math.sin(phase);
        base.star.put(false,radius*Math.cos(phase),m.position.y-depth*Math.sin(tilt)-u*2.47,
          m.position.z+depth*Math.cos(tilt),size,size*1.53,a,silver,Math.sin(u*Math.PI)*opacity);
      }
      if(i===1) {
        const frame=(t*21+5*j)%48;
        base.vapour.put(false,px,py-.4,pz,2.2,6.7,0,silver,.48*opacity*gain*smooth01(frame/6),frame);
        l.support.jets.put(false,px,py,pz,3,1,0,blue,.46*opacity*gain,0,0,4.2,l.down);
      }
    }
  }
  base.light.put(true,0,.04,-6,24,20,0,blue,.28*open*fade*gain);
}

// Seven open, curved folds of travelling vapour and two separated gusts.
// Width grows behind the front. The trailing folds remember progressively
// older samples, so that acceleration stretches the wake independently.
const flightVertex=`
  attribute vec4 controls;
  varying vec4 flow;
  varying vec2 st;
  varying vec3 eye;
  varying float height;
  float distanceAt(float t){ return t*(.12+t*(.38+.5*t)); }
  void main(){
    float lane=position.z, u=controls.x, seed=controls.z, width=controls.y;
    float s=uv.y, b=uv.x*2.-1., h=lane*2.4+seed;
    float gust=step(6.5,lane), core=1.-step(2.5,lane);
    float age=u*instanceMatrix[1].y, gain=instanceMatrix[1].z;
    vec3 origin=instanceMatrix[3].xyz, delta=instanceMatrix[0].xyz;
    float bend=instanceMatrix[1].x;
    float speed=distanceAt(min(1.,u));
    float delay=.02+.017*sin(h)+s*(.52+.16*cos(h));
    if(gust>.5) delay=.13+.044*sin(h+u*6.)+.26*s;
    float back=distanceAt(clamp(u-delay,0.,1.));
    float lengthM=width*(1.75+.76*speed)*(.94+.17*cos(h));
    if(core>.5) back=clamp(distanceAt(u)-(s+.033*lane+.20*b*b)*lengthM/max(.001,length(delta)),0.,1.);
    vec3 p=origin+back*delta;
    p.x+=bend*back*(1.-back);
    vec3 tangent=normalize(delta+vec3(bend*(1.-2.*back),.00001,0.));
    vec3 axis=normalize(cross(vec3(0.,0.,1.),tangent)+vec3(.00001));
    vec3 normal=cross(tangent,axis);
    float a=lane*2.4+.43*sin(seed)+.51*sin(4.6*s+h-age*4.);
    if(lane<.5) a=1.54+.38*sin(seed+5.*s+age*3.);
    vec2 radial=vec2(cos(a),sin(a)), side=vec2(-radial.y,radial.x);
    float lift=smoothstep(.0,.42,s);
    float spread=.28+.31*lift+.12*sin(8.*s+h-age*5.);
    float radius=(.04+lift*(.32+.21*sin(h+5.*s-age*4.))+.28*s);
    if(core>.5) {
      spread=.36+.21*lift;
      radius=.032+.14*lift*(.72+.55*sin(h+6.*s-age*6.));
      if(lane<.5) {radius*=.18;spread=.315+.27*lift;}
    }
    vec2 offset=radial*(radius+.2*b*b)+side*b*spread;
    if(gust>.5) offset=vec2((lane-7.5)*2.*(.30+.69*s+.15*sin(5.*s+h+age*6.)+.29*b),.12+.23*b*b+.25*sin(h+3.*s));
    float front=smoothstep(.0,.16,s);
    if(core>.5) offset.x+=.095*sin(6.*s+seed-age*4.)*lift;
    float amp=mix(.49+.51*front,1.,gust);
    p+=width*amp*(axis*offset.x+normal*offset.y)*smoothstep(.0,.056,back);
    float alpha=controls.w*smoothstep(.0,.065,back);
    alpha*=mix(smoothstep(.08,.39,u)*gain,1.-smoothstep(1.,1.12,u),core);
    eye=(modelViewMatrix*vec4(p,1.)).xyz;
    height=p.y;
    flow=vec4(lane,h,age,alpha);
    st=uv;
    gl_Position=projectionMatrix*vec4(eye,1.);
  }`;
const flightFragment=`
  uniform sampler2D art,trace,dust,billows;
  varying vec4 flow;
  varying vec2 st;
  varying vec3 eye;
  varying float height;
  float cloud(vec2 uv,float f){
    return texture2D(billows,(vec2(mod(f,8.),5.-floor(f/8.))+clamp(uv,.014,.986))/vec2(8.,6.)).a;
  }
  vec4 mist(vec2 uv,float f){
    f=mod(f,36.);
    return texture2D(art,(vec2(mod(f,4.),8.-floor(f/4.))+clamp(uv,.014,.986))/vec2(4.,9.));
  }
  void main(){
    float s=st.y,b=st.x*2.-1.,lane=flow.x,age=flow.z;
    float f=age*24.+lane*3.;
    vec2 uv=vec2(.95-.88*s,.5+b*.27);
    vec4 gas=mix(mist(uv,floor(f)),mist(uv,floor(f)+1.),fract(f));
    float density=clamp(gas.a*1.34+.16*gas.b,0.,1.);
    float frame=14.+age*17.+lane*.57;
    vec2 q=vec2(.5+.31*b+.04*sin(flow.y+8.*s),.32+.48*s);
    float vapor=mix(cloud(q,floor(frame)),cloud(q,ceil(frame)),fract(frame));
    float shift=(density-.47)*(.074+.079*s)+.095*(vapor-.35);
    vec2 dustUV=vec2(.5+.32*b+.05*sin(flow.y+age*4.),.12+.67*s+.06*sin(age*5.+flow.y));
    vec4 dustSample=texture2D(dust,dustUV);
    float flakes=dustSample.b*dustSample.a;
    float stroke=texture2D(trace,vec2(.5+.205*b+shift,.45+.5*s)).a;
    float silk=texture2D(trace,vec2(.5+.089*b,.4+.50*s)).a;
    vec3 n=cross(dFdx(eye),dFdy(eye));
    float face=abs(dot(n,eye))/max(.000001,length(n)*length(eye));
    float a=flow.w*smoothstep(.0,.34,height)*smoothstep(.045,.32,face);
    a*=1.-smoothstep(.09,.55,abs(dFdx(st.x))+abs(dFdy(st.x)));
    a*=(1.-smoothstep(.21,1.,abs(b)))*(1.-smoothstep(.29,1.,s));
    vec3 color;
    if(lane<2.5){
      float fire=stroke*stroke*(.13+.29*density+.21*flakes+.37*vapor)*(1.-smoothstep(.12,.63,s));
      color=mix(vec3(.018,.14,.85),vec3(.10,.79,.90),density)*(.83*density+.21*silk)*(.47+.53*flakes);
      color+=vec3(.018,.39,.72)*vapor*(.31+.28*silk);
      color+=vec3(1.75,2.86,3.)*fire*(lane<.5?1.:.20);
      if(lane>.5) color=min(color,vec3(.9));
      a*=smoothstep(.0,.084,s)*(.45+.33*flakes+.22*vapor);
      a*=.72+.28*smoothstep(.06,.6,density+vapor);
    } else {
      color=mix(vec3(.045,.095,.72),vec3(.08,.58,.9),density)*((.61*density+.28*vapor+.11*silk)*(.26+.47*flakes+.27*vapor));
      if(lane>6.5) color=vec3(.48,.76,.9)*stroke*(.08+.42*density+.19*flakes+.31*vapor);
      a*=smoothstep(.0,.22,s)*(lane>6.5?.85:1.);
      color=min(vec3(.90),color);
    }
    gl_FragColor=vec4(min(color,vec3(5.)),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function loadLayers(group:THREE.Group,camera:THREE.Camera) {
  const l=loadV6(group,camera), stream=l.stream.mesh;
  stream.name="xa189/STREAM";
  stream.material.uniforms.billows=l.base.vapour.mesh.material.uniforms.art!;
  stream.material.uniforms.dust=l.base.spray.mesh.material.uniforms.art!;
  stream.material.vertexShader=flightVertex;
  stream.material.fragmentShader=flightFragment;
  const [lotus,hexes,arcs]=l.sky.map(layer=>layer.mesh.material.uniforms.art!);
  const pulses=Array.from({length:3},()=>new THREE.Vector4());
  for(const [i,layer] of l.sky.entries()){
    const m=layer.mesh, g=rimGeometry(i);
    g.setAttribute("controls",m.geometry.getAttribute("controls"));
    m.geometry.dispose();
    m.geometry=g;
    m.name="xa189/rim-"+i;
    m.material.vertexShader=rimVertex;
    m.material.fragmentShader=rimFragment;
    m.material.side=THREE.FrontSide;
    m.material.blending=THREE.NormalBlending;
    m.material.uniforms={lotus:lotus!,hexes:hexes!,arcs:arcs!,grain:stream.material.uniforms.grain!,pulses:{value:pulses}};
  }
  const down=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2+tilt);
  return {...l,pulses,pose:new THREE.Object3D(),down};
}
