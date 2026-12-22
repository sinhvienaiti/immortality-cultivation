/** xa186. Reuse the lab's instance pool, its nine subdivided surfaces and
 * texture ownership. Only this cast's flight material changes. */
import * as THREE from "three";
import { loadLayers as loadV6 } from "./ice-meteor-v6-layers";

const vertex = `
  attribute vec4 controls;
  varying vec2 st;
  varying vec4 data;
  varying vec3 eye;
  varying float height;
  float distanceAt(float t) {return t*(.12+t*(.38+.5*t));}
  void main() {
    st=uv;
    float lane=position.z, u=controls.x, w=controls.y, seed=controls.z;
    float s=uv.y, b=uv.x*2.-1., h=seed+lane*2.4;
    vec3 origin=instanceMatrix[3].xyz, delta=instanceMatrix[0].xyz;
    float bend=instanceMatrix[1].x, duration=instanceMatrix[1].y;
    float gain=instanceMatrix[1].z, age=u*duration;
    float head=distanceAt(min(1.,u)), side=mod(lane,2.)*2.-1.;
    float travel, x, z, a=controls.w;
    float span=(.68+.22*head)*w;
    if(lane<5.5) {
      // M2a plumes take different lengths of history. The outer pair
      // detaches in short gusts as the shoulders plough through the air.
      float wind=step(3.5,lane);
      float lag=.04+s*(.54+.13*sin(h));
      lag=mix(lag,.054+.14*(.5+.5*sin(h+u*8.))+.22*s,wind);
      float t=clamp(u-lag,0.,1.);
      travel=distanceAt(t);
      float dist=smoothstep(0.,.32,s);
      float az=h+.38*sin(h+s*4.-u*3.);
      vec2 radial=vec2(cos(az),sin(az));
      float radius=(.04+.32*dist+.23*s)*(.77+.29*sin(h+4.*s));
      vec2 offset=radial*(radius+.12*b*b)+vec2(-radial.y,radial.x)*b*(.65+.16*sin(h));
      if(wind>.5) offset=vec2(side*(.45+.68*s+.51*b+.11*sin(5.*s+h+u*5.)),.10+.17*b*b+.26*sin(h+4.*s));
      x=offset.x; z=offset.y;
      a*=smoothstep(.02,.21,t)*smoothstep(.07,.45,u)*gain;
    } else {
      // A folded keel and two detached banks. The nose reaches the ground
      // at u=1. During contact the remaining folds drain into that point.
      float lengthM=w*(1.66+1.08*head);
      float back=s;
      if(lane<6.5) {
        float shoulder=sin(3.14159*s)*(1.43-.96*s);
        x=b*(.024+.53*shoulder+.1*s);
        z=(.12-.47*abs(b)+.10*b)*shoulder+.075*sin(s*6.+seed)*s;
      } else {
        float across=b*.5+.5;
        back=.048+s*(.84+.095*sin(h))+.27*across;
        float lift=smoothstep(0.,.60,s);
        x=side*(.06+.37*lift+across*(.33+.27*lift)+.14*sin(6.*s+h)*s);
        z=-.07+.16*b*b+.06*lift+.19*sin(s*5.+h+u*3.)*lift;
        a*=smoothstep(.0,.21,s);
      }
      travel=clamp(distanceAt(u)-back*lengthM/max(length(delta),.001),0.,1.);
      a*=smoothstep(0.,.026,travel)*(1.-smoothstep(1.,1.10,u));
    }
    vec3 center=origin+travel*delta;
    center.x+=bend*travel*(1.-travel);
    vec3 tangent=normalize(delta+vec3(bend*(1.-2.*travel),0.,0.));
    vec3 across=normalize(cross(vec3(0.,.61,.79),tangent));
    vec3 normal=cross(tangent,across);
    float bank=.21*sin(seed+travel*2.)+.10*cos(seed)+.09*sin(5.*travel+seed);
    vec2 offset=mat2(cos(bank),sin(bank),-sin(bank),cos(bank))*vec2(x,z);
    vec3 p=center+span*(across*offset.x+normal*offset.y);
    eye=(modelViewMatrix*vec4(p,1.)).xyz;
    height=p.y;
    data=vec4(lane,h,age,a);
    gl_Position=projectionMatrix*vec4(eye,1.);
  }`;

const fragment = `
  uniform sampler2D art, grain, trace;
  varying vec2 st;
  varying vec4 data;
  varying vec3 eye;
  varying float height;
  vec4 mist(vec2 uv,float index) {
    float f=mod(index,36.);
    return texture2D(art,(vec2(mod(f,4.),8.-floor(f/4.))+clamp(uv,.014,.986))/vec2(4.,9.));
  }
  void main(){
    float lane=data.x, h=data.y, age=data.z, a=data.w;
    float s=st.y, b=2.*st.x-1.;
    vec3 n=cross(dFdx(eye),dFdy(eye));
    float face=abs(dot(n,eye))/max(.000001,length(n)*length(eye));
    vec2 drift=vec2(cos(h+age*4.),sin(h+age*5.))*.12;
    vec3 ice=texture2D(grain,vec2(.5+.32*b,.18+.64*s)+drift).rgb;
    float f=age*24.+lane*3.;
    vec2 uv=vec2(.96-.92*s,.5+b*.19);
    vec4 gas=mix(mist(uv,floor(f)),mist(uv,floor(f)+1.),fract(f));
    float density=clamp(gas.a*1.9+.31*gas.b,0.,1.);
    float fleck=smoothstep(.12,.86,ice.g);
    float split=(ice.b-.47)*(.055+.16*s);
    float streak=texture2D(trace,vec2(.5+.18*b,.5+.45*s)).a;
    float spine=texture2D(trace,vec2(.50+.36*b+split,.46+.38*s)).a;
    a*=smoothstep(.0,.38,height)*smoothstep(.012,.18,face);
    vec3 color;
    float cover;
    if(lane<5.5) {
      float gust=step(3.5,lane);
      float flow=density*(.38+.62*fleck);
      color=mix(vec3(.007,.13,.72),vec3(.12,.67,.9),fleck)*flow;
      color+=vec3(.19,.56,.87)*streak*(.17+.38*density);
      if(gust>.5) {
        float brush=texture2D(trace,vec2(.5+.16*b+split*.41,.44+.37*s)).a;
        color=vec3(.48,.81,.9)*brush*(.48+.52*fleck)*(.69+.31*density);
      }
      a*=smoothstep(0.,.19,s)*(1.-smoothstep(.28,1.,s))*(1.-smoothstep(.32,1.,abs(b)));
      color=min(color,vec3(.9));
      cover=.09*flow;
    } else {
      float mainRidge=1.-step(6.5,lane);
      float rim=1.-clamp(face,0.,1.);
      float cut=texture2D(trace,vec2(.5+.24*(b-.48)+split,.5+.41*s)).a;
      float silver=spine*spine*mainRidge+cut*cut*(1.-mainRidge)*.76;
      color=mix(vec3(.001,.009,.08),vec3(.014,.27,.81),.62*face+.38*density);
      color+=vec3(.32,.73,.88)*(.88*rim*rim+1.36*fleck)+vec3(.01,.175,.27)*ice.b;
      color+=vec3(2.75,3.66,4.1)*silver*(.42+.58*fleck);
      a*=(1.-smoothstep(.52,1.,abs(b)))*(1.-smoothstep(.28+.29*density,1.,s));
      a*=mix((.72+.28*fleck)*smoothstep(.06,.39,face),.98,mainRidge);
      cover=.97;
    }
    // Premultiplied: retain the shadowed facets over the luminous wake.
    gl_FragColor=vec4(min(color,vec3(5.))*a,cover*a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function loadLayers(group: THREE.Group, camera: THREE.Camera) {
  const layers = loadV6(group, camera);
  const mesh = layers.stream.mesh;
  mesh.name = "xa186/STREAM";
  mesh.material.vertexShader = vertex;
  mesh.material.fragmentShader = fragment;
  mesh.material.blending = THREE.NormalBlending;
  mesh.material.premultipliedAlpha = true;
  return layers;
}
