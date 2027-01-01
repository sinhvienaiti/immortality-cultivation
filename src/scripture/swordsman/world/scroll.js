import { forestLayers } from "./layers.js"

// Chồng hai đầu ảnh trên 1/32 bề rộng. Qua chu kỳ, cả giá trị và
// độ dốc đều nối ở cùng một texel bên trong ảnh, kể cả ảnh NPOT.
const scrollVertex=`
attribute vec2 corner;
varying highp vec2 uv;
void main(){
  uv=vec2(.5+.5*corner.x,.5-.5*corner.y);
  gl_Position=vec4(corner,0.,1.);
}`
const scrollFragment=`
precision highp float;
varying vec2 uv;
uniform sampler2D picture;
uniform vec4 tile;
void main(){
  float a=smoothstep(.60,.645,uv.y);
  if(tile.z>1.5) a=smoothstep(.90,.97,uv.y);
  vec2 pos=vec2(uv.x,uv.y*tile.w);
  // Tranh liền dùng thử có ngọn cây ngay dưới dải sương. Giữ mẫu
  // sương đứng yên trong phần giao, tránh để lại bóng thân cây cụt.
  vec2 still=pos;
  if(tile.z<.5 && tile.y>0.) still.y=min(still.y,.55*tile.w);
  if(a==0.){
    if(tile.z>.5) discard;
    gl_FragColor=texture2D(picture,still);return;
  }
  if(tile.y==0.) {gl_FragColor=texture2D(picture,pos)*(tile.z<.5?1.:a);return;}
  float u=fract(uv.x*tile.y+tile.x)*.96875;
  vec4 c=texture2D(picture,vec2(u,pos.y));
  if(u<.03125) c=mix(texture2D(picture,vec2(u+.96875,pos.y)),c,smoothstep(0.,.03125,u));
  gl_FragColor=tile.z<.5 ? mix(texture2D(picture,still),c,a) : c*a;
}`

export class Scroll {
  constructor(gl,images={},layers=forestLayers){
    this.distance=0
    this.layers=layers.filter(l=>images[l.cell])
    this.front=this.layers.some(l=>l.front)
    if(!gl || !this.layers.length) return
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
    this.tile=g.getUniformLocation(p,"tile")
    this.corner=g.getAttribLocation(p,"corner")
    this.buffer=g.createBuffer()
    g.bindBuffer(g.ARRAY_BUFFER,this.buffer)
    g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),g.STATIC_DRAW)
    g.activeTexture(g.TEXTURE0)
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
    g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false)
    this.textures=this.layers.map(l=>{
      const tex=g.createTexture()
      g.bindTexture(g.TEXTURE_2D,tex)
      g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,images[l.cell])
      for(const k of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D,k,g.LINEAR)
      for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE)
      return tex
    })
    g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false)
  }
  travel(px){ this.distance+=px }
  phase(l){
    const x=this.distance*l.rate/((l.width||1600)*.96875)
    return x-Math.floor(x)
  }
  paint(front){
    const g=this.gl
    if(!g || (front && !this.front)) return
    g.useProgram(this.program)
    g.disable(g.DEPTH_TEST)
    g.disable(g.CULL_FACE)
    g.enable(g.BLEND)
    g.blendEquation(g.FUNC_ADD)
    g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA)
    g.activeTexture(g.TEXTURE0)
    g.bindBuffer(g.ARRAY_BUFFER,this.buffer)
    g.enableVertexAttribArray(this.corner)
    g.vertexAttribPointer(this.corner,2,g.FLOAT,false,0,0)
    for(let i=0;i<this.layers.length;i++){
      const l=this.layers[i]
      if(!!l.front!==front) continue
      g.bindTexture(g.TEXTURE_2D,this.textures[i])
      g.uniform4f(this.tile,this.phase(l),l.rate?1600/((l.width||1600)*.96875):0,front?2:i?1:0,l.crop||1)
      g.drawArrays(g.TRIANGLE_STRIP,0,4)
    }
  }
  dispose(){
    if(!this.gl) return
    this.gl.disableVertexAttribArray(this.corner)
    for(const t of this.textures) this.gl.deleteTexture(t)
    this.gl.deleteBuffer(this.buffer)
    this.gl.deleteProgram(this.program)
  }
}
