import { playTemplate } from '../core/player.js';
import { luminousPass, ramp } from '../core/light.js';

// 072 · 伊什塔尔。坐标以 1280 × 720 视口中心为原点。金星云纹来自本地 PNG。
const texture = new URL('../media/072-venus.png', import.meta.url).href;
const defaults = { id: 'ishtar_venus', mainColor: '#FFB53C', subColor: '#FFF0AC', durationMs: 4400 };
const muzzle = { x: -102.4, y: -43.2 };
const impactPoint = { x: 360, y: 164 };
const dx = impactPoint.x - muzzle.x, dy = impactPoint.y - muzzle.y;
const distance = Math.hypot(dx, dy), angle = Math.atan2(dy, dx);
const degrees = angle * 180 / Math.PI, tailMax = 182;
// 4.4 秒下，拉弦 1.47 秒，保持张力 0.53 秒，飞行 0.255 秒。
const drawStart = .135, fullDraw = .47, release = .59, strike = .648;
const tau = Math.PI * 2;
const lerp = (a,b,t) => a + (b-a)*t;
const pulse = (t,a,b,c,d) => ramp(a,b,t) * (1-ramp(c,d,t));
const put = (el,transform,opacity) => {
  el.setAttribute('transform',transform);
  if(opacity!==undefined)el.setAttribute('opacity',opacity);
};

export function play(container,opts={}) {
  return playTemplate(container,opts,defaults,drawVenus);
}

function pose(t) {
  const draw = ramp(drawStart, fullDraw, t);
  const focus = ramp(.195, fullDraw, t);
  const charge = ramp(fullDraw, release, t);
  const flight = Math.min(1, Math.max(0, (t-release)/(strike-release))) ** 1.18;
  const enter = ramp(0, .148, t);
  const snap = pulse(t, release, release+.014, release+.017, strike+.012);
  const burst = pulse(t, strike, strike+.014, strike+.032, .843);
  const fade = ramp(strike, strike+.037, t);
  const x = lerp(135-26*enter, muzzle.x, focus) + flight*dx;
  const y = lerp(-67-17*enter, muzzle.y, focus) - 35*Math.sin(Math.PI*focus) + flight*dy;
  const r = (155+53*enter)*(1-.67*focus)*(1-.67*flight)*(1-fade);
  const recoil = -26*snap - 96*ramp(strike, .77, t);
  return {x, y, r, draw, charge, flight, snap, burst, recoil, near:pulse(t,0,.1,strike,strike+.034)};
}

function makeOrbits({group,path,ring,add,main,sub},rear,fore) {
  const stars=group(rear),circles=group(rear),rim=group(fore);
  for(let j=0;j<4;j++)add(stars,'ellipse',{
    rx:351+j*105,ry:112+j*41,transform:`rotate(${-24+7*j})`,
    stroke:j%2?sub:main,opacity:.63-j*.081,'stroke-width':1.45,
    'stroke-dasharray':j===2?'2 5 42 3':'none'
  });
  ring(circles,108,main,.82);ring(circles,115,sub,.8,'51 2 1 2');ring(circles,118,main,2.5,'1 5.18');
  for(let i=0;i<8;i++){
    const g=group(circles,`rotate(${i*45})`);
    path(g,'M0 -125 3 -116 0 -109 -3 -116Z',{fill:sub});
    path(g,'M-12 -122 Q0 -125 12 -122',{stroke:main,'stroke-width':.8});
  }
  path(rim,'M-326 142 C-185 126 218 -29 311 -157',{stroke:sub,opacity:.67,'stroke-width':1.35});
  path(rim,'M-294 120 C-126 86 213 -54 304 -161',{stroke:main,opacity:.52,'stroke-width':.85});
  return (t,p)=>{
    const {x,y,r,near}=p,translate=`translate(${x} ${y})`;
    const orbitScale=(.55+r/290)*(1-.53*p.charge);
    put(stars,`${translate} rotate(${t*36-6+17*p.charge}) scale(${orbitScale})`,pulse(t,0,.085,release-.008,release+.026));
    put(circles,`${translate} scale(${r/100}) rotate(${t*86})`,near*(1-ramp(.605,.65,t)));
    put(rim,`${translate} rotate(${t*23}) scale(${r/178})`,pulse(t,.03,.17,.205,.359));
  };
}

function makeBow(fx,parent,metal,enamel,jewel) {
  const {group,path,add,main,sub}=fx;
  const bow=group(parent), arms=[];
  for(const sign of [-1,1]){
    const joint=group(group(bow,`scale(1 ${sign})`));
    const arm=group(joint,'translate(-152 0)'),feathers=[];
    path(arm,'M-15 4 Q-2 136 254 229 Q148 169 88 64 L24 4Z',{fill:enamel,stroke:main,'stroke-width':2});
    path(arm,'M-14 4 Q6 135 254 229 Q110 152 42 33 L10 -7Z',{fill:metal,stroke:sub,'stroke-width':1.35});
    path(arm,'M34 52 Q90 147 236 218 Q99 157 50 84Z',{fill:'#6b351e'});
    path(arm,'M16 17 Q90 160 254 229 Q122 140 79 59 L64 78Z',{fill:enamel,stroke:main,'stroke-width':2.5});
    path(arm,'M21 33 Q90 123 205 167 Q117 113 87 56 L71 66Z',{fill:metal,stroke:sub,'stroke-width':1.2});
    path(arm,'M42 47 Q87 111 169 145',{stroke:sub,'stroke-width':1.2});
    for(let i=0;i<5;i++){
      const socket=group(arm,`translate(${7+i*22+i*i*3} ${54+i*30}) rotate(${-i*3.6})`),plume=group(socket),length=102-i*8;
      path(plume,`M5 -13 L-16 8 -${length} ${27+i*3} -24 36 15 19Z`,{fill:metal,stroke:sub,'stroke-width':1.5});
      path(plume,`M-${length} ${27+i*3} -14 19 4 2 -20 30Z`,{fill:'#76351b'});
      path(plume,`M-${length} ${27+i*3} -17 17 5 -13`,{stroke:sub,'stroke-width':1.35});feathers.push(plume);
    }
    for(let j=0;j<6;j++){
      const bead=group(arm,`translate(${43+15*j+1.75*j*j} ${49+19*j}) rotate(-20)`);
      path(bead,'M0 -8 4 0 0 8 -4 0Z',{fill:'#36b9d1',stroke:sub,'stroke-width':1.1});
      path(bead,'M0 -7 0 4 -3 0Z',{fill:'#e4feff'});
    }
    arms.push({joint,feathers});
  }
  // 弓弦和箭尾共用弓轴坐标。镜像作用于整个旋转后的弓臂。
  const string=path(bow,'',{stroke:sub,'stroke-width':1.45,'stroke-linejoin':'round'});
  const gem=group(bow,'translate(-152 0)');
  for(let j=0;j<8;j++)path(group(gem,`rotate(${j*45})`),`M-5 -15 0 -${j%2?44:72} 5 -15Z`,{fill:metal,stroke:sub,'stroke-width':.9});
  add(gem,'circle',{r:37,fill:'#220f2b',stroke:main,'stroke-width':3});
  add(gem,'circle',{r:30,fill:'none',stroke:sub,'stroke-width':1,'stroke-dasharray':'5 4'});
  path(gem,'M-22 0 0 -35 22 0 0 35Z',{fill:jewel,stroke:'#fff1ae','stroke-width':2});
  path(gem,'M-22 0 0 -35 0 -5Z M0 -5 22 0 0 35Z',{fill:'#ffbcc1',opacity:.68});
  path(gem,'M-22 0 0 -5 22 0 0 35Z',{fill:'#680c32',opacity:.36});
  return (t,p)=>{
    const reveal=ramp(.055,.312,t), scale=.44+.56*reveal-.052*p.snap;
    const offsetX=-32*(1-reveal)+p.recoil, offsetY=95*(1-reveal);
    put(bow,`translate(${offsetX} ${offsetY}) scale(${scale})`,pulse(t,.055,.205,.646,.766));
    const tension=(p.draw+.045*p.charge)*(1-ramp(release,release+.021,t));
    const hinge=-37*(1-reveal)+10*tension-4*p.snap;
    for(const {joint,feathers} of arms){
      put(joint,`rotate(${hinge} -152 0)`);
      feathers.forEach((plume,i)=>{
        const open=ramp(.128+i*.025,.304+i*.022,t);
        put(plume,`rotate(${(1-open)*56-p.snap*(i+2)}) scale(${.4+.6*open})`,open);
      });
    }
    const rad=hinge*Math.PI/180;
    const tipX=-152+254*Math.cos(rad)-229*Math.sin(rad);
    const tipY=254*Math.sin(rad)+229*Math.cos(rad);
    const nock=lerp(tipX,-112,tension);
    string.setAttribute('d',`M${tipX} ${-tipY} L${nock} 0 ${tipX} ${tipY}`);
    return nock*scale+offsetX;
  };
}

function drawVenus(fx) {
  const {scene,svg,group,path,add,ring,main,sub,opts}=fx;
  const defs=svg.querySelector('defs'),prefix=defs.firstElementChild.id;
  function gradient(id,colors){
    const g=add(defs,'linearGradient',{id:`${prefix}-${id}`,x1:0,y1:0,x2:.78,y2:1});
    colors.forEach((color,i)=>add(g,'stop',{offset:i/(colors.length-1),'stop-color':color}));
    return `url(#${prefix}-${id})`;
  }
  const metal=gradient('alloy',[sub,'#b66b2c',main,'#ffed94','#95502a']);
  const enamel=gradient('enamel',['#131531','#202858','#13395a','#100f2a']);
  const jewel=gradient('ruby',['#ff9a79','#ed1736','#630629']);
  const rear=group(scene),bowAxis=group(scene,`translate(${muzzle.x} ${muzzle.y}) rotate(${degrees})`);
  const bow=makeBow(fx,bowAxis,metal,enamel,jewel),tail=group(bowAxis),shaft=group(bowAxis);
  const planet=group(scene),fore=group(scene),orbit=makeOrbits(fx,rear,fore);
  const nockedArrow=group(bowAxis);
  for(const [width,color,opacity] of [[2.9,main,.66],[1.3,sub,.98]])
    path(nockedArrow,`M-220 ${-width} L0 0 -220 ${width}Z`,{fill:color,opacity});
  path(nockedArrow,'M-218 -1.5 L-10 -1.5 0 0 -10 1.5 -218 1.5Z',{fill:'#492721'});
  path(nockedArrow,'M-213 -1 L-7 -1 0 0 -7 1 -213 1Z',{fill:sub});
  path(nockedArrow,'M0 0 -16 -7 -12 0 -16 7Z',{fill:'#fff1a8',stroke:sub,'stroke-width':.8});
  for(const sign of [-1,1])for(let j=0;j<3;j++)path(nockedArrow,`M-${174+j*10} 0 L-${192+j*10} ${sign*(8+j*1.1)}`,{stroke:main,'stroke-width':1.4});
  const half=100*512/408.35;
  add(planet,'circle',{r:99,fill:metal,opacity:.92});
  const image=add(planet,'image',{x:-half,y:-half,width:2*half,height:2*half,href:texture});
  image.addEventListener('error',()=>opts.onTextureError?.(),{once:true});
  const lock=group(fore),impact=group(scene);
  for(let i=0;i<8;i++)path(group(lock,`rotate(${i*45})`),`M-4 0 L0 -${i%2?40:67} L4 0Z`,{fill:'#fffde5'});
  ring(lock,11,sub,1.5);
  for(const [w,c,o] of [[24,main,.36],[13,main,.94],[8,sub,1],[3,'#fffefb',1]])path(tail,`M0 0 L-${tailMax} ${-w} L-${tailMax} ${w}Z`,{fill:c,opacity:o});
  for(const side of [-1,1])path(tail,`M0 0 Q-${tailMax*.46} ${side*43} -${tailMax} 0`,{stroke:sub,'stroke-width':1.15,opacity:.78});
  path(shaft,'M-2 -2 L-216 -2 -239 0 -216 2 -2 2Z',{fill:sub});
  path(shaft,'M-3 -.7 L-211 -.7',{stroke:'#fffefb','stroke-width':1.1});
  const plate=group(impact,'scale(1 .23)');
  ring(plate,204,main,7,'112 16 28 4');ring(plate,218,sub,3);ring(plate,237,sub,11,'3 9');
  for(let i=0;i<8;i++)path(group(plate,`rotate(${i*45})`),'M-52 -135 0 -205 52 -135 0 -94Z',{stroke:main,'stroke-width':3});
  const pass=luminousPass(fx,({back,front,pool,arc,light,spark})=>t=>{
    const p=pose(t),{x,y,r,draw,flight,snap,burst}=p;
    const charge=pulse(t,.28,fullDraw,release,release+.018)*(.56+.44*p.charge);
    const travel=pulse(t,release,release+.011,strike-.011,strike+.014);
    const after=pulse(t,strike,strike+.02,.731,1);
    light(back,x,y,r*1.7,r*1.7,p.near*.68);
    light(back,x+r*.62,y-r*.63,r*.85,r*.75,p.near*.59,true);
    light(back,muzzle.x-134,muzzle.y-62,257,249,.39*pulse(t,.188,.431,.57,.713));
    light(front,x+r*.703,y-r*.702,78,4,p.near*.87,true);light(front,x+r*.703,y-r*.702,6,31,p.near*.89,true);
    light(front,x,y,155,7,charge*.95,true);light(front,x,y,10,149,charge*.75,true);light(front,x,y,97,97,charge*.49+snap*.64,true);
    if(travel){back.save();back.translate(muzzle.x,muzzle.y);back.rotate(angle);const length=Math.min(tailMax,distance*flight);light(back,distance*flight-length*.56,0,length*.75,58,travel);back.restore();light(front,x,y,99,62,travel,true)}
    for(let i=0;i<3;i++){
      const life=(t-release-.003-i*.012)/.061;if(life<=0||life>=1)continue;
      const along=distance*flight*(.25+.27*i);front.save();front.translate(muzzle.x+along*Math.cos(angle),muzzle.y+along*Math.sin(angle));front.rotate(angle);
      const size=28+86*life,alpha=.77*Math.sin(life*Math.PI);arc(front,0,0,size*.285,size,0,tau,main,5,alpha*.4);arc(front,0,0,size*.285,size,0,tau,sub,1.3,alpha);arc(front,0,0,size*.32,size*1.1,-1.34,1.34,sub,1.6,alpha*.9);front.restore();
    }
    if(after){
      light(back,impactPoint.x,impactPoint.y,342,213,burst);light(front,impactPoint.x,impactPoint.y,182,121,burst,true);light(front,impactPoint.x,impactPoint.y,382,12,after,true);light(front,impactPoint.x,impactPoint.y,24,224,burst,true);
      for(let j=0;j<3;j++){const q=(t-strike-j*.028)/.229;if(q>0&&q<1){const rad=35+292*Math.sqrt(q);arc(front,impactPoint.x,impactPoint.y,rad,rad*.235,0,tau,j===1?main:sub,3.4-2.5*q,(1-q)**1.2)}}
    }
    // 最后半秒让光点向星核聚拢，箭离弦前只剩一道集中高光。
    const gather=pulse(t,.01,.19,release-.017,release);
    for(const {i,u,v,w,z,c,s,a} of pool){
      if(i%4===0){if(!gather)continue;const d=(1-draw*.63)*(1-p.charge*.82)*(295+421*u),phase=a+.83*t+p.charge*.42,px=d*Math.cos(phase),py=.44*d*Math.sin(phase);spark(x+px*.926+py*.375,y+py*.926-px*.375,s*w*12,c*w*7,1.2+2*z,gather*(.49+.4*Math.cos(v*12+17*t)),w>.6)}
      else if(i%4===1){const life=(t-release-.004-.032*u)/.078;if(life<0||life>1)continue;const d=life*(140+295*w),slope=v>.5?1:-1,sx=muzzle.x+d*dx/distance,sy=muzzle.y+d*dy/distance;spark(sx+s*18,sy+slope*(6+85*z*z)*life,-44*w,-21*w,.94+1.9*v,Math.sin(life*Math.PI)*.87,z>.47)}
      else{const q=(t-strike-.006-.046*w)/(.115+.196*u);if(q<0||q>=1)continue;const d=(1-(1-q)**2)*(56+331*z),vx=c,vy=-Math.abs(s)*(.68+.6*u),streak=(1-q)**2*(18+80*v);spark(impactPoint.x+vx*d,impactPoint.y+vy*d+q*q*185,-vx*streak,-vy*streak,1.35+v*2.55,ramp(0,.082,q)*(1-q)*after,w>.42)}
    }
  });
  return t=>{
    const p=pose(t);
    orbit(t,p);
    const nock=bow(t,p);
    put(nockedArrow,`translate(${nock+194} 0) scale(${194/220} 1)`,pulse(t,.275,.355,release,release+.013));
    put(planet,`translate(${p.x} ${p.y}) scale(${p.r/100})`,p.near);
    put(lock,`translate(${p.x} ${p.y}) rotate(${degrees+45*p.flight}) scale(${.5+.5*p.draw-.6*p.flight})`,pulse(t,.455,.546,release,.621));
    put(shaft,`translate(${distance*p.flight} 0) scale(${Math.min(1,distance*p.flight/160)} 1)`,pulse(t,.575,.594,.642,.676));
    put(tail,`translate(${distance*p.flight} 0) scale(${Math.min(1,distance*p.flight/tailMax)} ${.6+.56*p.snap+.67*p.flight})`,pulse(t,.585,.601,.649,.685));
    put(impact,`translate(${impactPoint.x} ${impactPoint.y}) scale(${.11+1.13*ramp(.648,.774,t)})`,pulse(t,strike,.672,.696,.87));
    return pass?.(t)??0;
  };
}
