// 固定初值的随机序列只在创建时消耗，拖动和重放不依赖上一帧。
export function randomSource(seed) {
  let state=seed>>>0;
  return () => {
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/4294967296;
  };
}

// 烘焙小型透明辉光精灵，避免每一颗火星都触发 shadowBlur。
export function glowSprite(doc, color, hot=false) {
  const tile=doc.createElement('canvas');
  tile.width=tile.height=128;
  const ctx=tile.getContext('2d');
  const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,hot?'white':color);
  gradient.addColorStop(.09,color);
  gradient.addColorStop(1,'transparent');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  ctx.globalCompositeOperation='destination-in';
  ctx.fillRect(0,0,128,128);
  return tile;
}

export function glow(ctx,sprite,x,y,rx,ry,alpha){
  if(alpha<=0 || rx<=0 || ry<=0)return;
  ctx.globalAlpha=Math.min(1,alpha);
  ctx.drawImage(sprite,x-rx,y-ry,rx*2,ry*2);
}

export function ramp(a,b,x) {
  const f=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return f*f*(3-2*f);
}

// 在同一份 1280 × 720 坐标系里叠加粒子。随机数只在建池时消耗。
export function luminousPass({svg,canvas,opts,main,sub}, build) {
  if(opts.canvas===false)return;
  const [density,width]=({low:[.32,960],medium:[.65,1440],high:[1,1920]})[opts.quality]??[.65,1440];
  const back=canvas(true,width), front=canvas(false,width);
  if(!front||!back)return;
  if(opts.svg===false)svg.style.visibility='hidden';
  const rand=randomSource(opts.seed??137);
  const cool=glowSprite(svg.ownerDocument,main), hot=glowSprite(svg.ownerDocument,sub,true);
  const tau=2*Math.PI;
  const pool=Array.from({length:Math.round(840*density)},(_,i)=>{
    const a=tau*rand();
    return {i,a,c:Math.cos(a),s:Math.sin(a),u:rand(),v:rand(),w:rand(),z:rand()};
  });
  let count=0;
  function light(ctx,x,y,rx,ry,alpha,warm=false){
    glow(ctx,warm?hot:cool,x,y,rx,ry,alpha);
  }
  function spark(x,y,dx,dy,r,alpha,warm=false){
    if(alpha<.012)return;
    count++;
    front.globalAlpha=Math.min(1,alpha);
    front.lineWidth=Math.max(.6,r*.46);
    front.strokeStyle=warm?sub:main;
    front.beginPath();front.moveTo(x+dx,y+dy);front.lineTo(x,y);front.stroke();
    light(front,x,y,r*2.6,r*2.6,alpha*.82,warm);
    if(r>2.1){front.fillStyle='white';front.globalAlpha=Math.min(1,alpha);front.fillRect(x-r*.26,y-r*.26,r*.52,r*.52)}
  }
  function arc(ctx,x,y,rx,ry,start,end,color,thickness,alpha){
    if(alpha<=0||rx<=0||ry<=0)return;
    ctx.strokeStyle=color;ctx.lineWidth=thickness;ctx.globalAlpha=Math.min(1,alpha);
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,start,end);ctx.stroke();
  }
  const render=build({back,front,pool,light,spark,arc,tau});
  return t=>{
    count=0;
    if(t<=0||t>=1)return 0;
    back.save();front.save();
    back.globalCompositeOperation=front.globalCompositeOperation='lighter';
    render(t);
    front.restore();back.restore();
    return count;
  };
}
