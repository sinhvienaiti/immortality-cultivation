// Work in the decoded RGB space. Store premultiplied colour: filtering against
// transparent black must not introduce another dark fringe at playback.
const clamp = x => Math.max(0, Math.min(1, x));
const byte = x => Math.round(Math.max(0, Math.min(255, x)));
export function screen(rgb, width) {
  const samples = [[], [], []];
  for (let i = 0; i < width * 8; i++)
    samples.forEach((a, k) => a.push(rgb[3*i+k]));
  const key = samples.map(a => a.sort((a,b) => a-b)[a.length >> 1]);
  if (![[0,177,64],[255,0,180]].some(c => c.every((x,k) => Math.abs(x-key[k]) < 38)))
    throw Error("Nền ngoài hai màu cho phép: " + key);
  return key;
}

export function matte(rgb, width, height, key, prior) {
  const n = width * height, plane = n * 3;
  const frame = Buffer.alloc(2 * plane);
  const pink = key?.[0] > 128;
  if (!key) {
    rgb.copy(frame);
    frame.fill(255, plane);
    return frame;
  }
  const [kr,kg,kb] = key;
  // A projection along the key hue. Ignore a small chroma noise floor.
  const excess = (r,g,b) => pink ? Math.min(r-g,(b-g)*kr/kb) : g-Math.max(r,b*.36+r*.64);
  const full = excess(kr,kg,kb);
  for (let i=0; i<plane; i+=3) {
    const r=rgb[i], g=rgb[i+1], b=rgb[i+2];
    const d=Math.max(Math.abs(r-kr), Math.abs(g-kg), Math.abs(b-kb));
    let a=clamp((full-excess(r,g,b)-4)/(full-11));
    // A light veil changes luminance even if the hue barely moves.
    a=Math.max(a,clamp((d-6)/249));
    frame[plane+i]=byte(a*255);
  }
  const stride=width*3;
  for (let i=0; i<plane; i+=3) {
    const r=rgb[i], g=rgb[i+1], b=rgb[i+2];
    let a=frame[plane+i]/255;
    if (a>0 && a<1) {
      // Estimate unmixed foreground from the nearest solid side of a boundary.
      // Keep the raw estimate for isolated filaments with no solid neighbour.
      const x=i%stride, y=i-x;
      search: for (let j=3;j<=12;j+=3) {
        for (const delta of [-j,j,-j*width,j*width]) {
          const q=i+delta;
          if (q<0 || q>=plane || (Math.abs(delta)===j && (q<y || q>=y+stride)) || frame[plane+q]<252) continue;
          const u=rgb[q]-kr,v=rgb[q+1]-kg,w=rgb[q+2]-kb;
          const t=clamp(((r-kr)*u+(g-kg)*v+(b-kb)*w)/(u*u+v*v+w*w));
          const err=Math.hypot(r-kr-t*u,g-kg-t*v,b-kb-t*w);
          a+=(t-a)*clamp(1-err/55);
          break search;
        }
      }
    }
    // Dampen only small stationary fluctuations, never drag moving edges.
    if (prior && a>0 && a<1) {
      const old=prior[plane+i]/255;
      a+=(old-a)*.68*clamp(1-Math.abs(old-a)*9);
    }
    let R=r-(1-a)*kr,G=g-(1-a)*kg,B=b-(1-a)*kb;
    if (pink) {
      const spill=Math.max(0, Math.min(R-G,B-G)-6*a);
      R-=spill; B-=spill;
    } else G=Math.min(G,Math.max(R,B)+3*a);
    const m=byte(a*255);
    frame[i]=Math.min(m,byte(R)); frame[i+1]=Math.min(m,byte(G)); frame[i+2]=Math.min(m,byte(B));
    frame[plane+i]=frame[plane+i+1]=frame[plane+i+2]=m;
  }
  return frame;
}

export function difference(a,b) {
  let rgb=0,alpha=0;
  const plane=a.length/2;
  for(let i=0;i<plane;i++) {
    rgb+=Math.abs(a[i]-b[i]);
    alpha+=Math.abs(a[plane+i]-b[plane+i]);
  }
  return [rgb,alpha].map(sum => +(sum/plane).toFixed(4));
}
export function join(frame, anchor, amount) {
  const t=amount*amount*(3-2*amount);
  if (t===1) return anchor;
  const out=Buffer.allocUnsafe(frame.length);
  for(let i=0;i<out.length;i++) out[i]=Math.round(frame[i]+(anchor[i]-frame[i])*t);
  return out;
}
