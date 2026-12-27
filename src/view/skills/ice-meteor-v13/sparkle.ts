// Source: games/.wt-ic-meteor-v13/src/view/skills/ice-meteor-v13/sparkle.ts (owner-approved v16s1, sha256 dc728cd5d197). Unchanged.
/** Ice Meteor Rain v16: the light round a small lotus. `aura`: a soft halo in three colours (ice white, aqua, indigo) with
 * broad vapours winding the way the flower turns, and the ring of light petals that opens at its birth. `spark`: star
 * glints and diamond dust with a burning point, large enough to read at the play camera. One draw each, drawn by lotus-rain.ts. */
import * as T from "three";

const place=`attribute vec4 tone; varying vec4 vT; varying vec2 vUv; void main(){ vT=tone; vUv=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`;

/** tone: strength, seed (its sign is the way of turning), rush 0–1, birth 0–1 (1: over). +y of the quad points back along the flight. */
export const aura=(noise:T.Texture,time:T.IUniform)=>new T.ShaderMaterial({
  uniforms:{uGrain:{value:noise},uTime:time}, transparent:true, depthWrite:false, depthTest:false, toneMapped:false, blending:T.AdditiveBlending,
  vertexShader:place,
  fragmentShader:`
    uniform sampler2D uGrain; uniform float uTime; varying vec4 vT; varying vec2 vUv;
    void main(){
      vec2 p=vUv; float ph=abs(vT.y),way=sign(vT.y),rush=vT.z,q=vT.w;
      // In the fall the head is pressed round and the light streams back.
      p.y-=.05*rush; p.y*=p.y>0.?1.-.34*rush:1.+.30*rush;
      float d=length(p),a=atan(p.x,p.y+1e-6)/6.28318;
      float edge=smoothstep(1.,.62,length(vUv));
      float n=texture2D(uGrain,vec2(a*2.+way*(d*.55-uTime*.42)+ph,d*.30-uTime*.16+ph*.7)).r;
      float f=texture2D(uGrain,vec2(a*3.+way*(d*.9-uTime*.7)+ph*.4,d*.55-uTime*.3)).g;
      // Two or three broad arms of vapour round the flower.
      float arm=.5+.5*cos(6.28318*(a*3.-way*(uTime*.62-d*1.05))+ph*5.+(n-.5)*4.);
      float wrap=smoothstep(.24,.44,d)*smoothstep(1.02,.60,d)*pow(max(0.,arm),1.7)*(.35+1.1*f);
      float halo=exp(-d*d*5.2)*(.78+.5*(n-.4));
      vec3 c=mix(vec3(.40,.90,1.),vec3(.04,.58,1.),smoothstep(.10,.46,d+.25*(n-.45)));
      c=mix(c,vec3(.24,.20,1.),smoothstep(.40,.80,d+.22*(f-.45)));
      vec3 o=c*(halo*1.05+wrap*(.62+.25*rush))*vT.x;
      if(q<.999){
        // Light petals open round the newborn flower and thin away.
        float leaf=pow(abs(cos(6.28318*a*4.+ph*3.)),1.5), reach=(.16+.80*(1.-pow(max(0.,1.-q),3.)))*(.52+.48*leaf);
        float ring=smoothstep(reach-.42,reach-.08,d)*smoothstep(reach+.05,reach-.09,d)*(.25+1.2*f);
        o+=mix(vec3(.16,.55,1.),vec3(.75,1.,1.),1.-q)*ring*pow(max(0.,1.-q),1.3)*1.35;
      }
      gl_FragColor=vec4(min(vec3(.92),o)*edge,1.);
    }`,
});

/** tone: colour (may pass 1), star 0 (a grain) – 1 (long arms). */
export const spark=()=>new T.ShaderMaterial({
  // The whole star has the depth of its middle: the floor never cuts it in half, and dust behind a flower stays behind it.
  transparent:true, depthWrite:false, toneMapped:false, blending:T.AdditiveBlending,
  vertexShader:place.replace("vec4(position,1.); }","vec4(position,1.); vec4 mid=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); gl_Position.z=mid.z/mid.w*gl_Position.w; }"),
  fragmentShader:`
    varying vec4 vT; varying vec2 vUv;
    void main(){
      vec2 p=abs(vUv); float d2=dot(p,p),k=vT.w; vec2 r=abs(vec2(p.x+p.y,p.x-p.y))*.7071;
      float dot_=exp(-d2*mix(26.,150.,k)), haze=exp(-d2*mix(6.,14.,k))*mix(.20,.10,k);
      float arm=exp(-p.x*mix(30.,46.,k)-p.y*4.2)+exp(-p.y*mix(30.,46.,k)-p.x*4.2), thin=exp(-r.x*44.-r.y*10.)+exp(-r.y*44.-r.x*10.);
      float g=dot_*1.5+haze+k*(arm*.95+thin*.40);
      gl_FragColor=vec4(vT.rgb*g*smoothstep(1.,.7,max(p.x,p.y)),1.);
    }`,
});
