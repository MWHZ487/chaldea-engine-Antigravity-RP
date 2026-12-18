import { playTemplate } from '../core/player.js';
import { randomSource, glowSprite, glow, ramp } from '../core/light.js';

const beam = { id: 'beam', mainColor: '#28B8FF', subColor: '#FFF3BA', durationMs: 2800 };
export function play(container, opts = {}) {
  return playTemplate(container, opts, beam, drawBeam);
}

function drawBeam({scene,svg,group,path,ring,animate,main,sub,halo,canvas,opts}) {
  const axis=group(scene,'translate(-337 49) rotate(-8)');
  // 透视星盘：外层以十六个刻度扇区分节，内层反向旋转，留出中心通道。
  for(const [x,r,squash,spin] of [[-45,232,.56,73],[36,161,.43,-135]]){
    const gate=group(group(axis,`translate(${x} 0) scale(${squash} 1)`));
    const dial=group(gate);
    ring(dial,r,main,8,'73 5 7 5').setAttribute('opacity',.62);
    ring(dial,r+6,sub,1.5);ring(dial,r-8,'white',1.4);
    ring(dial,r-19,sub,9,'1.6 5.8');ring(dial,r-37,main,3);
    ring(dial,r*.56,sub,2,'52 8');ring(dial,r*.52,main,4);
    const marks=group(dial,`scale(${r/220})`);
    for(let j=0;j<16;j++){
      const sector=group(marks,`rotate(${22.5*j})`);
      path(sector,'M-31 -173 L0 -124 31 -173 M-15 -179 L0 -153 15 -179', {stroke:main,'stroke-width':2});
      path(sector,'M-6 -183 L0 -199 6 -183 0 -162Z',{fill:sub});
      if(j%2)continue;
      path(sector,'M0 -207 L-12 -228 0 -263 12 -228Z M0 -220 L-6 -229 0 -249 6 -229Z',{
        fill:sub,'fill-rule':'evenodd',stroke:main,'stroke-width':1.2
      });
      path(sector,'M-127 -127 L0 -82 127 -127 M-24 -221 L0 -238 24 -221',{stroke:sub,'stroke-width':1.6});
    }
    animate(dial,0,.9,[{transform:'rotate(0deg)'},{transform:`rotate(${spin}deg)`}]);
    animate(gate,x<0?0:.06,.9,[
      {transform:'scale(.1)',opacity:0},{transform:'scale(1.06)',opacity:1,offset:.24},
      {transform:'scale(.77)',opacity:1,offset:.385},{transform:'scale(1.05)',opacity:1,offset:.47},
      {transform:'scale(.93)',opacity:.8,offset:.78},{transform:'scale(1.29)',opacity:0}
    ]);
  }
  const source=group(axis);
  halo(source,168);halo(source,245,12);
  path(source,'M-84 0 -9 -9 0 -107 9 -9 84 0 9 9 0 107 -9 9Z',{fill:'white'});
  animate(source,0,.87,[{transform:'scale(0)'},{transform:'scale(1)',offset:.31},
    {transform:'scale(.32)',offset:.403},{transform:'scale(1.52)',offset:.46},{transform:'scale(.95)',offset:.8},{transform:'scale(0)'}]);
  const body=group(axis);
  for(const [w,fill,opacity] of [[94,main,.33],[70,main,.87],[47,sub,.93],[33,'white',1]]){
    path(body,`M0 0 Q38 ${-w*.81} 315 ${-w*.68} L1740 ${-w*1.3} V${w*1.3} L315 ${w*.68} Q38 ${w*.81} 0 0Z`,{fill,opacity});
  }
  animate(body,.337,.86,[{transform:'scale(0,.025)'},{transform:'scale(1,.035)',offset:.087},
    {transform:'scale(1,.08)',offset:.12},{transform:'scale(1,1.56)',offset:.19},
    {transform:'scale(1,.84)',offset:.29},{transform:'scale(1,1.04)',offset:.51},
    {transform:'scale(1,1.24)',offset:.63},{transform:'scale(1,.62)',offset:.765},
    {transform:'scale(1,.022)',offset:.89},{transform:'scale(1,0)'}]);
  if(opts.svg===false)svg.style.visibility='hidden';
  if(opts.canvas===false)return;
  const [density,width]=({low:[.32,960],medium:[.65,1440],high:[1,1920]})[opts.quality]??[.65,1440];
  const back=canvas(true,width),front=canvas(false,width);
  if(!back||!front){svg.style.visibility='visible';return}
  const rng=randomSource(opts.seed??137);
  const blue=glowSprite(svg.ownerDocument,main),gold=glowSprite(svg.ownerDocument,sub,true);
  const particles=[];
  // 吸积、抛射、束流、余烬。不同档位截取同一个粒子池，主运动保持一致。
  for(const [type,n] of [[0,510],[1,670],[2,570],[3,320]]){
    for(let i=0;i<n;i++){
      const a=rng()*Math.PI*2;
      const start=[rng()*.27-.045,.373+rng()*.066,.375+rng()*.34,.57+rng()*.24][type];
      const life=[.113+rng()*.072,.13+rng()*.28,.065+rng()*.089,.13+rng()*.22][type];
      const p={type,start,life,c:Math.cos(a),s:Math.sin(a),u:rng(),v:rng(),w:rng(),warm:rng()<.41};
      if(i<n*density)particles.push(p);
    }
  }
  const rays=Array.from({length:58},()=>[rng()*6.283,100+rng()*625,.3+rng()**4*10]);
  const tau=Math.PI*2;
  return t=>{
    const charge=ramp(0,.27,t)*(1-ramp(.29,.357,t));
    const flash=ramp(.365,.407,t)*(1-ramp(.407,.545,t));
    const power=ramp(.367,.424,t)*(1-ramp(.697,.827,t));
    const echo=ramp(.568,.664,t)*(1-ramp(.664,.755,t));
    const fade=1-ramp(.845,1,t);
    for(const ctx of [back,front]){
      ctx.save();ctx.translate(-337,49);ctx.rotate(-8*Math.PI/180);ctx.globalCompositeOperation='lighter';
    }
    glow(back,blue,0,0,356,356,.53*charge+.85*power);
    glow(back,blue,496,0,936,244+72*flash,.93*power);
    glow(back,gold,550,0,810,128,.6*power);
    glow(back,blue,0,0,680,540,.64*flash);
    glow(back,gold,0,0,435,306,.78*flash+.38*echo);
    for(const [a,len,w] of rays){
      const intensity=.34*charge+.77*flash+.26*echo;
      if(intensity<.01)break;
      back.save();back.rotate(a+.18*t);back.globalAlpha=intensity*(.5+w*.035);
      back.fillStyle=w>3?main:sub;back.beginPath();back.moveTo(18,-w);
      back.lineTo(len*(.35+flash*.68),0);back.lineTo(18,w);back.fill();back.restore();
    }
    if(power>0){
      // 两侧的细丝有不同波速和振幅，避免整束光像刚性矩形一样平移。
      for(let j=0;j<16;j++){
        const sign=j%2?1:-1;
        front.strokeStyle=j%3?main:sub;front.globalAlpha=power*(.38+.16*(j%4));front.lineWidth=1+j%4;
        front.beginPath();front.moveTo(0,0);
        for(let x=22;x<=1640;x+=22){
          const y=(33+4*j+12*Math.sin(x*.013-57*t+j)+6*Math.sin(x*.039-86*t+j*4))*(1-Math.exp(-x/98));
          front.lineTo(x,sign*y*(.7+.00045*x)*power);
        }
        front.stroke();
      }
      for(let i=0;i<4;i++){
        const k=(t-.374-i*.082)/.225;
        if(k<=0||k>=1)continue;
        const x=25+k*1050, r=60+224*Math.sqrt(k);
        for(let j=0;j<3;j++){
          front.strokeStyle=j===1?sub:main;front.lineWidth=[11,2.8,1][j];
          front.globalAlpha=Math.sin(k*Math.PI)*[.28,.97,.7][j];
          front.beginPath();front.ellipse(x-j*9,0,r*.26,r+j*5,0,0,tau);front.stroke();
        }
      }
    }
    let alive=0;
    for(const p of particles){
      const k=(t-p.start)/p.life;
      if(k<=0||k>=1||!fade)continue;
      let x,y,dx,dy;
      const {u,v,w,c,s,type,warm}=p;
      if(type===0){
        const d=(1-k*k)*(105+u*365);
        x=c*d-s*58*(1-k);y=s*d+c*58*(1-k);dx=c*k*42;dy=s*k*42;
      }else if(type===1){
        const d=(1-(1-k)**3)*(100+u*620);
        x=c*d+80*k;y=s*d+82*k*k;dx=-c*68*(1-k)**2;dy=-s*68*(1-k)**2;
      }else if(type===2){
        x=k*1410;y=(v>.5?1:-1)*(31+u*u*143)*(.5+k);dx=-Math.min(x,25+184*w);dy=-y*.08;
      }else{
        x=u*1250-125+89*k*c;y=s*(38+138*v)-k*149+17*Math.sin(k*8+u*24);dx=-c*4;dy=6;
      }
      alive++;
      const alpha=Math.min(1,k*8)*(1-k**2)*fade*(.47+.53*w)*(type===0?ramp(0,.07,t):1);
      front.globalAlpha=alpha;front.strokeStyle=warm?sub:main;front.lineWidth=.55+2*w*w;
      front.beginPath();front.moveTo(x,y);front.lineTo(x+dx,y+dy);front.stroke();
      const size=2+8*w*w;
      glow(front,warm?gold:blue,x,y,size,size,alpha);
      if(w>.75){front.globalAlpha=alpha;front.fillStyle='white';front.fillRect(x-1,y-1,2,2)}
    }
    const flare=charge*.65+flash+power*.46+echo*.44;
    glow(front,gold,0,0,280,28,flare);glow(front,blue,0,0,32,286,flare);
    glow(front,gold,0,0,119,119,flare);
    front.restore();back.restore();
    return alive;
  };
}
