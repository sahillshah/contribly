import React, { useEffect, useRef } from "react";

// A seeded two-ink mountain print. One drawing per palette, without an animation loop.
export default function Landscape({ dark = false }) {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current.getContext("2d");
    if (!c) return;
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, 900, 260);
    let seed = 27139;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const ink = dark ? "#e0ddcb" : "#202621";
    const paper = dark ? "#191c1a" : "#f8f7f1";
    const red = "#f3552e";
    function path(points, color, width) {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      if (width) {
        c.lineWidth = width;
        c.strokeStyle = color;
        c.stroke();
      } else {
        c.fillStyle = color;
        c.fill();
      }
    }
    function rough([x,y], [u,v], amp) {
      if (Math.abs(u-x) < 1.6) return [[x,y]];
      const mid = [(x+u)/2, (y+v)/2 + amp * (rand()-.5)];
      return [...rough([x,y],mid,amp*.64), ...rough(mid,[u,v],amp*.64)];
    }
    c.fillStyle = red;
    c.beginPath();
    c.arc(621,116,85,0,Math.PI*2);
    c.fill();
    for (let i=0;i<3500;i++) {
      const x=rand()*170-85, y=rand()*170-85;
      if (x*x+y*y<7200) {
        c.fillStyle = "rgba(255,236,187,.43)";
        c.fillRect(621+x,116+y,rand()*1.8,.5);
      }
    }
    for (let i=0;i<54;i++) {
      const x=rand()*860, y=70+rand()*130;
      path([[x,y],[x+rand()*150,y]], paper, rand()*1.7);
    }
    // Draw parallel broken lines down each face, leaving the lit slopes exposed.
    function range(peaks, weight, opacity) {
      const ridge = peaks.slice(1).flatMap((pt,i) =>
        rough(peaks[i],pt,Math.min(26, (pt[0]-peaks[i][0])*.3)));
      c.globalAlpha=1;
      path([...ridge,[910,270],[0,270]],paper);
      c.save();
      c.clip();
      c.globalAlpha=opacity;
      path(ridge,ink,1.1);
      let k=0;
      for (let i=0;i<ridge.length;i++) {
        const [x,y]=ridge[i];
        while (k+2<peaks.length && peaks[k+1][0]<x) k++;
        const shade=peaks[k][1]<peaks[k+1][1];
        const local=ridge[Math.min(i+4,ridge.length-1)][1]-ridge[Math.max(i-4,0)][1];
        const strength = weight*(shade ? .96 : .22) + local*.052 + rand()*.23;
        const drift = shade ? .46 : -.83;
        for (let j=0;j<2;j++) {
          let xx=x+rand()*1.5, yy=y+rand()*3;
          const len=rand()*135+20;
          for(let t=0;t<len && yy<260;t+=5) {
            const dx=drift*4+Math.sin(yy*.16)*1.6+(rand()-.5)*3;
            if (rand()<strength)
              path([[xx,yy],[xx+dx,yy+5]],ink,.3+rand()*.95);
            xx+=dx;
            yy+=5;
          }
        }
      }
      c.restore();
    }
    range([[0,232],[202,169],[240,180],[357,102],[408,137],[480,100],[585,161],[704,115],[739,128],[849,82],[920,129]],.55,.48);
    range([[0,265],[172,216],[271,187],[356,149],[383,158],[497,59],[534,83],[568,119],[602,132],[659,181],[743,151],[808,187],[918,123]],1,1);
    range([[0,263],[165,249],[266,217],[358,194],[397,174],[427,187],[474,145],[575,209],[610,184],[645,194],[754,105],[800,152],[840,139],[911,169]],.85,.95);
    c.globalAlpha=1;
    for (const [x,y,h] of [[310,87,7],[350,60,10],[378,67,6],[414,44,5],[330,96,4]]) {
      path([[x-h,y-2],[x-3,y-2],[x,y],[x+2,y-3],[x+h,y-5],[x+2,y-1],[x,y+2],[x-4,y-1]], ink);
    }
    for (const [x,y,w] of [[205,262,.065],[660,257,.16],[688,277,.43]]) {
      const ridge=[];
      for (let u=x;u<906;u+=2) {
        const v=y-(u-x)*w+Math.sin(u*.03)*6+rand()*4;
        ridge.push([u,v]);
        const h=rand()**2*(w>.3?53:23)+4;
        for (let j=0;j<6;j++) {
          const b=h*(.04+j*.018), top=v-h+j*h*.13;
          path([[u,top],[u-b,top+h*.35],[u+b,top+h*.32]],ink);
        }
      }
      path([...ridge,[910,270],[x,270]],ink);
    }
    path([[497,61],[497,29]],ink,1.55);
    path([[498,29],[519,34],[498,39]],red);
  }, [dark]);
  return <canvas ref={ref} width="1800" height="520" aria-hidden="true" />;
}
