// Đơn vị vận tốc là chiều cao tranh mỗi giây. Trục Y hướng xuống.
// Cùng hạt và cùng mốc thời gian giữa các màn. Chỉ bản quay đặt hạt cố định.
const seed = new URLSearchParams(location.search).has('capture') ? 316 : crypto.getRandomValues(new Uint32Array(1))[0]
function random(i) {
  let x = Math.imul((i + seed) | 0, 0x9e3779b1)
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad)
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97)
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296
}
function noise(t, lane) {
  const i = Math.floor(t), x = t-i, k = i+lane*97457
  return 2*(random(k)+(random(k+1)-random(k))*x*x*x*(10+x*(6*x-15)))-1
}
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const pulse=x=>ease(x*2.6)*ease((1-x)*1.62)
const width=64
export function weather(gl, start, lazy=false) {
  const data=new Float32Array(width*4)
  const field=gl.createTexture()
  gl.activeTexture(gl.TEXTURE8)
  gl.bindTexture(gl.TEXTURE_2D,field)
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,width,1)
  for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  let previous=-100, next=2+random(11)*3, gust=0
  let tab=-100, choose=-100, tx=.5,ty=.5, vx=.5,vy=.5
  let startGlow=4+random(23)*2, duration=3+2*random(24), path=0, count=0
  const interval=i=>8+2*random(i)
  let nextGlow=startGlow+interval(25), queued=0
  function glow(t) {
    path=(path+1+Math.floor(2*random(800+count)))%3
    startGlow=t
    duration=3+2*random(500+(++count))
    nextGlow=t+interval(900+count)
  }
  function update(t,dt){
    while(t>=next){
      previous=next
      next+=7+13*random(200+(++gust))
    }
    while(t>=nextGlow)glow(nextGlow)
    if(queued&&t>startGlow+duration){queued--;glow(t)}
    const dir=random(400+gust)>.48?1:-1
    for(let i=0;i<width;i++){
      const x=(i+.5)/width, s=t-1.67*x
      const rush=pulse((t-previous-(dir>0?x:1-x)*1.67)/3.4)*dir
      const sweep=pulse((s-tab)/1.18)
      const reach=pulse((t-choose-Math.abs(vx-x)*.64)/1.3)
      const air=.039*noise(.28*s,1)+.023*noise(.74*s,2)+.009*noise(1.45*s,3)
      const wind=air+rush*.102+sweep*.064
      data[4*i]=wind
      data[4*i+1]=.018*noise(s*.43,4)-.016*Math.abs(rush)
      data[4*i+2]=.68+.24*noise(.72*s+5*x,6)+.17*noise(2.05*s+15*x,7)
      data[4*i+3]=reach
    }
    if(!lazy)upload()
    vx+=(tx-vx)*(1-Math.exp(-dt*6))
    vy+=(ty-vy)*(1-Math.exp(-dt*6))
  }
  // Only the active fluid pass samples this texture. The cloth uses data directly.
  function upload(){
    gl.activeTexture(gl.TEXTURE8)
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,1,gl.RGBA,gl.FLOAT,data)
  }
  update(start,0)
  return {update,data,
    glint(t){return [(t-startGlow)/duration,path,duration]},
    tab(t){if(t-tab>1.18)tab=t},
    choose(t,x,y){tx=x;ty=y;if(t-choose>.86)choose=t},
    buy(t){if(t<startGlow||t>=startGlow+duration)glow(t);else queued++},
    aim(pass){if(lazy)upload();gl.uniform2f(pass.aim,vx,vy)}
  }
}

// Tấm vải căng hai mép, ghim trên xà. Lò xo theo sợi dọc và sợi ngang.
export function fabric(gl,pass){
  const w=64,h=36,z=new Float32Array(w*h),v=z.slice()
  gl.useProgram(pass.program)
  gl.uniform1i(pass.fabric,14)
  gl.activeTexture(gl.TEXTURE14)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.R16F,w,h)
  for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
  return (dt,wind,upload=true)=>{
    const n=Math.ceil(dt/.012),step=dt/n
    for(let j=0;j<n;j++){
      for(let y=1;y<h;y++)for(let x=1;x<w-1;x++){
        const i=y*w+x
        const tension=224*(z[i-1]+z[i+1]-2*z[i])+320*(z[i-w]+(y<h-1?z[i+w]:z[i])-2*z[i])
        const force=39*wind[4*x]+3*(wind[4*x+2]-.65)+wind[4*x+3]*2
        v[i]+=step*(tension+force*(.25+y/h)-6*z[i]-2.76*v[i])
      }
      for(let i=w;i<z.length;i++)z[i]+=step*v[i]
    }
    if(!upload)return
    gl.activeTexture(gl.TEXTURE14)
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,gl.RED,gl.FLOAT,z)
  }
}
