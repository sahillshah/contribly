import React, { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import bands from "./landBands.json";

// Orthographic globe. Each row contains its point count and alternating land edges.
// Coastline samples derived from Natural Earth 1:110m land, naturalearthdata.com.
const tau = Math.PI * 2;
const rad = Math.PI / 180;
function location3D(lon, lat) {
  const ring = Math.cos(lat * rad);
  return [ring*Math.sin(lon*rad), Math.sin(lat*rad), ring*Math.cos(lon*rad)];
}
const land = [];
bands.forEach(([count, ...edges], row) => {
  for (let i = 0; i < edges.length; i += 2)
    for (let j = edges[i]; j < edges[i+1]; j++)
      land.push(location3D(j*360/count - 180, row*2 - 88));
});

// Illustrative links, independent of user data.
const hubs = [[-122,38],[-74,41],[-46,-23],[0,51],[13,52],[3,6],[37,-1],
  [73,19],[104,1],[140,36],[151,-34],[-99,19],[55,25],[-71,-33]].map(p=>location3D(...p));
const routes = [[0,1],[1,3],[1,2],[3,5],[4,7],[3,4],[5,6],[6,7],[7,8],
  [7,9],[8,10],[9,10],[0,11],[11,2],[2,13],[12,4],[12,7],[0,9]].map(([a,b])=>
  Array.from({length:55},(_,i)=>{
    const u=i/54;
    const p=hubs[a].map((v,j)=>v*(1-u)+hubs[b][j]*u);
    const rise=(1+Math.sin(u*Math.PI)*.22)/Math.hypot(...p);
    return p.map(x=>x*rise);
  }));

function paint(ctx,w,h,dark,time,lean) {
  const R=Math.min(h*.414,w*.245);
  const orange=dark?"#ff8554":"#df4c1c";
  const ink=dark?"#d4dfcb":"#344639";
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.translate(w*.51,h*.51);
  ctx.scale(R,R);
  const yaw=time*.095-0.68+lean*.14, tilt=.33+Math.sin(time*.26)*.055;
  const c=Math.cos(yaw),s=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
  function project([x,y,z]){
    const d=z*c-x*s;
    return [x*c+z*s,d*st-y*ct,y*st+d*ct];
  }
  function dot(x,y,r,color,alpha=1){
    ctx.globalAlpha=alpha;
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc(x,y,r,0,tau);
    ctx.fill();
  }
  function line(points,color,width,opacity) {
    ctx.globalAlpha=opacity;
    ctx.strokeStyle=color;
    ctx.lineWidth=width/R;
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.stroke();
  }
  // Registration marks and a pair of tilted satellite orbits.
  for (let j=-3;j<=3;j++) for(let i=-9;i<=9;i++){
    if(i*i+j*j<18) continue;
    const x=i*.308,y=j*.306;
    if ((i*13+j*7)%9===0){
      line([[x-.033,y],[x+.033,y]],ink,1,.46);
      line([[x,y-.033],[x,y+.033]],ink,1,.46);
    } else dot(x,y,.78/R,ink,.23);
  }
  const hoop=(i,t)=>{
    const x=(i?1.96:2.48)*Math.cos(t), z=Math.sin(t);
    return [x,.33*z+x*(i?.36:-.23),z];
  };
  function rings(front){
    for(let i=0;i<2;i++){
      const path=Array.from({length:101},(_,j)=>hoop(i,Math.PI*((front?0:1)+j/100)));
      ctx.setLineDash(i?[3,4]:[]);
      line(path,i?ink:orange,i?.85:1,front?.6:.36);
      ctx.setLineDash([]);
      const [x,y,z]=hoop(i,time*(i?-.43:.33)+(i?3.8:.5));
      if ((z>0)===front){
        dot(x,y,.071,orange,.16);dot(x,y,.038,orange);
      }
    }
  }
  rings(false);
  const gradient=ctx.createRadialGradient(-.4,-.52,.05,.04,0,1.08);
  const colors=dark?["#405244","#243329","#0c1511","#394339"]:["#fffdf4","#ecefe4","#cbd6c7","#f3e8cf"];
  [0,.65,.91,1].forEach((offset,i)=>gradient.addColorStop(offset,colors[i]));
  dot(0,0,1,gradient);
  ctx.strokeStyle=ink;ctx.globalAlpha=.48;ctx.lineWidth=1/R;ctx.stroke();
  ctx.save();
  ctx.clip();
  for(let i=-4;i<=4;i++){
    const q=i*Math.PI/10;
    const path=[];
    for(let j=0;j<=60;j++){
      const t=j*tau/60;
      path.push(project([Math.cos(q)*Math.cos(t),Math.sin(q),Math.cos(q)*Math.sin(t)]));
    }
    line(path,ink,.65,.18);
  }
  for(let i=0;i<20;i++){
    const q=i*tau/20;
    const path=[];
    for(let j=0;j<=36;j++){
      const t=(j/36-.5)*Math.PI;
      const p=project([Math.cos(t)*Math.sin(q),Math.sin(t),Math.cos(t)*Math.cos(q)]);
      if(p[2]>0) path.push(p);
    }
    line(path,ink,.65,.18);
  }
  ctx.fillStyle=orange;
  ctx.beginPath();
  for(const p of land){
    const [x,y,z]=project(p);
    if(z<0) continue;
    const r=.009+.004*z;
    ctx.moveTo(x+r,y);
    ctx.arc(x,y,r,0,tau);
  }
  ctx.globalAlpha=.98;ctx.fill();
  ctx.restore();
  for (const [i,path] of routes.entries()){
    const points=path.map(project);
    const visible=points.filter(p=>p[2]>0);
    if(visible.length<2)continue;
    line(visible,ink,1,.74);
    const [x,y,z]=points[Math.floor(((time*.38+i*.37)%1)*points.length)];
    if(z>0)dot(x,y,.019,dark?"#fffadf":"#17231b");
  }
  for (const p of hubs){
    const [x,y,z]=project(p);
    if(z<.04)continue;
    dot(x,y,.047,dark?"#12221c":"#fffdf4");
    dot(x,y,.029,ink);
  }
  rings(true);
  ctx.restore();
}

export default function Orbit({dark}) {
  const canvas=useRef(null), clock=useRef(0);
  const [paused,setPaused]=useState(()=>{
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    try { return localStorage.getItem("contribly-motion")==="paused"; }
    catch { return false; }
  });
  useEffect(()=>{
    const pref=matchMedia("(prefers-reduced-motion: reduce)");
    const reduce=()=>{ if(pref.matches)setPaused(true); };
    pref.addEventListener("change",reduce);
    return ()=>pref.removeEventListener("change",reduce);
  },[]);
  useEffect(()=>{
    const el=canvas.current, ctx=el.getContext("2d");
    if(!ctx)return;
    let frame=0,last=0,w=0,h=0,onScreen=false,lean=0,target=0;
    const draw=()=>{ if(w && h)paint(ctx,w,h,dark,clock.current,lean); };
    function tick(now){
      if(now-last>=33){
        clock.current+=Math.min(.08,(now-last)/1000);
        lean+=(target-lean)*.08;
        last=now;
        draw();
      }
      frame=requestAnimationFrame(tick);
    }
    function sync(){
      cancelAnimationFrame(frame);
      if(!paused && onScreen && !document.hidden){last=performance.now();frame=requestAnimationFrame(tick);}
    }
    const resize=new ResizeObserver(()=>{
      const scale=Math.min(2,window.devicePixelRatio||1);
      w=el.clientWidth; h=el.clientHeight;
      el.width=Math.round(w*scale);el.height=Math.round(h*scale);
      ctx.setTransform(scale,0,0,scale,0,0);
      draw();
    });
    const observer=new IntersectionObserver(([entry])=>{onScreen=entry.isIntersecting;sync();});
    resize.observe(el);observer.observe(el);
    const hero=el.closest(".sky");
    const move=e=>{target=2*(e.clientX-hero.getBoundingClientRect().left)/hero.clientWidth-1;};
    const reset=()=>{target=0;};
    hero.addEventListener("pointermove",move);
    hero.addEventListener("pointerleave",reset);
    document.addEventListener("visibilitychange",sync);
    return ()=>{
      cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();
      hero.removeEventListener("pointermove",move);hero.removeEventListener("pointerleave",reset);
      document.removeEventListener("visibilitychange",sync);
    };
  },[dark,paused]);
  return <div className="orbit">
    <canvas ref={canvas} aria-hidden="true"/>
    <button type="button" className="motion-toggle" aria-label={paused?"Play globe":"Pause globe"}
      onClick={()=>{
        try{localStorage.setItem("contribly-motion",paused?"playing":"paused");}catch{}
        setPaused(!paused);
      }}>{paused?<Play/>:<Pause/>}</button>
  </div>;
}
