// Đa giác lồi lưu UV của ảnh nguyên. Cắt tiếp trên đa giác đã xoay,
// không đọc lại ảnh từ GPU và không cấp thêm texture cho hai nửa.
function box(w,h){
  return [[-w/2,h/2,0,0],[w/2,h/2,1,0],[w/2,-h/2,1,1],[-w/2,-h/2,0,1]]
}
function clip(points,side){
  const out=[]
  let a=points.at(-1)
  for(const b of points){
    if(a[4]*b[4]<0){
      const t=a[4]/(a[4]-b[4])
      out.push(a.map((v,i)=>v+t*(b[i]-v)))
    }
    if(b[4]*side>=0) out.push(b.slice())
    a=b
  }
  return out
}
function floorHeight(p,rot){
  const c=Math.cos(rot),s=Math.sin(rot)
  let floor=0
  for(const v of p.poly) floor=Math.max(floor,-s*v[0]-c*v[1])
  return floor
}
const gravity=1680
function altitude(p,t){return p.y0+(p.vy-gravity*t/2)*t}
function landing(p){
  let lo=0, hi=(p.vy+Math.sqrt(p.vy*p.vy+2*gravity*Math.max(0,p.y0)))/gravity
  for(let i=0;i<15;i++){
    const t=(lo+hi)/2
    if(altitude(p,t)>floorHeight(p,p.rot0+p.spin*t)) lo=t
    else hi=t
  }
  return hi
}
function posePiece(p,time,distance){
  const t=Math.max(0,time-p.time)*.001
  const ground=p.land, after=Math.max(0,t-ground), bounce=Math.min(after,p.bounce)
  p.rot=p.rot0+p.spin*(Math.min(t,ground)+bounce*.43)
  p.x=p.x0-distance+p.vx*(Math.min(t,ground)+bounce*.46)
  const floor=floorHeight(p,p.rot)
  p.y=t<ground?Math.max(floor,altitude(p,t)):floor+gravity*bounce*(p.bounce-bounce)/2
  p.rest=after>=p.bounce
  return p
}
export class Cut {
  pieces=[]
  // Góc tính bằng radian, y hướng lên. Chỉ nối dài nét khi chạm ngoài ảnh.
  split(body,x,y,angle,direction,time,distance,extend=false,push=0){
    const {rot,r,w,h}=body, c=Math.cos(rot),s=Math.sin(rot)
    const nx=-Math.sin(angle),ny=Math.cos(angle)
    const pts=(body.poly||box(w,h)).map(([u,v,a,b])=>[u*c-v*s,u*s+v*c,a,b])
    const dot=(u,v)=>nx*u+ny*v
    let low=Infinity, high=-Infinity
    for(const v of pts){
      const d=dot(v[0],v[1])
      low=Math.min(low,d); high=Math.max(high,d)
    }
    let k=dot(x-body.x,y-body.y)
    if(k<=low+.001 || k>=high-.001){
      if(!extend) return
      k=0
      x=body.x; y=body.y
    }
    for(const v of pts) v[4]=dot(v[0],v[1])-k
    // Điểm trên đoạn bị cắt gần mũi kiếm nhất.
    const top=clip(pts,1), bottom=clip(pts,-1)
    const edge=top.filter(v=>Math.abs(v[4])<.00001)
    const a=edge[0],b=edge.at(-1)
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const t=Math.max(0,Math.min(1,((x-body.x-a[0])*dx+(y-body.y-a[1])*dy)/(dx*dx+dy*dy)))
    const hit=[body.x+a[0]+t*dx,body.y+a[1]+t*dy]
    if(body.poly) this.pieces.splice(this.pieces.indexOf(body),1)
    for(const side of [-1,1]){
      const poly=side>0?top:bottom
      let u=0,v=0
      for(const q of poly){u+=q[0];v+=q[1]}
      u/=poly.length; v/=poly.length
      for(const q of poly){q[0]-=u; q[1]-=v; q[4]*=side}
      const p={poly,r,w,h,time,rot0:0,spin:side*4.6,
        x0:body.x+u+distance,y0:body.y+v,
        vx:side*nx*188+Math.cos(direction)*175+push,
        vy:side*ny*188+Math.sin(direction)*135+222}
      p.land=landing(p)
      p.bounce=Math.max(.065,(gravity*p.land-p.vy)*.45/gravity)
      this.pieces.push(posePiece(p,time,distance))
    }
    while(this.pieces.length>24) this.pieces.shift()
    return hit
  }
  recut(x,y,angle,time,distance,radius=55){
    for(let i=this.pieces.length-1;i>=0;i--){
      const p=posePiece(this.pieces[i],time,distance)
      if(Math.hypot(p.x-x,p.y-y)>radius) continue
      if(this.split(p,x,y,angle,angle,time,distance)) return true
    }
    return false
  }
  draw(show,distance){
    const b=show.batch,cells=show.cells
    for(const p of this.pieces){
      posePiece(p,show.now,distance)
      if(p.x<-800-p.w-p.h) continue
      const age=show.now-p.time, fade=Math.max(0,1-age/180)
      const a=Math.atan2(p.vy-gravity*age*.001,p.vx)
      if(!p.rest) b.quad(p.r,p.x,2,p.w*.64,7,0,7,.32,.01)
      if(fade){
        const x=p.x-22*Math.cos(a),y=p.y-22*Math.sin(a)
        b.quad(cells.wind,x,y,56,9,a,9,.53*fade)
        b.quad(cells.silk,x,y,78,19,a+.15,9,.42*fade)
      }
      b.polygon(p,fade,1-.72*Math.min(1,Math.max(0,(age-210)/340)))
    }
  }
}
