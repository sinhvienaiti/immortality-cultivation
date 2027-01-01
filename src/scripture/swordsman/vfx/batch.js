export const vertex=`
attribute vec4 pt,rect,info;
varying highp vec2 uv;
varying highp vec4 box,arg;
varying highp float height;
void main(){
  gl_Position=vec4(pt.x/800.,(pt.y+16.)/340.-1.,0.,1.);
  height=pt.y;
  uv=pt.zw;
  box=rect;
  arg=info;
}`

export const fragment=`
precision highp float;
varying vec2 uv;
varying vec4 box,arg;
varying float height;
uniform sampler2D atlas;
uniform vec2 invSize;
uniform vec4 layers,brush,frames[8];
uniform vec3 scene;
#define clock scene.x
#define flow scene.y
#define night scene.z
float sat(float x){return clamp(x,0.,1.);}
vec4 tex(vec4 r,vec2 p){
  return texture2D(atlas,(r.xy+.5+(r.zw-1.)*clamp(p,0.,1.))*invSize);
}
float grain(vec2 p){
  vec4 c=tex(brush,vec2(.08+.84*abs(fract(p.x*.5)*2.-1.),p.y));
  return c.a*(1.-.65*c.r);
}
vec3 ramp(float h){
  vec3 low=mix(vec3(.32,.033,.045),vec3(.60,.14,.018),sat(flow-1.));
  vec3 mid=mix(vec3(1.,.185,.025),vec3(1.,.58,.045),sat(flow-1.));
  vec3 hot=mix(vec3(1.,.76,.17),vec3(1.,.95,.49),sat(flow-1.));
  low=mix(low,vec3(.025,.19,.28),sat(flow-2.));
  mid=mix(mid,vec3(.008,.83,.78),sat(flow-2.));
  hot=mix(hot,vec3(.45,1.,.94),sat(flow-2.));
  vec3 col=mix(vec3(.075,.045,.075),low,smoothstep(0.,.25,h));
  col=mix(col,mid,smoothstep(.21,.54,h));
  col=mix(col,hot,smoothstep(.51,.82,h));
  return mix(col,vec3(1.,1.,.965),smoothstep(.80,1.,h));
}
// WebGL 1 chỉ đảm bảo chỉ số hằng cho mảng uniform ở fragment shader.
vec4 nextFrame(float f){
  if(f<1.) return frames[1];
  if(f<2.) return frames[2];
  if(f<3.) return frames[3];
  if(f<4.) return frames[4];
  if(f<5.) return frames[5];
  if(f<6.) return frames[6];
  if(f<7.) return frames[7];
  return frames[0];
}
float turbulence(vec2 p){
  return sin(p.x*27.+sin(p.y*9.+p.x*13.))*.5+sin(p.x*52.-p.y*6.)*.27+sin(p.x*106.+p.y*11.)*.18;
}
void main(){
  if(height>640.) discard;
  float x=uv.x,y=uv.y,k=arg.x,a=arg.y,b=arg.z,d=arg.w;
  vec3 col;
  vec4 c=tex(box,uv);
  if(k<1.5){
    // Lớp mực, lửa và lưỡi cắt cùng dùng một miền quét.
    float age=b, thrust=d;
    float taper=mix(.025+.975*pow(sat(x*1.36),.73),1.,thrust);
    float v=mix(y,abs(2.*y-1.),thrust)/taper;
    float u=x-clock*2.65;
    float n=turbulence(vec2(u,v));
    float dry=grain(vec2(u*1.37,.12+.69*v+.1*n));
    float fibres=grain(vec2(u*.77+.08*n,.21+.57*v));
    float loss=smoothstep(38.,260.,age);
    float depth=.64+.16*n+.21*dry+.11*fibres-.095*loss;
    float burn=.42*smoothstep(.925,1.,x)*smoothstep(0.,70.,age)+loss*(1.52-.42*x)+.48*v-.13*n-.11*dry;
    float fade=smoothstep(0.,.11,x)*(1.-smoothstep(.82,1.,burn))*(1.-smoothstep(192.,260.,age));
    float ink=layers.x*(1.-smoothstep(depth,depth+.08,v));
    float fire=layers.y*(1.-smoothstep(depth-.18,depth-.09,v));
    float blade=layers.z*(1.-smoothstep(.023,.079,v))*(1.-smoothstep(28.,60.,age));
    float hot=.57-.55*v+.27*dry+.16*fibres+.21*n-.68*loss;
    col=mix(vec3(.085,.046,.062),ramp(min(.87,hot)),fire);
    col=mix(col,vec3(1.,1.,.985),blade);
    a*=fade*max(max(ink,fire),blade)*mix(smoothstep(-.01,.035,v),1.,thrust);
  }else if(k<2.5){
    float f=1.-smoothstep(90.,260.,b);
    float w=grain(vec2(x*1.3-clock*1.8+d,.45));
    a*=tex(box,vec2(1.-x,y)).a*f*smoothstep(.01,.28,x)*(1.-smoothstep(.89,1.,x))*(.50+.42*w);
    col=ramp(.45+.37*w+.08*sin(d+clock*15.)-.28*(1.-f));
  }else if(k<3.5){
    // Ánh hắt, không cộng sáng vào nền.
    float r=length(uv*2.-1.);
    float halo=1.-smoothstep(0.,1.,r);
    a*=halo*halo*mix(.78,1.,night);
    col=ramp(b);
  }else if(k<4.5){
    // Lồng đèn. Mặt cắt nằm trong hệ tọa độ tờ giấy trước khi văng.
    vec2 p=(uv-.5)*vec2(1.,-d);
    float s=dot(p,vec2(-sin(b),cos(b)));
    float edge=abs(s);
    float j=turbulence(uv+clock*.07);
    float glow=sat(1.-length(p*vec2(2.,1.9))+.12*j+.065*sin(clock*17.));
    float paper=smoothstep(.09,.6,c.r);
    col=mix(c.rrr,ramp(.28+.61*glow),paper*(.38+.62*glow));
    if(abs(arg.y)>1.){
      float age=abs(arg.y)-2.;
      float cut=s*sign(arg.y)-age*age*1.3+.043*j*age;
      a=(1.-smoothstep(.58,1.,age))*smoothstep(-.011,.007,cut);
      col=mix(col,ramp(1.-.5*age),1.-smoothstep(.012,.07+.05*age,abs(cut)));
    }
    a*=c.a;
  }else if(k<5.5){
    // Trộn hai hình kề sau khi nhân màu với alpha.
    vec4 next=tex(nextFrame(b),uv);
    vec2 lum=mix(vec2(c.r,1.)*c.a,vec2(next.r,1.)*next.a,fract(b));
    float g=lum.x/max(.001,lum.y);
    a*=lum.y;
    col=ramp(.19+.83*g+d);
  }else if(k<6.5){
    float p=x-.5;
    float line=.875-b*.71+.017*sin(clock*4.+p*11.)+d*(p*.28+sin(9.*p+clock*7.)*.05);
    float liquid=smoothstep(line-.008,line+.01,y)*smoothstep(0.,.045,b);
    float wave=1.-smoothstep(.004,.035,abs(y-line));
    float rim=smoothstep(.78,.98,c.r);
    vec2 q=vec2(x*9.,y*11.+clock*.77);
    vec2 cell=floor(q);
    vec2 jitter=fract(sin(mat2(1.8,8.9,4.1,2.7)*cell)*352.7);
    float motes=(1.-smoothstep(.012,.11,length(fract(q)-.18-.64*jitter)))*jitter.y;
    float shine=rim*pow(max(0.,cos(13.*(p+.24+.032*sin(y*15.)))),22.);
    vec3 glass=mix(c.rrr,vec3(.69,.75,.82)+.27*shine,rim);
    vec3 lava=ramp(.49+.22*sin(y*4.)+.21*wave+.14*b+.36*motes+.07*sin(clock*3.));
    col=mix(glass,mix(lava,vec3(1.),shine*.45),liquid*rim);
    a*=c.a;
  }else if(k<7.5){
    col=ramp(b);
    a*=c.a;
  }else if(k<8.5){
    float f=sin(3.14*x);
    col=ramp(.26+.48*x+.11*turbulence(vec2(x-clock,y)));
    a*=tex(box,vec2(1.-x,y)).a*smoothstep(0.,.49,x)*(.64+.36*f);
  }else{
    col=c.rrr;
    a*=c.a;
  }
  gl_FragColor=vec4(col*a,a);
}`

// Một lượt vẽ cho mỗi phía của nhân vật.
export class Batch {
  constructor(gl,picture,map) {
    this.cells=map.cells
    this.data=new Float32Array(12*16384)
    this.indices=new Uint16Array(6*8192)
    this.views=[]
    for(let n=256;n<=16384;n*=2) this.views.push(this.data.subarray(0,n*12))
    this.reset()
    if(!gl) return
    this.gl=gl
    const p=this.program=gl.createProgram()
    for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const s=gl.createShader(type)
      gl.shaderSource(s,code)
      gl.compileShader(s)
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p,s)
      gl.deleteShader(s)
    }
    gl.linkProgram(p)
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    gl.useProgram(p)
    this.attrs=["pt","rect","info"].map(name=>gl.getAttribLocation(p,name))
    this.scene=gl.getUniformLocation(p,"scene")
    this.layers=gl.getUniformLocation(p,"layers")
    gl.uniform2f(gl.getUniformLocation(p,"invSize"),1/map.width,1/map.height)
    const r=this.cells.ink
    gl.uniform4f(gl.getUniformLocation(p,"brush"),r.x,r.y,r.w,r.h)
    for(let i=0;i<8;i++){
      const f=this.cells["fire"+i]||r
      gl.uniform4f(gl.getUniformLocation(p,"frames["+i+"]"),f.x,f.y,f.w,f.h)
    }
    this.texture=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D,this.texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture)
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
    this.buffer=gl.createBuffer()
    this.elements=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER,this.data.byteLength,gl.STREAM_DRAW)
  }
  reset(){ this.count=0; this.used=0 }
  pair(x0,y0,x1,y1,u,kind,b,d,r,join,alpha=1) {
    const p=this.data,i=this.count
    if(i+2>16384) throw RangeError("VFX vertex budget")
    for(let j=0;j<2;j++) {
      const k=(i+j)*12
      p[k]=j?x1:x0; p[k+1]=j?y1:y0; p[k+2]=u; p[k+3]=j
      p[k+4]=r.x; p[k+5]=r.y; p[k+6]=r.w; p[k+7]=r.h
      p[k+8]=kind; p[k+9]=alpha; p[k+10]=b; p[k+11]=d
    }
    this.count+=2
    if(!join) return
    const a=this.indices,n=this.used
    a[n]=i-2; a[n+1]=i-1; a[n+2]=i
    a[n+3]=i; a[n+4]=i-1; a[n+5]=i+1
    this.used+=6
  }
  quad(r,x,y,w,h,angle,kind,a=1,b=0,d=0) {
    if(!r || !a) return
    const c=Math.cos(angle)*.5,s=Math.sin(angle)*.5
    const dx=w*c,dy=w*s,hx=-h*s,hy=h*c
    this.pair(x-dx+hx,y-dy+hy,x-dx-hx,y-dy-hy,0,kind,b,d,r,false,a)
    this.pair(x+dx+hx,y+dy+hy,x+dx-hx,y+dy-hy,1,kind,b,d,r,true,a)
  }
  flush(time,flow,night,mask) {
    const g=this.gl
    if(!g || !this.used) return
    g.useProgram(this.program)
    g.activeTexture(g.TEXTURE0)
    g.bindTexture(g.TEXTURE_2D,this.texture)
    g.enable(g.BLEND)
    g.blendEquation(g.FUNC_ADD)
    g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA)
    g.disable(g.DEPTH_TEST)
    g.disable(g.CULL_FACE)
    g.uniform3f(this.scene,(time%60000)*.001,flow,+night)
    g.uniform4f(this.layers,mask&1,(mask>>1)&1,(mask>>2)&1,0)
    g.bindBuffer(g.ARRAY_BUFFER,this.buffer)
    let v=0
    while(this.views[v].length<this.count*12) v++
    g.bufferSubData(g.ARRAY_BUFFER,0,this.views[v])
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,this.elements)
    g.bufferData(g.ELEMENT_ARRAY_BUFFER,this.indices,g.STREAM_DRAW)
    for(let i=0;i<3;i++){
      const loc=this.attrs[i]
      g.enableVertexAttribArray(loc)
      g.vertexAttribPointer(loc,4,g.FLOAT,false,48,i*16)
    }
    g.drawElements(g.TRIANGLES,this.used,g.UNSIGNED_SHORT,0)
  }
  dispose(){
    const g=this.gl
    if(!g) return
    g.deleteProgram(this.program)
    g.deleteTexture(this.texture)
    g.deleteBuffer(this.elements)
    g.deleteBuffer(this.buffer)
  }
}
