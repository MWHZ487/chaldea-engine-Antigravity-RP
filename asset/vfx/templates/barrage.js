import { luminousPass, ramp } from "../core/light.js";
import { playTemplate } from "../core/player.js";

const barrage = { id: "barrage", mainColor: "#FF8A32", subColor: "#FFE799", durationMs: 2500 };

export function play(container, opts = {}) {
  return playTemplate(container, opts, barrage, drawBarrage);
}

function drawBarrage(fx) {
  const { scene, main, sub, group, path, ring, halo, glint, animate } = fx;
  const shots=[];
  const gates = group(scene);
  const bolts = group(scene);
  const impacts = group(scene);
  // 三排射口由远到近。每束以独立的局部 X 轴连接射口和落点。
  const origins = [
    [-458, -40], [-277, -208], [-58, -253], [159, -224],
    [-498, 77], [-369, -110], [-173, -166], [58, -170],
    [-431, 179], [-323, 21], [-199, -59], [-55, -101]
  ];
  origins.forEach(([x, y], i) => {
    const row = Math.floor(i / 4);
    const tx = 235 + ((i * 83) % 209) - 104;
    const ty = 108 + ((i * 53) % 125) - 62;
    const length = Math.hypot(tx - x, ty - y);
    const angle = Math.atan2(ty - y, tx - x) * 180 / Math.PI;
    const axis = `translate(${x} ${y}) rotate(${angle})`;
    const open = row * .134 + (i % 4) * .022;
    const fire = open + .172;
    const hit = fire + .12 + length / 3900;

    const gate = group(group(gates, `${axis} scale(.52 1)`));
    halo(gate, 70);
    ring(gate, 35, main, 4);
    ring(gate, 42, sub, 2, "24 4 1 4");
    path(gate, "M-29 0 0 -29 29 0 0 29Z M-21 -21 H21 V21 H-21Z", { stroke: sub, "stroke-width": 1.5 });
    glint(gate, 0, 0, 25);
    ring(gate, 51, main, 3, '4 6');
    for(let j=0;j<4;j++)path(gate,'M-5 -44 0 -61 5 -44 0 -37Z',{transform:'rotate('+j*90+')',fill:sub});
    animate(gate, open, fire + .14, [
      { transform: "rotate(-75deg) scale(0)", opacity: 0 },
      { transform: "rotate(0deg) scale(1)", opacity: .88, offset: .39 },
      { transform: "rotate(18deg) scale(.84)", opacity: 1, offset: .54 },
      { transform: "rotate(30deg) scale(1.42)", opacity: 0 }
    ]);

    const shot = group(group(bolts, axis));
    const tail = Math.round(length * .48);
    shots.push({x,y,tx,ty,open,fire,hit,length,tail});
    halo(group(shot, `translate(${-tail / 2} 0)`), tail * .56, 16, .64);
    path(shot, `M-${tail} 0 L-32 -11 L0 0 L-32 11Z`, { fill: main, opacity: .73 });
    path(shot, `M-${tail} -9 L-42 -4 M-${tail - 60} 10 L-32 4`, { stroke: main, "stroke-width": 1.5 });
    path(shot, `M-${tail} 0 L-35 -3 L-47 -11 L0 0 L-47 11 L-35 3Z`, { fill: sub });
    halo(shot, 51, 19);
    path(shot, "M-136 0 L-22 -3 L7 0 L-22 3Z", { fill: "white" });
    animate(shot, fire, hit, [
      { transform: "translateX(0) scaleX(0)", opacity: 0 },
      { transform: `translateX(${tail}px) scaleX(1)`, opacity: 1, offset: .55 },
      { transform: `translateX(${length}px) scaleX(1)`, opacity: 1, offset: .94 },
      { transform: `translateX(${length}px) scaleX(0)`, opacity: 0 }
    ]);

    const flash = group(group(impacts, `translate(${tx} ${ty}) rotate(${angle})`));
    halo(flash, 95, 85);
    ring(group(flash, "scale(.55 1)"), 52, sub, 2.5, "46 9");
    for (let j = 0; j < 7; j++) {
      const reach = 42 + (i * 37 + j * 29) % 68;
      path(flash, `M0 -5 L${reach} 0 0 5Z`, {
        fill: j % 2 ? main : sub, transform: `rotate(${i * 23 + j * 51})`
      });
    }
    halo(flash, 42);
    animate(flash, hit - .025, hit + .13, [
      { transform: "scale(0)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: .19 },
      { transform: "scale(1.4)", opacity: 0 }
    ]);
  });

  // 最后一排命中后，碎光从落点向外迸散。
  const burst = group(impacts, "translate(236 105)");
  for (let i = 0; i < 19; i++) {
    const shard = group(group(burst, `rotate(${i * 137.5})`));
    path(shard, "M0 0 L59 -2 L79 0 L59 2Z", { fill: i % 3 ? sub : main });
    const start = .62 + (i % 6) * .021;
    animate(shard, start, start + .24, [
      { transform: "translateX(15px) scaleX(.2)", opacity: 0 }, { opacity: 1, offset: .16 },
      { transform: `translateX(${150 + (i * 37) % 200}px) scaleX(1.3)`, opacity: 0 }
    ], "ease-out");
  }

  return luminousPass(fx,({back,front,pool,light,spark,arc,tau})=>{
    // 取 SVG 弹头的实际关键帧，尾焰与它一起加速，到达时再引爆。
    return t=>{
      for(const shot of shots){
        const {x,y,tx,ty,fire,hit,open,length,tail}=shot;
        const k=Math.max(0,Math.min(1,(t-fire)/(hit-fire)));
        const d=k<.55?tail*k/.55:tail+(length-tail)*Math.min(1,(k-.55)/.39);
        shot.xNow=x+(tx-x)*d/length;
        shot.yNow=y+(ty-y)*d/length;
        const charge=ramp(open,fire,t)*(1-ramp(fire,fire+.1,t));
        light(back,x,y,105,105,charge*.81);
        if(k>0&&k<1){
          const strength=ramp(0,.38,k)*(1-ramp(.94,1,k));
          back.save();back.translate(shot.xNow,shot.yNow);back.rotate(Math.atan2(ty-y,tx-x));
          light(back,-d*.19,0,d*.38,25,.86*strength);
          light(back,0,0,84,33,strength,true);back.restore();
        }
        const age=(t-hit+.016)/.19;
        if(age>0&&age<1){
          const flash=ramp(0,.12,age)*(1-age)**2;
          light(back,tx,ty,182,148,flash);light(front,tx,ty,184,10,flash,true);
          arc(front,tx,ty,115*Math.sqrt(age),84*Math.sqrt(age),0,tau,sub,1.8,flash);
        }
      }
      for(const p of pool){
        const q=shots[p.i%shots.length];
        if(p.i%5<2){
          const k=(t-q.fire)/(q.hit-q.fire);
          if(k<=0||k>=1)continue;
          const lag=p.u*Math.min(.39,k), dx=q.x-q.tx, dy=q.y-q.ty;
          spark(q.xNow+dx*lag+p.c*18,q.yNow+dy*lag+p.s*18,dx*.035,dy*.035,1+p.v*2,Math.sin(k*Math.PI)*(1-p.u*.8),p.w>.55);
        }else{
          const k=(t-q.hit+.014)/(.11+.14*p.v);
          if(k<=0||k>=1)continue;
          const d=(1-(1-k)**3)*(38+192*p.u);
          spark(q.tx+d*p.c+62*k,q.ty+d*p.s+79*k*k,-p.c*33*(1-k),-p.s*33*(1-k),1+p.w*3,(1-k)*ramp(0,.08,k)*(1-ramp(.86,1,t)),p.z>.28);
        }
      }
    };
  });
}
