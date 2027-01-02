import { Forest, horizon, weatherAt } from "./forest.js"
import { wind } from "./layers.js"

// Show và cảnh dùng chung đồng hồ, dù Stage đổi viewport giữa hai lượt vẽ.
const forestClocks=new WeakMap()
export function bindForestClock(gl,show){
  if(gl) forestClocks.set(gl,show)
}
const scrollVertex=`
attribute vec4 point,grade,style;
varying highp vec4 uv, tone, mode;
void main(){
  gl_Position=vec4(point.x/800.-1.,1.-point.y/500.,0.,1.);
  uv=vec4(point.zw,point.y,style.w);
  tone=grade;
  mode=style;
}`
const scrollFragment=`
precision highp float;
uniform sampler2D sheet0,sheet1;
uniform vec3 fog,glint,wash,calmColor;
uniform float tint;
varying vec4 uv,tone,mode;
void main(){
  // Rừng trôi liền một khối. Sau chữ chỉ tối và dịu đi, không dán cảnh tĩnh.
  float calm=smoothstep(40.,230.,uv.z)*(1.-smoothstep(470.,700.,uv.z))*mode.y;
  vec4 p=mode.x<.5?texture2D(sheet0,uv.xy):texture2D(sheet1,uv.xy);
  float alpha=p.a*tone.w;
  if(mode.z>.5) alpha*=smoothstep(0.,96.,uv.w);
  float depth=tone.x;
  vec3 paint=mix(p.rgb*tone.y*tint,fog*p.a,depth);
  if(tone.z>0.) paint=mix(paint,glint*p.a,tone.z);
  paint=mix(paint,min(calmColor*p.a,paint*wash),calm);
  gl_FragColor=vec4(paint*(alpha/max(p.a,.00001)),alpha);
}`

export class Scroll {
  constructor(gl,images={},layout={}){
    this.distance=0
    this.seed=layout.seed??1
    if(!gl || !layout.cells || !images.sheet0) return
    this.inset=layout.inset
    this.cells=layout.cells
    this.forest=new Forest(this.seed,this.cells,layout.scene)
    this.scene=this.forest.scene
    const {look}=this.scene
    const g=this.gl=gl, p=this.program=g.createProgram()
    for(const [type,code] of [[g.VERTEX_SHADER,scrollVertex],[g.FRAGMENT_SHADER,scrollFragment]]){
      const s=g.createShader(type)
      g.shaderSource(s,code)
      g.compileShader(s)
      if(!g.getShaderParameter(s,g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(s))
      g.attachShader(p,s)
      g.deleteShader(s)
    }
    g.linkProgram(p)
    if(!g.getProgramParameter(p,g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p))
    g.useProgram(p)
    for(const name of ["fog","glint","wash","calm"])
      g.uniform3fv(g.getUniformLocation(p,name==="calm"?"calmColor":name),look[name])
    g.uniform1f(g.getUniformLocation(p,"tint"),look.tint)
    this.attrs=["point","grade","style"].map(k=>g.getAttribLocation(p,k))
    this.buffer=g.createBuffer()
    this.data=new Float32Array(12*6*512)
    g.bindBuffer(g.ARRAY_BUFFER,this.buffer)
    g.bufferData(g.ARRAY_BUFFER,this.data.byteLength,g.STREAM_DRAW)
    g.activeTexture(g.TEXTURE0)
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false)
    this.sheets=[images.sheet0,images.sheet1].filter(Boolean).map((img,i)=>{
      const tex=g.createTexture()
      g.bindTexture(g.TEXTURE_2D,tex)
      g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img)
      for(const k of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D,k,g.LINEAR)
      for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE)
      return {tex,w:img.width,h:img.height}
    })
    g.uniform1i(g.getUniformLocation(p,"sheet1"),this.sheets.length-1)
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
  }
  // Lượt mới ở cùng màn: xếp lại cảnh, giữ nguyên tranh đã nạp.
  renew(seed){
    this.distance=0
    this.seed=seed
    if(!this.gl) return
    this.forest.seed=seed
    this.forest.reset()
  }
  travel(px){ this.distance+=px }
  quad(id,x,y,w,h,angle,flip,depth,tint,light,alpha,soil=false,calm=!this.inset,sway=0,top=false){
    const r=this.cells[id]
    // Mảnh đung đưa được chia ba dải để uốn cong thay vì nghiêng cứng.
    const n=sway?3:1
    if(!r || alpha<=0 || this.used+72*n>this.data.length) return
    const page=r.page||0, sheet=this.sheets[page], a=this.data
    const c=Math.cos(angle),s=Math.sin(angle)
    for(let k=0;k<6*n;k++){
      const i=k%6, u=+(i===1||i>=4), v=((k-i)/6+(i===2||i===3||i===5))/n
      const dx=(u-.5)*w+sway*(top?v*v:(1-v)*(1-v)),dy=(v-.5)*h
      let j=this.used
      a[j++]=x+w*.5+dx*c-dy*s
      a[j++]=y+h*.5+dy*c+dx*s
      a[j++]=(r.x+.5+(flip?1-u:u)*(r.w-1))/sheet.w
      a[j++]=(r.y+.5+v*(r.h-1))/sheet.h
      a[j++]=depth;a[j++]=tint;a[j++]=light;a[j++]=alpha
      a[j++]=page;a[j++]=+calm;a[j++]=+soil;a[j++]=u*w
      this.used=j
    }
  }
  part(p){
    const far=p.layer===horizon
    const depth=far?.9:p.layer===1?.78:p.layer===2?.21:p.layer===4?.13:0
    const give={plant:.085,crown:.07,tree:.012}[p.group]??0
    const sway=far?0:give*Math.min(p.h,420)*wind(this.time,p.x+this.distance*p.rate)
    this.quad(p.id,p.x,p.y,p.w,p.h,p.angle,p.flip,depth,p.tint*(p.layer===6?.42:1),
      far?.045:0,1,p.group==="soil",!far && !this.inset,sway,p.group==="crown")
  }
  atmosphere(t,state){
    const drift=this.distance*.45
    const [hx,hy]=this.hero??[576,737]
    for(let i=0;i<5;i++){
      const x=((i*493-drift)%2465+2465)%2465-820
      this.quad("mist",x,575+34*Math.sin(i+t*.12),820,345,0,i%2,.46,1,.85,.29*state.mist)
    }
    this.quad("mist",hx-485,hy-274,970,560,.04,true,0,1,1,.63*state.mist)
    this.quad("mist",hx-316,hy-209,640,412,-.08,false,0,1,1,.52)
    for(let i=0;i<25;i++){
      const x=((i*317-drift+17*Math.cos(i*7+t))%1760+1760)%1760-75
      const y=700+102*Math.sin(i*39+.64*t)
      this.quad("ember",x,y,5,6,0,false,0,1,.91,state.flies*(.5+.5*Math.sin(i*8+2*t)))
    }
    if(state.rain>0) for(let i=0;i<46;i++){
      const p=(i*.618+t*(1.2+.1*(i%5)))%1
      this.quad("spark",(i*379)%1720-84*p,575+p*290,16,1.6,-1.26,false,0,1,.8,.34*state.rain*Math.sin(p*Math.PI))
    }
    const u=state.age/4
    if(u>=1) return
    const falling=state.event==="gust"
    const event={flock:"crow",gust:this.scene.weather.fall,beast:"beast",flash:"flash"}[state.event]
    if(!event || !this.cells[event]) return
    const n=event==="crow"?6:falling?17:1
    for(let i=0;i<n;i++){
      const bird=event==="crow" && this.cells.crow2 && Math.sin(t*14+i)>0
      const id=bird?"crow2":event, r=this.cells[id]
      const w=falling?25:event==="crow"?76:370
      this.quad(id,1690-2240*u+i*21,640+54*Math.sin(i*7+u*5),w,w*r.h/r.w,
        falling?t*4+i:0,false,.45,1,0,.86*Math.sin(u*Math.PI))
    }
  }
  paint(front){
    const g=this.gl
    if(!g) return
    this.used=0
    if(!front){
      const clock=forestClocks.get(g)
      this.time=clock?.now??this.distance*1000/876
      const t=this.time/1000
      const state=weatherAt(this.seed,t,clock?.streak)
      const {look,weather}=this.scene
      state.moon*=look.moon
      state.mist*=look.mist
      state.flies*=weather.flies
      state.rain*=weather.rain
      g.clearColor(...look.clear,1)
      g.clear(g.COLOR_BUFFER_BIT)
      this.visible=this.forest.at(this.distance)
      this.quad("sky",0,0,1600,1000,0,false,.43,1,0,1)
      this.quad("mist",190,-235,1260,520,0,false,0,1,.6,state.moon*.32)
      this.quad("moon",966,14,125,125,0,false,.3,1,0,state.moon)
      for(const p of this.visible) if(p.layer<3 || p.layer===horizon) this.part(p)
      this.atmosphere(t,state)
      for(const p of this.visible) if(p.layer>3 && p.layer<6) this.part(p)
    }else{
      for(const p of this.visible) if(p.layer===6) this.part(p)
    }
    if(!this.used) return
    g.useProgram(this.program)
    g.disable(g.DEPTH_TEST)
    g.disable(g.CULL_FACE)
    g.enable(g.BLEND)
    g.blendEquation(g.FUNC_ADD)
    g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA)
    for(let i=this.sheets.length-1;i>=0;i--){
      g.activeTexture(g.TEXTURE0+i)
      g.bindTexture(g.TEXTURE_2D,this.sheets[i].tex)
    }
    g.bindBuffer(g.ARRAY_BUFFER,this.buffer)
    g.bufferSubData(g.ARRAY_BUFFER,0,this.data.subarray(0,this.used))
    for(let i=0;i<3;i++){
      g.enableVertexAttribArray(this.attrs[i])
      g.vertexAttribPointer(this.attrs[i],4,g.FLOAT,false,48,i*16)
    }
    g.drawArrays(g.TRIANGLES,0,this.used/12)
  }
  dispose(){
    if(!this.gl) return
    for(const attr of this.attrs) this.gl.disableVertexAttribArray(attr)
    for(const {tex} of this.sheets) this.gl.deleteTexture(tex)
    this.gl.deleteBuffer(this.buffer)
    this.gl.deleteProgram(this.program)
  }
}
