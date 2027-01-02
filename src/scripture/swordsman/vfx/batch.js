export const vertex=`
attribute vec4 pt,rect,info;
uniform float wide;
varying highp vec2 uv;
varying highp vec4 box,arg;
varying highp float height;
void main(){
  gl_Position=vec4(pt.x/(800.*wide),(pt.y+16.)/340.-1.,0.,1.);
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
uniform vec2 material;
uniform vec4 centers;
uniform float hush;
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
    float v=mix(y,abs(2.*y-1.),d);
    float seed=k-1.;
    float cool=smoothstep(60.,145.,b);
    float loss=smoothstep(90.,220.,b);
    // Đầu đậm của cọ 1 nằm bên trái tờ tranh. Đọc ngược để lưỡi
    // lửa vuốt về phía sau, chỉ cho vân trong lòng trượt theo thời gian.
    float u=.015+.68*(1.-x);
    float n=turbulence(vec2(u*.52+b*.0016+seed,v*.46));
    vec4 paint=tex(brush,vec2(u,.04+v*.93+.024*n));
    float streak=grain(vec2(u+.0024*b,.09+.78*v+.034*n));
    float flames=paint.a*(.75+.25*paint.r);
    float depth=.39+.27*x+.10*n+.14*streak;
    float core=1.-smoothstep(depth-.085,depth,v);
    float outer=max(core,flames);
    float ink=layers.x*outer*(1.-cool);
    float fire=layers.y*max(core,flames*.96);
    float heat=.43+seed*.22+.34*paint.r*paint.a+.17*streak+.17*(1.-v)+.047*n;
    float erosion=loss*1.54+.22*v+.12*n-.28*x-.12*streak;
    float fade=smoothstep(0.,.17,x)*(1.-smoothstep(.40,.76,erosion));
    float blade=layers.z*(1.-smoothstep(.121,.172,v))*(1.-smoothstep(36.,60.,b));
    col=mix(ramp(.13),ramp(clamp(heat-.16*cool,.35,.91)),fire);
    // Viền son ôm mép trắng để nét vẫn đọc được trên nền sáng.
    float outline=(1.-smoothstep(.018,.047,v))*(1.-night)*layers.y*(1.-d);
    col=mix(mix(col,vec3(1.),blade),ramp(.36),outline);
    a*=fade*max(max(ink,fire),blade)*(1.-smoothstep(82.,155.,b));
  }else if(k<2.5){
    float smoke=smoothstep(85.,185.,b);
    float w=grain(vec2(x*1.3-b*.002+d,.45));
    float f=1.-smoothstep(98.,220.,b);
    a*=tex(box,vec2(1.-x,y)).a*f*smoothstep(0.,.12,x)*(1.-smoothstep(.85,1.,x))*(.62+.36*w);
    col=mix(ramp(.52+.30*w+.08*sin(d+clock*15.)),vec3(.29,.22,.27),smoke);
  }else if(k<3.5){
    // Ánh hắt, không cộng sáng vào nền.
    float r=length(uv*2.-1.);
    float halo=1.-smoothstep(0.,1.,r);
    a*=halo*halo*mix(.78,1.,night);
    col=ramp(b);
  }else if(k<4.5){
    // Giữ mặt cắt trong hệ tọa độ của vật trước khi văng.
    vec2 p=(uv-.5)*vec2(1.,-d);
    float s=dot(p,vec2(-sin(b),cos(b)));
    vec2 center=(k>4.1?centers.zw:centers.xy)*vec2(1.,d);
    float j=turbulence(uv+clock*.07);
    float glow=sat(1.-length((p-center)*vec2(2.,1.9))+.12*j+.065*sin(clock*17.));
    float surface=smoothstep(.09,.6,c.r);
    col=mix(c.rrr,ramp(material.x+.61*glow),surface*(.38+.62*glow));
    if(abs(arg.y)>1.){
      float age=abs(arg.y)-2.;
      float cut=s*sign(arg.y)-age*age*1.3+.043*j*age;
      a=(1.-smoothstep(.58,1.,age))*smoothstep(-.011,.007,cut);
      col=mix(col,ramp(material.y-.5*age),1.-smoothstep(.012,.07+.05*age,abs(cut)));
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
    float lane=floor(9.*x);
    float drift=fract(sin(27.7*lane)*434.12);
    vec2 q=vec2(x*9.,y*8.+clock*(.36+.68*drift)+drift*7.);
    vec2 jitter=fract(sin(mat2(1.8,8.9,4.1,2.7)*floor(q))*352.7);
    vec2 pos=fract(q)-.21-.58*jitter;
    pos.x+=.072*sin(clock*2.+q.y+lane);
    float motes=(1.-smoothstep(.012,.055+.085*jitter.x,length(pos)))*smoothstep(.38,.96,jitter.y);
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
  }else if(k>8.95 && k<9.05){
    float rim=(1.-smoothstep(.3,1.+3.*b,d))*min(1.,b*3.);
    // 9.01–9.05: người bên đường lùi vào bóng một chút.
    col=mix(c.rgb*(1.-5.*max(0.,k-9.)),ramp(.25+.8*b),rim);
    a*=c.a;
  }else if(k>9. && k<10.){
    float w=tex(box,vec2(1.-x,y)).a;
    float rim=1.-smoothstep(.08,.38,y);
    col=mix(vec3(.22,.43,.68),vec3(1.),rim+.48*w);
    if(d<.5) col=mix(col,ramp(.7),.15*y);
    a*=max(w,rim*.69)*(1.-smoothstep(49.,152.,b))*smoothstep(0.,.33,x);
  }else if(k>=10.){
    // Đọc dọc cọ, cho thân tách thành sợi rồi xói từ đuôi.
    float seed=k-10.;
    float u=abs(2.*x-1.);
    float drift=b*.003+seed;
    float n=turbulence(vec2(x+.09*drift+.13*y,y*1.27-drift));
    float vein=grain(vec2(1.35*x+drift,y+.06*n));
    float flame=tex(brush,vec2(y,.04+.91*x+.03*n)).a;
    float depth=.165+.043*n+.061*vein+.05*flame;
    float mantle=1.-smoothstep(depth-.035,depth+.02,y);
    float strands=flame*smoothstep(.39,.74,vein+.19*n)*(1.-y);
    float erosion=smoothstep(164.,220.,b);
    float fade=1.-smoothstep(.91,1.04,y*.86+erosion*1.05+.075*n+.14*u);
    float edge=layers.z*(1.-smoothstep(.042,.057,y));
    float core=layers.y*max(mantle,strands);
    float heat=.71+.21*vein+.14*n+.06*seed-1.27*y;
    col=mix(ramp(.32),ramp(max(.36,heat)),min(1.,core*2.));
    col=mix(col,vec3(1.),edge);
    a*=fade*max(edge,max(core,layers.x*mantle))*(1.-smoothstep(207.,220.,b));
  }else{
    col=c.rrr;
    a*=c.a;
  }
  // Trên trang, thứ gì bay lên vùng chữ thì mờ đi.
  a*=1.-hush*smoothstep(275.,345.,height);
  gl_FragColor=vec4(col*a,a);
}`

// Một lượt vẽ cho mỗi phía của nhân vật.
export class Batch {
  constructor(gl,picture,map,target) {
    this.cells=map.cells
    this.data=new Float32Array(12*16384)
    this.indices=new Uint16Array(6*8192)
    this.views=[]
    this.indexViews=[]
    for(let n=256;n<=16384;n*=2){
      this.views.push(this.data.subarray(0,n*12))
      this.indexViews.push(this.indices.subarray(0,n*3))
    }
    this.runs=[]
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
    if(target){
      gl.uniform2f(gl.getUniformLocation(p,"material"),target.tint,target.edge)
      gl.uniform4f(gl.getUniformLocation(p,"centers"),target.small.fireX,target.small.fireY,
        target.large.fireX,target.large.fireY)
    }
    this.scene=gl.getUniformLocation(p,"scene")
    this.span=gl.getUniformLocation(p,"wide")
    this.quiet=gl.getUniformLocation(p,"hush")
    this.wide=1
    this.hush=0
    this.layers=gl.getUniformLocation(p,"layers")
    this.inv=gl.getUniformLocation(p,"invSize")
    this.sizes=[[1/map.width,1/map.height]]
    gl.uniform2f(this.inv,...this.sizes[0])
    const r=this.cells.ink
    gl.uniform4f(gl.getUniformLocation(p,"brush"),r.x,r.y,r.w,r.h)
    for(let i=0;i<8;i++){
      const f=this.cells["fire"+i]||r
      gl.uniform4f(gl.getUniformLocation(p,"frames["+i+"]"),f.x,f.y,f.w,f.h)
    }
    this.texture=this.upload(picture)
    this.textures=[this.texture]
    this.buffer=gl.createBuffer()
    this.elements=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER,this.data.byteLength,gl.STREAM_DRAW)
  }
  // Trang thứ hai: người và vật cản của màn đang chạy.
  sheet(picture,width,height){
    const gl=this.gl
    if(!gl) return
    if(this.textures[1]) gl.deleteTexture(this.textures[1])
    this.textures[1]=picture?this.upload(picture):undefined
    this.sizes[1]=[1/width,1/height]
  }
  upload(picture){
    const gl=this.gl, texture=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture)
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
    return texture
  }
  reset(){ this.count=this.used=this.runs.length=this.page=0 }
  // Đổi trang ảnh giữa chừng thì ngắt lượt vẽ ở đây, thứ tự trước sau giữ nguyên.
  turn(page){
    this.runs.push(this.page,this.used)
    this.page=page
  }
  pair(x0,y0,x1,y1,u,kind,b,d,r,join,alpha=1) {
    const p=this.data,i=this.count
    if(i+2>16384) throw RangeError("VFX vertex budget")
    if((r.sheet|0)!==this.page) this.turn(r.sheet|0)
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
  // Uốn theo gió: gốc đứng yên, ngọn lệch nhiều nhất. top=true khi vật treo từ trên.
  bend(r,x,y,w,h,sway,top=false,strips=4) {
    const at=v=>sway*(top?v*v:(1-v)*(1-v))
    for(let i=0;i<strips;i++){
      const a=i/strips,b=(i+1)/strips, p=at(a),q=at(b), ya=h*(.5-a),yb=h*(.5-b)
      this.polygon({r,x,y,rot:0,poly:[[p-w/2,ya,0,a,0],[p+w/2,ya,1,a,0],[q+w/2,yb,1,b,0],[q-w/2,yb,0,b,0]]},0,1)
    }
  }
  polygon(p,fade,alpha){
    const data=this.data, first=this.count, r=p.r
    if(first+p.poly.length>16384) throw RangeError("VFX vertex budget")
    if((r.sheet|0)!==this.page) this.turn(r.sheet|0)
    const c=Math.cos(p.rot),s=Math.sin(p.rot)
    for(const v of p.poly){
      const i=this.count++, k=i*12
      data[k]=p.x+v[0]*c-v[1]*s; data[k+1]=p.y+v[0]*s+v[1]*c
      data[k+2]=v[2]; data[k+3]=v[3]
      data[k+4]=r.x; data[k+5]=r.y; data[k+6]=r.w; data[k+7]=r.h
      data[k+8]=p.tone??9; data[k+9]=alpha; data[k+10]=fade; data[k+11]=v[4]
      if(i>first+1){
        this.indices[this.used++]=first
        this.indices[this.used++]=i-1
        this.indices[this.used++]=i
      }
    }
  }
  flush(time,flow,night,mask) {
    const g=this.gl
    if(!g || !this.used) return
    g.useProgram(this.program)
    g.uniform1f(this.span,this.wide)
    g.uniform1f(this.quiet,this.hush)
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
    g.bufferData(g.ELEMENT_ARRAY_BUFFER,this.indexViews[v],g.STREAM_DRAW)
    for(let i=0;i<3;i++){
      const loc=this.attrs[i]
      g.enableVertexAttribArray(loc)
      g.vertexAttribPointer(loc,4,g.FLOAT,false,48,i*16)
    }
    let from=0
    this.turn(0)
    for(let i=0;i<this.runs.length;i+=2){
      const page=this.runs[i], to=this.runs[i+1]
      if(to>from && this.textures[page]){
        g.bindTexture(g.TEXTURE_2D,this.textures[page])
        g.uniform2f(this.inv,...this.sizes[page])
        g.drawElements(g.TRIANGLES,to-from,g.UNSIGNED_SHORT,from*2)
      }
      from=to
    }
  }
  dispose(){
    const g=this.gl
    if(!g) return
    for(const loc of this.attrs) g.disableVertexAttribArray(loc)
    g.deleteProgram(this.program)
    for(const t of this.textures) if(t) g.deleteTexture(t)
    g.deleteBuffer(this.elements)
    g.deleteBuffer(this.buffer)
  }
}
