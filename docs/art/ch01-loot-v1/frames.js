// 第一章 V2 品质框。坐标使用 CSS 像素，按短边决定装饰大小，底色与物品分层。
const lootFrames = (() => {
  const palette = {
    white: ['#d4d4d8','#fff9ec','#74666d'],
    green: ['#4ade80','#d5ef82','#376327'],
    blue: ['#60a5fa','#bdecff','#304a9a'],
    purple: ['#c084fc','#ffdfff','#702582'],
    gold: ['#fbbf24','#fff6b3','#b25d0a'],
    red: ['#ff3b4e','#ffab79','#97112a']
  };
  function frame(c, tier, w, h) {
    const [tone,light,dark]=palette[tier];
    const s=Math.min(w,h), m=w/2, red=tier==='red';
    const b=Math.max(1.4,Math.min(4.6,s*({white:.041,green:.05,blue:.06,purple:.053,gold:.073,red:.057}[tier])));
    const d=Math.max(4, Math.min(s,96)*({white:.18,green:.105,blue:.169,purple:.132,gold:.154,red:.15}[tier]));
    c.save();
    const p=new Path2D(), a=b*.53;
    const shape=pts=>{
      const path=new Path2D();
      for(const [x,y] of pts)path.lineTo(x,y);
      path.closePath();return path;
    };
    if(red){
      p.moveTo(m,a);
      p.lineTo(m+s*.115,s*.18);
      p.quadraticCurveTo(w-s*.24,s*.218,w-d,s*.141);
      p.quadraticCurveTo(w-s*.106,s*.239,w-a,s*.292);
      p.lineTo(w-a,h-d*1.73);p.lineTo(w-d,h-d*.79);
      p.quadraticCurveTo(m+s*.116,h-d*.75,m,h-a);
      p.quadraticCurveTo(m-s*.116,h-d*.75,d,h-d*.79);
      p.lineTo(a,h-d*1.73);p.lineTo(a,s*.292);
      p.quadraticCurveTo(s*.106,s*.239,d,s*.141);
      p.quadraticCurveTo(s*.24,s*.218,m-s*.115,s*.18);
      p.closePath();
    }else if(tier==='white'){
      p.roundRect(a,a,w-2*a,h-2*a,d);
    }else{
      p.moveTo(d,a);p.lineTo(w-d,a);p.lineTo(w-a,d);p.lineTo(w-a,h-d);
      p.lineTo(w-d,h-a);p.lineTo(d,h-a);p.lineTo(a,h-d);p.lineTo(a,d);p.closePath();
    }
    const bg=c.createRadialGradient(m,h*.42,0,m,h*.42,Math.max(w,h)*.72);
    bg.addColorStop(0,red?'#812032':'#38283b');bg.addColorStop(1,red?'#2d0718':'#130e1e');
    c.fillStyle=bg;c.fill(p);
    const edge=c.createLinearGradient(0,0,w*.72,h);
    [light,tone,dark,tone,light,tone,dark,tone].forEach((v,i)=>edge.addColorStop([0,.17,.35,.51,.58,.63,.88,1][i],v));
    c.lineJoin='round';c.lineWidth=b;c.strokeStyle=edge;c.stroke(p);
    c.save();c.clip(p);
    c.lineWidth=Math.max(.7,b*.24);c.strokeStyle='#ffffff80';c.stroke(p);
    if(tier!=='white'&&!red){
      for(const x of [0,w])for(const y of [0,h]){
        c.save();c.translate(x,y);c.scale(x?-1:1,y?-1:1);
        c.fillStyle=!x&&!y?light:'#ffebbc69';
        c.fill(shape([[0,d],[d,0],[d+b,b],[b,d+b]]));
        if(tier==='purple'){
          c.fillStyle='#ffe290';
          c.fill(shape([[b,d+b],[d+b,b],[d+2.2*b,b],[b,d+2.2*b]]));
        }
        c.restore();
      }
    }
    c.restore();
    if(red){
      const cy=s*.176,r=s*.099;
      const star=shape([[m,cy-r],[m+r*.27,cy-r*.27],[m+r*.69,cy],[m+r*.27,cy+r*.27],
        [m,cy+r],[m-r*.27,cy+r*.27],[m-r*.69,cy],[m-r*.27,cy-r*.27]]);
      c.fillStyle='#ffbc2c';c.fill(star);c.clip(star);
      c.fillStyle='#fff4b0';c.fillRect(m-r,0,r,s*.28);
    }
    c.restore();
  }
  return {frame,palette};
})();
