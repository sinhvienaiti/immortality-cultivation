// The pier uses the lakeside full-screen triangle and 1920 × 1080 art space.
export const water = `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform float t,amount;
uniform sampler2D pier,banks;
uniform vec3 rise;
const vec2 size=vec2(1920.,1080.);
float fall(float a,float b,float x){return 1.-smoothstep(a,b,x);}
float pool(vec2 p){return smoothstep(.42,.95,texture(banks,p/size).r);}
float bell(vec2 p,vec2 r){vec2 d=p/r;return exp(-dot(d,d));}
// Intersect a pair of short wave trains in perspective. Return the local slope.
vec2 slope(vec2 p){
 float d=p.y-800.,y=d/(1.+.0015*d),x=p.x;
 float a=.041*x+.385*y-1.92*t+.72*sin(.064*y+.017*x-t);
 float b=.072*x-.63*y-2.49*t+.65*sin(.031*x+.14*y+.71*t);
 float c=.126*x+1.11*y+3.04*t;
 return vec2(.54*cos(a)+.31*cos(b)+.15*cos(c),.55*sin(a)-.32*sin(b)+.13*sin(c));
}
float wake(vec2 v,float age){
 float r=length(v*vec2(1.,2.85));
 float pulse=r-age*41.;
 return cos(.47*pulse)*exp(-.005*pulse*pulse)*smoothstep(0.,.24,age)*fall(.44,1.92,age);
}
`
export const base = `#version 300 es
`+water+`
in vec2 p;
out vec4 color;
uniform vec3 breeze;
vec3 paint(vec2 q){return texture(pier,q/size).rgb;}
vec2 sway(vec2 q,vec2 pin,vec2 range,float angle){
 vec2 d=q-pin;
 float w=fall(.68,1.,abs(d.x)/range.x)*smoothstep(0.,10.,d.y)*fall(.87,1.,d.y/range.y);
 return vec2(d.y,-d.x)*w*angle;
}
void main(){
 vec2 q=vec2(p.x,1.-p.y)*size,uv=q/size;
 float x=q.x,y=q.y;
 vec4 m=texture(banks,uv);
 vec2 offset=vec2(0.);
 if(x>1070. && y<810.){
   offset+=sway(q,vec2(1765.,0.),vec2(100.,371.),breeze.x)
          +sway(q,vec2(1765.,192.),vec2(45.,157.),breeze.y)
          +sway(q,vec2(1370.,314.),vec2(39.,180.),breeze.y)
          +sway(q,vec2(1155.,344.),vec2(49.,216.),breeze.x);
   if(y>476.){
     float v=clamp((y-476.)/312.,0.,1.);
     float cord=mix(1726.,1705.,v)-27.*sin(6.28*v)*smoothstep(0.,.3,v)-70.*smoothstep(.52,1.,v);
     float w=fall(32.,59.,abs(x-cord))+fall(25.,56.,abs(x-mix(cord+32.,1715.,smoothstep(.45,.95,v))));
     offset.x+=min(w,1.)*breeze.z*v*fall(780.,806.,y);
   }
 }
 if(y<558.&&y>420.){
   float fog=bell(q-vec2(294.,524.),vec2(350.,29.));
   offset.x+=fog*31.*sin(.169*t+.003*x);
 }
 vec3 c=paint(q+offset*amount);
 if(m.g>0. || m.a>.001){
   // Advect two samples down the painted falls. Blend while the other resets.
   float k=x>1100.?1.:.36;
   float a=fract(t*.92+.103*sin(.122*x+.034*y));
   float b=fract(a+.5);
   vec2 track=vec2(x>1100.?-.25:-.43,1.)*k;
   vec3 f=mix(paint(q-track*(a-.5)*53.),paint(q-track*(b-.5)*53.),abs(2.*a-1.));
   float foam=sin(.38*x+.11*y-t*6.)*sin(.095*x-.034*y+3.25*t);
   c=mix(c,f*(1.+.128*foam),m.g*amount*.84);
   float spray=sin(.052*x+.086*y+1.48*t+sin(.073*y+t))+.5*sin(.13*x+.19*y+.8*t);
   c+=vec3(.044,.055,.066)*m.a*(.45+.48*spray)*amount;
 }
 if(m.r>.0&&y<660.){
   float wave=.54*sin(.55*y+.82*sin(.035*x+.009*y-1.68*t)-1.27*t)
              +.31*sin(.84*y+.049*x-2.17*t)+.15*sin(1.36*y-.027*x+1.07*t);
   float a=min(1.,m.r/.38)*amount;
   vec2 d=vec2(1.9*sin(.23*y+.04*x-.96*t),1.5*wave)*a;
   c=paint(q+d);
   c+=vec3(.75,.86,1.)*bell(q-vec2(674.,611.),vec2(45.,70.))*a*(.038+.36*smoothstep(.58,.96,wave));
   c+=vec3(1.,.8,.56)*a*wave*smoothstep(.05,.33,c.r-c.b)*.28;
 }
 c*=1.+amount*m.b*.03*sin(2.21*t+x*.087+.74*sin(3.74*t));
 if(y>650.){
   float wet=bell(q-vec2(670.,812.),vec2(72.,203.))+bell(q-vec2(1250.,794.),vec2(110.,88.));
   c+=vec3(.04,.031,.023)*wet*sin(.61*y+1.3*t+.012*x)*amount;
   c*=1.-.48*bell(q-vec2(1120.,899.),vec2(277.,16.))-.35*bell(q-vec2(1239.,903.),vec2(34.,6.));
 }
 // Broad cool moonlight, blended through the centre, preserves the lamp highlights.
 c+=vec3(.057,.022,.004)*(1.-smoothstep(0.,1450.,x));
 c*=mix(vec3(1.),vec3(.924,.978,1.012),smoothstep(620.,1710.,x));
 color=vec4(c,1.);
}`
export const reflection = `#version 300 es
`+water+`
in vec2 p;
out vec4 color;
uniform sampler2D mirror;
uniform int glaze;
vec3 reflected(vec2 q,vec2 d){
 vec2 u=(q-vec2(720.,530.))/vec2(1200.,390.);
 u.y=1.-u.y;
 return (texture(mirror,u).rgb*2.+texture(mirror,u+d).rgb+texture(mirror,u-d).rgb)*.25;
}
void main(){
 vec2 q=vec2(p.x,1.-p.y)*size;
 float x=q.x,y=q.y;
 if(y<765.||x<750.)discard;
 float m=pool(q);
 if(m<=0.){
   if(glaze==1||y<899.||x>1394.)discard;
   float h=y-899.;
   vec2 v=vec2(x+3.*sin(y*1.7),899.-h*2.45+4.*sin(.74*y+.05*x));
   float a=.19*fall(0.,96.,h)*smoothstep(775.,890.,x)*fall(1340.,1394.,x);
   color=vec4(reflected(v,vec2(.003,.008)),a);
   return;
 }
 vec2 n=slope(q);
 float r=wake(q-rise.xy,rise.z);
 r+=.54*wake(q-vec2(1708.,970.),mod(t,3.43))+.46*wake(q-vec2(1800.,971.),mod(t+1.5,4.1))
   +.49*wake(q-vec2(1850.,927.),mod(t+.34,3.9));
 n=(n+vec2(.51,1.)*r)*amount;
 vec2 d=vec2(n.x*5.8,n.y*4.1);
 vec3 c=texture(pier,(q+d)/size).rgb;
 float light=smoothstep(.08,.46,c.r-c.b);
 if(glaze==1){
   float a=clamp(.09+.22*light+.19*abs(r)*amount+.09*n.x,0.,.55);
   color=vec4(c+vec3(.24,.31,.39)*max(r,0.)*amount,a*m);
   return;
 }
 float shore=765.+.411*(1920.-x);
 float depth=max(0.,y-shore);
 vec2 edge=vec2(x,shore-16.-depth*.83);
 vec2 hem=vec2(1230.+(x-1400.)*.74,892.-depth*1.16);
 vec3 image=mix(reflected(edge+2.8*d,vec2(.004,.009)),reflected(hem+d*3.,vec2(.006,.009)),fall(1330.,1690.,x));
 c=mix(c,image*vec3(.86,.91,1.),(.32-.14*light)*fall(0.,203.,depth));
 c+=vec3(1.,.74,.45)*light*(.08+.46*n.x)+vec3(.06,.1,.16)*smoothstep(.45,.96,n.y);
 color=vec4(c,m);
}`
