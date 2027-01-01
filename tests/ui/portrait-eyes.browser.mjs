// In a Vite page, await (await import('/tests/ui/portrait-eyes.browser.mjs')).checkEyes().
// Exercise the production mesh and shaders, changing only the camera crop.
import {playerDraw} from "../../src/ui/portrait/player-draw";
import {PlayerBody} from "../../src/ui/portrait/players";
import {bone} from "../../src/ui/portrait/body";

function link(gl,vertex,fragment) {
  const program=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  return new Proxy({program},{get:(obj,key)=>obj[key]??gl.getUniformLocation(program,key)});
}

export async function checkEyes(){
  const seed=8.22, actor=new PlayerBody("real-f7",seed);
  const zoom=6,width=120*zoom,height=100*zoom;
  const canvas=new OffscreenCanvas(width,height);
  const gl=canvas.getContext("webgl2",{antialias:false});
  const pixels=new Uint8Array(width*height*4);
  try {
    const draw=await playerDraw(gl,link,"/assets/immortality-cultivation/ui/","real-f7",undefined,seed);
    const program=gl.getParameter(gl.CURRENT_PROGRAM);
    gl.uniform4f(gl.getUniformLocation(program,"frame"),450,102,120,100);
    // Undo the head pose about the two corners. Localise the reflection
    // painted into each iris by its contrast against the dark pigment.
    function scan(x,y,left,right,slope){
      const point=(u,v)=>[u+actor.dx(bone.head,u,v),v+actor.dy(bone.head,u,v)];
      const [ax,ay]=point(left,y+slope*(left-x));
      const [bx,by]=point(right,y+slope*(right-x));
      const angle=Math.atan2(by-ay,bx-ax)-Math.atan(slope);
      const c=Math.cos(angle),s=Math.sin(angle);
      const u=x-left,v=slope*u;
      const cx=ax+c*u-s*v,cy=ay+s*u+c*v;
      let sum=0,mx=0,my=0;
      for(let j=-9;j<=9;j++)for(let i=-9;i<=9;i++){
        const px=Math.floor((cx-450)*zoom)+i,py=Math.floor((cy-102)*zoom)+j;
        const dx=(px+.5)/zoom+450-cx,dy=(py+.5)/zoom+102-cy;
        const r=Math.hypot(dx,dy);
        if(r>1.45)continue;
        const green=pixels[4*((height-1-py)*width+px)+1];
        const weight=Math.max(0,green-88)*(1-r/1.45);
        sum+=weight;
        mx+=weight*(dx*c+dy*s);
        my+=weight*(dy*c-dx*s);
      }
      return [mx/sum,my/sum,sum];
    }
    // Above each pupil, detect the skin crossing the dark lash. Read the
    // rendered pixels independently, including every partially closed frame.
    function covered(x,y){
      const px=Math.floor((x+actor.dx(bone.head,x,y)-450)*zoom);
      const py=Math.floor((y+actor.dy(bone.head,x,y)-102)*zoom);
      let red=0;
      for(let j=-1;j<=1;j++) for(let i=-2;i<=2;i++)
        red+=pixels[4*((height-1-py-j)*width+px+i)];
      return red/15>135;
    }
    // Find the dark seam at each painted corner in the rendered image.
    // Measure along the head's horizontal axis so a nod cannot mimic stretch.
    // The windows include the full vertical excursion but exclude the teeth.
    function corner(x,y){
      const cx=x+actor.dx(bone.head,x,y),cy=y+actor.dy(bone.head,x,y);
      const sin=actor.rotation(bone.head),cos=Math.sqrt(1-sin*sin);
      let sum=0,moment=0;
      const px=Math.floor((cx-450)*zoom),py=Math.floor((cy-102)*zoom);
      for(let j=py-5*zoom;j<=py+5*zoom;j++)for(let i=px-5*zoom;i<=px+5*zoom;i++){
        const dx=(i+.5)/zoom+450-cx,dy=(j+.5)/zoom+102-cy;
        const u=dx*cos+dy*sin,v=dy*cos-dx*sin;
        if(Math.abs(u)>=4 || Math.abs(v)>=4)continue;
        const red=pixels[4*((height-1-j)*width+i)];
        const weight=Math.max(0,155-red)*Math.min(1,4-Math.abs(u));
        moment+=weight*u;
        sum+=weight;
      }
      if(!(sum>0))throw Error("Missing lip corner at "+x);
      return x+moment/sum;
    }
    let minWidth=Infinity,maxWidth=0;
    let drift=0;
    const rest=[],closed=[false,false],edges=[[],[]];
    let visible=0;
    for(let n=0;n<3600;n++){
      const t=n/60;
      actor.advance(t);
      gl.clear(gl.COLOR_BUFFER_BIT);
      draw(t);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const span=corner(534,176)-corner(499,180);
      minWidth=Math.min(minWidth,span);
      maxWidth=Math.max(maxWidth,span);
      const samples=[scan(491.5,135.5,480,504,-.17),scan(531.5,130.5,525,543,-.33)];
      samples.forEach(([x,y,light],i)=>{
        if(!n)rest.push([x,y,light]);
        const [u,v,base]=rest[i];
        if(!(base>0))throw Error("Missing reference reflection "+i);
        if(actor.blink===0){
          const error=Math.hypot(x-u,y-v);
          if(!Number.isFinite(error))throw Error("Lost iris "+i+" at "+n);
          drift=Math.max(drift,error);
          visible++;
        }
        const shut=i===0?covered(492,134):covered(534,128.5);
        if(shut!==closed[i]){
          edges[i].push(n);
          closed[i]=shut;
        }
      });
    }
    const lag=Math.max(...edges[0].map((n,i)=>Math.abs(n-edges[1][i])));
    const widthChange=(maxWidth-minWidth)/minWidth;
    const result={frames:3600,visible,drift,lag,edges,minWidth,maxWidth,widthChange};
    if(!(minWidth>30 && widthChange<.01))throw Error(JSON.stringify(result));
    if(!(drift<.3 && lag<1 && edges[0].length>=10 && edges[0].length===edges[1].length))
      throw Error(JSON.stringify(result));
    return result;
  } finally {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
