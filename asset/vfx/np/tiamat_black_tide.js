import { playTemplate } from '../core/player.js';
import { ramp, randomSource } from '../core/light.js';

// 084 · 提亚马特 · 反创世纪（Nega-Genesis）。舞台原点在画面中心，浪头原画朝左。
const defaults = { id:'tiamat_black_tide', mainColor:'#AD78FA', subColor:'#FFABDF', durationMs:5200 };
const pulse = (t,a,b,c,d) => ramp(a,b,t) * (1-ramp(c,d,t));
const put = (el,transform,opacity) => {
  el.setAttribute('transform',transform);
  if (opacity !== undefined) el.setAttribute('opacity',opacity);
};

export function play(container, opts = {}) {
  return playTemplate(container,opts,defaults,drawTide);
}

function paints({svg,add,main,sub}) {
  const defs=svg.querySelector('defs'), prefix=defs.firstElementChild.id;
  function gradient(name,stops,horizontal=false) {
    const id=`${prefix}-${name}`;
    const g=add(defs,'linearGradient',{id,x1:0,y1:0,x2:horizontal?1:0,y2:horizontal?0:1});
    for (const [offset,color,opacity=1] of stops) add(g,'stop',{offset,'stop-color':color,'stop-opacity':opacity});
    return `url(#${id})`;
  }
  return {
    body:gradient('ink',[[0,'#552549'],[.08,'#321531'],[.26,'#180f26'],[.57,'#09091a'],[.82,'#191129'],[1,'#09081a']]),
    roll:gradient('roll',[[0,'#6e355d'],[.12,'#351937'],[.45,'#171026'],[1,'#07081a']]),
    foil:gradient('foil',[[0,sub,.92],[.16,sub,.47],[.4,main,.31],[.64,main,.09],[1,main,0]]),
    rim:gradient('rim',[[0,main,0],[.19,main,.44],[.48,sub,.97],[.68,'#fff3f9'],[.85,sub,.9],[1,main,.33]],true),
    mirror:gradient('mirror',[[0,main,0],[.29,main,.48],[.49,sub],[.62,sub,.7],[1,main,0]],true),
    pool:gradient('pool',[[0,'#371934'],[.095,'#1d102b'],[.28,'#0b0918'],[.55,'#08091a'],[1,'#070716']]),
  };
}

// 以原画的 1344 × 756 像素坐标记录浪脊和液舌。远近潮共用一张图。
const texture = new URL('../media/084-tide.png', import.meta.url).href;
const width=1344, height=756;
const rows=[0,165,282,450,560,height];
const ridge=[[821,205],[834,145],[864,116],[889,101],[946,83],[979,93],
  [1025,82],[1070,97],[1114,131],[1160,155],[1226,214]];
// 每根挂丝的横纵坐标、伸长极限与半径。
const threads=[[853,304,79,7.1],[873,273,45,3.3],[913,241,119,5.9],[975,258,89,4.6]];
const dripRate=5.1, detach=.86;
const threadPhase=(i,far)=>i*.38+(far ? .63 : 0);

// 用连续的横截面描述翻卷。浪头先向内探，浪根留在后面，回落时前缘先拍到潮面。
// 局部横轴从右边界向内，所有剖面一起镜像。浪背裁边始终留在舞台外。
function wavePose(t,far) {
  const time=t-(far ? .035 : 0), sign=far ? 1 : -1;
  const rise=ramp(.165,.535,time), reach=ramp(.27,.61,time);
  const roll=ramp(.572,.728,time), fall=ramp(.624,.783,time);
  const weight=rise*(1-fall), dip=weight*roll;
  const depth=far ? .65 : 1;
  const sx=(.54+.445*reach+.482*roll)*(far ? .81 : 1);
  const sy=(.035+.935*weight)*depth;
  const level=207-22*rise+9*fall-(far?24:0);
  const edge=653+68*(1-rise);
  const draw=weight*(1-reach), back=far ? 66 : 0;
  const offsets=[-126*draw-112*dip,-69*draw+12*dip,-8*draw+9*dip,
    -69*roll-back,-177*roll-back,-249*roll-back];
  const bend=[0,24,57,21,0,0];
  const slices=rows.map((y,i)=>({
    x:sign*(sx*width-edge+offsets[i]*depth),
    y:level+(y-560)*sy+bend[i]*dip*depth+(y===height ? 84*(1-depth*weight) : 0)
  }));
  return {slices,xx:-sign*sx,sign,weight,depth,roll,alpha:pulse(time,.225,.315,.727,.78)};
}

function project(p,x,y) {
  const i=rows.findIndex(v=>v>y)-1;
  const a=p.slices[i],b=p.slices[i+1],u=(y-rows[i])/(rows[i+1]-rows[i]);
  return {x:a.x+(b.x-a.x)*u+p.xx*x,y:a.y+(b.y-a.y)*u};
}

function strand(p,t,i,far) {
  const [x,y,h,r]=threads[i], base=project(p,x,y);
  const phase=(t*dripRate+threadPhase(i,far))%1;
  const pull=.15+.85*ramp(0,detach,phase)*(1-ramp(detach,1,phase));
  const length=h*pull*p.weight*p.depth*(1-.56*p.roll);
  const drift=length*(.046*Math.sin(t*15+i)-p.sign*p.roll*.33);
  return {...base,drift,length,radius:Math.min(r*p.depth,length*.135)};
}

function makeTideSheet({svg,add,group,path,opts,main,sub},ink) {
  const defs=svg.querySelector('defs'), prefix=defs.firstElementChild.id;
  const id=`${prefix}-tide`, sheet=add(defs,'g',{id});
  const image=add(sheet,'image',{width,height,href:texture});
  // 文件缺失时仍保留波形，已被打断的演出不再向预览器报告错误。
  image.addEventListener('error',()=>{
    if(!svg.isConnected)return;
    image.remove();
    path(sheet,'M1344 292 C1200 200 1140 146 1065 94 C1030 60 985 103 948 81 Q866 85 829 151 C820 210 808 205 837 282 Q854 342 862 287 C883 270 866 211 909 241 C950 212 963 246 976 258 C994 224 1079 376 1003 433 C944 495 820 447 756 530 C696 598 585 554 476 756 H1344Z',{fill:ink.roll,stroke:sub,'stroke-width':1.5});
    opts.onTextureError?.();
  },{once:true});
  // 只给湿边上色，保留原画暗面的色阶。细光沿原图的褶皱流向浪尖。
  const glints=group(sheet);
  for(const [d,color,w] of [
    ['M1205 198 C1141 142 1103 178 1054 127 Q1023 96 991 98 M978 93 Q944 73 918 91 C892 107 880 91 862 122 Q825 148 841 164',sub,2.8],
    ['M1109 189 C1057 161 1024 149 979 160 Q967 156 954 161 M932 164 Q911 159 895 167 Q855 186 846 244',main,1.8],
    ['M1299 346 Q1244 326 1178 245 Q1129 177 1088 174 M1112 362 Q1088 287 1057 221',main,1.65],
    ['M841 284 Q843 309 854 310 M863 264 Q880 259 880 238 Q881 218 904 223 M1036 380 Q1029 439 952 460 T796 499',sub,1.5],
    ['M1140 314 Q1174 490 966 567 Q842 600 806 645 M998 468 C927 509 895 442 788 520',main,2.2]
  ]) path(glints,d,{stroke:color,'stroke-width':w,'stroke-linecap':'round','stroke-dasharray':'48 63 3 32 18 152 5 22'});
  const bands=rows.slice(0,-1).map((y,i)=>{
    const clip=add(defs,'clipPath',{id:`${id}-${i}`});
    // 在原画内部稍作搭接，缩放时两段之间也不会透出一条亮缝。
    path(clip,`M0 ${y-2} H${width} V${rows[i+1]+2} H0Z`,{fill:'white'});
    return `url(#${id}-${i})`;
  });
  return {href:`#${id}`,bands,glints};
}

function makeWave({scene,group,path,add,sub},sheet,far) {
  const root=group(scene), hanging=group(root);
  const parts=sheet.bands.map(clip=>add(root,'use',{href:sheet.href,'clip-path':clip}));
  const hangs=threads.map(()=>{
    const g=group(hanging);
    path(g,'M-1 -12 C-.84 9 -.1 42 -.46 73 C-.66 84 -1.4 96 0 100 C1.43 96 .6 83 .42 71 C.06 41 .67 6 1 -12Z',{fill:'#140e23'});
    path(g,'M-.81 10 Q-.03 59 -.67 83 Q.08 59 -.81 10Z M-.64 90 Q-.84 98 .19 98 Q-.39 95 -.64 90Z',{fill:sub,opacity:.87});
    return g;
  });
  return t=>{
    const p=wavePose(t,far);
    root.setAttribute('opacity',p.alpha);
    parts.forEach((el,i)=>{
      const a=p.slices[i],b=p.slices[i+1],dy=rows[i+1]-rows[i];
      const xy=(b.x-a.x)/dy, yy=(b.y-a.y)/dy;
      put(el,`matrix(${p.xx} 0 ${xy} ${yy} ${a.x-xy*rows[i]} ${a.y-yy*rows[i]})`);
    });
    hangs.forEach((el,i)=>{
      const s=strand(p,t,i,far);
      put(el,`matrix(${s.radius} 0 ${s.drift/100} ${s.length/100} ${s.x} ${s.y})`,p.weight);
    });
  };
}

// 预制不规则的潮面横截线。所有路径只创建一次，逐帧改变各层的纵深与相位。
function makeBank(fx,ink,index) {
  const {scene,group,path,main,sub}=fx, root=group(scene);
  const rand=randomSource(715+index*31), points=[];
  const surface=x=>{
    const u=x/75+index*1.67;
    return (25*Math.sin(u)+12*Math.sin(u*1.58-1.6)+5*Math.cos(u*3.9)+1.9*Math.sin(u*11))*(1-index*.12);
  };
  for (let x=-1000;x<=1000;x+=10) points.push([x,Math.round(surface(x)+rand()*4)]);
  let edge=`M${points[0].join(' ')}`;
  for (let j=1;j<points.length;j++) {
    const [x,y]=points[j-1], [x1,y1]=points[j];
    edge+=` Q${x} ${y} ${(x+x1)/2} ${(y+y1)/2}`;
  }
  path(root,`${edge} L1010 290 Q590 245 118 280 T-1010 260Z`,{fill:index===0?ink.roll:ink.pool});
  path(root,edge,{stroke:index%2?main:sub,'stroke-width':1.65,opacity:.49});
  path(root,edge,{stroke:ink.rim,'stroke-dasharray':'38 12 3 37 129 7 5 30 6 15 71 5 4 1','stroke-width':2.25,opacity:.74});
  // 反光沿局部坡度分布，宽窄随水流变化。
  for(let j=0;j<3;j++) {
    let gleams='', eddies='';
    for(let k=0;k<29;k++) {
      const x=Math.round(rand()*1790-895),w=Math.round(15+rand()**2*104);
      const h=2+Math.round(rand()*6), depth=3+j*14+rand()**2*12;
      const y=f=>Math.round(surface(x+w*f)+depth*(1+.34*f));
      gleams+=`M${x} ${y(0)} C${x+w*.25} ${y(.25)-2} ${x+w*.75} ${y(.75)} ${x+w} ${y(1)}`+
        ` C${x+w*.67} ${y(.67)+h} ${x+w*.18} ${y(.18)+h} ${x} ${y(0)}Z`;
      eddies+=`M${x} ${y(0)+8} q${Math.round(w*.17)} ${h} ${Math.round(w*.27)} ${-h*.3}`;
    }
    path(root,gleams,{fill:j===0?ink.foil:main,opacity:[.54,.11,.054][j]});
    path(root,eddies,{stroke:j===0?sub:main,'stroke-width':1.15,opacity:.38-j*.09});
  }
  return (t,rise,crash)=>{
    const lift=pulse(t,.13+index*.023,.55,.765,.9);
    const ripple=Math.sin(12*t+index*1.3);
    const x=(index%2?1:-1)*((t-.55)*(281+91*index)+51*crash);
    const y=193+rise*(-57+index*64)+lift*(15*ripple-10)-crash*(34+index*9);
    const h=.015+rise*(.42+.12*index)+lift*.46+crash*.67;
    put(root,`translate(${x} ${y}) scale(1 ${h})`,pulse(t,.085+index*.021,.21+index*.024,.805,.938-index*.009));
  };
}

// 相撞后两片薄泥向外翻，根部由前景潮面遮住，峰顶略迟于内卷的浪头。
function makeSplash({scene,group,path,sub},ink) {
  const sides=[-1,1].map(sign=>{
    const sheet=group(scene);
    const edge='M-90 64 Q-25 9 -33 -26 C-42 -55 -16 -35 -16 -84 Q-16 -121 -28 -134 C9 -127 -4 -58 43 -65 C74 -68 47 -108 99 -131 Q135 -147 127 -183 Q165 -170 133 -110 C100 -56 133 -47 157 -79 C175 -109 190 -99 213 -110 Q249 -123 280 -100 C199 -114 220 -23 294 -29 Q349 -33 383 17 T535 122';
    path(sheet,`${edge} V280 H-90Z`,{fill:ink.body});
    path(sheet,edge,{stroke:ink.rim,'stroke-width':2.3});
    path(sheet,'M-12 122 C7 34 93 35 88 -63 C92 -122 148 -116 127 -179 C171 -136 103 -105 122 -40 C143 32 222 -112 268 -102 C176 -75 249 56 384 76Z',{fill:ink.roll});
    path(sheet,'M-18 -122 C24 -49 31 -18 63 -56 Q46 8 -18 -122Z M52 -38 C97 -72 51 -93 114 -135 C78 -103 109 -78 52 -38Z M140 -23 Q202 -111 228 -108 Q200 -77 199 -56 Q193 -82 140 -23Z',{fill:ink.foil});
    path(sheet,'M136 -160 Q143 -128 124 -103 Q99 -68 128 -18 Q145 3 178 -48 Q135 38 110 -4 Q84 -61 118 -108 Q132 -133 136 -160Z M5 74 Q37 -12 87 -26 Q49 -12 36 72Z M202 -47 Q234 -9 294 -14 Q234 13 202 -47Z',{fill:ink.foil,opacity:.63});
    path(sheet,'M74 22 Q129 -23 111 -64 M173 -6 Q184 -59 238 -99 M2 37 Q3 -13 -10 -29',{stroke:sub,'stroke-width':1.25,opacity:.68});
    return t=>{
      const u=t-(sign===1 ? 0 : .012);
      const lift=pulse(u,.705,.749,.754,.836), spread=ramp(.703,.837,u);
      const scale=sign*(.23+1.08*spread);
      put(sheet,`translate(${-95+sign*47*spread} 171) scale(${scale} ${.01+lift*(sign===1?1.32:.87)})`,pulse(u,.705,.729,.791,.836));
    };
  });
  return t=>{for(const side of sides)side(t)};
}

function makeWaterline(fx,ink) {
  const {scene,group,path,halo,sub}=fx;
  const wake=group(scene), stain=group(wake), light=group(wake);
  path(stain,'M-618 4 Q-552 -3 -436 1 Q-386 1 -346 -4 Q-278 -14 -189 -6 Q-152 -2 -66 -9 Q-6 -17 98 -10 Q135 -6 202 -7 Q246 -9 276 -5 Q369 -1 475 -2 Q589 -1 664 4 Q562 6 552 10 Q502 13 385 9 Q331 6 289 12 Q143 24 64 16 Q-12 14 -89 18 Q-152 20 -185 13 Q-217 10 -292 13 Q-353 17 -380 11 Q-413 7 -618 4Z',{fill:ink.pool});
  path(stain,'M-403 8 Q-365 17 -279 11 T-139 16 M-113 18 Q-26 12 32 16 T208 16 M322 9 Q370 6 449 11',{stroke:ink.rim,'stroke-width':1.45});
  path(stain,'M-328 21 Q-295 16 -228 22 Q-270 27 -328 21Z M-196 24 Q-124 20 -76 25 Q-148 32 -196 24Z M44 26 Q102 19 181 25 Q100 30 44 26Z M274 19 Q357 14 385 18 Q316 24 274 19Z',{fill:ink.body});
  halo(light,490,37,.55); halo(light,304,6,.84);
  path(wake,'M-720 0 Q-594 -4 -403 0 T-125 -1 Q75 -6 190 0 T700 1 Q422 5 204 3 T-100 5 Q-367 7 -720 0Z',{fill:ink.mirror});
  path(wake,'M-412 3 Q-171 -1 65 2 T435 0 M-207 7 L-87 8 M123 6 L298 5',{stroke:sub,'stroke-width':1.45,'stroke-dasharray':'92 4 2 9 71 11 4 6',opacity:.9});
  return t=>{
    const late=ramp(.76,.94,t);
    const sx=ramp(.005,.155,t)*(1-.53*late);
    put(wake,`translate(0 ${185+17*late+3*Math.sin(t*17)}) scale(${sx} ${.6+late})`,.83-.7*pulse(t,.225,.34,.735,.875));
    put(stain,`scale(${.78+.22*late} ${.54+.44*late})`,.8+.13*late);
    put(light,`translate(${140*Math.sin(t*12)} 0)`,.51+.27*Math.cos(t*22));
  };
}

// 暗色珠滴用 source-over 合成，保留不透光的核心。
function makeDrops({canvas,opts,svg,main,sub}) {
  if(opts.canvas===false)return;
  const [size,n]=opts.quality==='low' ? [960,130] : opts.quality==='high' ? [1920,410] : [1440,260];
  const behind=canvas(true,size), front=canvas(false,size);
  if(!behind||!front)return;
  if(opts.svg===false)svg.style.visibility='hidden';
  const rand=randomSource(opts.seed??137), drops=[];
  for (let i=0;i<n;i++) {
    const far=rand()<.45, sign=far?1:-1, radius=1.1+rand()**3*5.6;
    const born=i%4===0 ? .708+.086*rand() : .075+.76*rand(), spray=i%4!==0&&born>.28&&born<.71&&rand()<.86;
    const u=rand(), v=rand();
    let x=sign*(640-1240*u),y=195+50*v,dx=sign*(20+120*v),dy=-90*u;
    if(spray){
      const f=u*(ridge.length-1),j=Math.floor(f),a=ridge[j],b=ridge[j+1];
      const x0=a[0]+(b[0]-a[0])*(f-j), y0=a[1]+(b[1]-a[1])*(f-j);
      const source=project(wavePose(born,far),x0,y0+v*14);
      x=source.x;y=source.y;
      dx=sign*(33+131*rand());dy=-25-416*v;
    } else if(born>.67) {
      x=-92+sign*rand()*103;y=104+38*v;dy=-66-544*u;dx=sign*(29+331*v);
    }
    drops.push({born,life:.085+.11*rand(),x,y,dx,dy,radius,back:far||i%3===0});
  }
  // 每根液丝在拉到最长、即将缩回的那一帧甩下一滴。只在初始化时计算脱离位置。
  for(const far of [true,false]) threads.forEach((_,i)=>{
    const phase=threadPhase(i,far);
    for(let k=Math.ceil(.34*dripRate+phase-detach);k<=.71*dripRate+phase-detach;k++) {
      const born=(k+detach-phase)/dripRate;
      const p=wavePose(born,far),tip=strand(p,born,i,far);
      // 脱离时保留浪尖的横向速度，随后只受重力加速下落。
      const dt=.002, prev=project(wavePose(born-dt,far),threads[i][0],threads[i][1]);
      const vx=(tip.x-prev.x)/dt, vy=(tip.y-prev.y)/dt;
      const life=.141;
      drops.push({born,life,x:tip.x+tip.drift,y:tip.y+tip.length,
        dx:vx*life*.58,dy:25+Math.max(-44,vy*life*.54),radius:tip.radius*.87,back:false});
    }
  });
  return t=>{
    if(t<=.075||t>=.956)return 0;
    let count=0;
    const visibility=pulse(t,.075,.21,.81,.956);
    for (const p of drops) {
      const age=(t-p.born)/p.life;
      if(age<=0||age>=1)continue;
      const x=p.x+p.dx*age, y=p.y+age*(p.dy+age*410);
      if(y>362||Math.abs(x)>654)continue;
      const ctx=p.back?behind:front, r=p.radius*(p.back ? .67 : .89);
      const angle=Math.atan2(-p.dx,p.dy+820*age);
      const h=r*(1+.002*Math.abs(p.dy+820*age));
      ctx.globalAlpha=pulse(age,0,.085,.67,1)*visibility*(p.back ? .77 : 1);
      ctx.fillStyle='#10091e';ctx.beginPath();ctx.ellipse(x,y,r,h,angle,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=p.back?main:sub;ctx.beginPath();ctx.ellipse(x-r*.29,y-r*.43,r*.25,r*.47,angle,0,Math.PI*2);ctx.fill();
      count++;
    }
    return count;
  };
}

function drawTide(fx) {
  fx.svg.style.overflow='hidden';
  const ink=paints(fx);
  const waterline=makeWaterline(fx,ink), distant=makeBank(fx,ink,0);
  const sheet=makeTideSheet(fx,ink);
  const left=makeWave(fx,sheet,true), right=makeWave(fx,sheet,false);
  const middle=makeBank(fx,ink,1), overrun=makeSplash(fx,ink);
  const near=[2,3].map(i=>makeBank(fx,ink,i));
  const drops=makeDrops(fx);
  return t=>{
    const rise=pulse(t,.115,.39,.745,.934), crash=pulse(t,.63,.745,.757,.875);
    sheet.glints.setAttribute('stroke-dashoffset',-t*640);
    sheet.glints.setAttribute('opacity',(.44+.16*Math.cos(18*t))*rise);
    waterline(t);distant(t,rise,crash);
    left(t);right(t);middle(t,rise,crash);overrun(t);
    for(const bank of near)bank(t,rise,crash);
    return drops?.(t)??0;
  };
}
