import { luminousPass, ramp } from "../core/light.js";
import { playTemplate } from "../core/player.js";

const slash = { id: "slash", mainColor: "#FF305D", subColor: "#FFD1A3", durationMs: 1550 };

export function play(container, opts = {}) {
  return playTemplate(container, opts, slash, drawSlash);
}

function drawSlash(fx) {
  const { scene, main, sub, group, path, ring, halo, animate } = fx;
  // 四角向内合拢，准星消失的瞬间刀锋抵达中心。
  const target = group(scene);
  ring(target, 85, main, 2, "95 38.52");
  ring(target, 72, sub, 1.5, "3 8.31");
  for (let i = 0; i < 4; i++) {
    const corner = group(target, `rotate(${i * 90})`);
    path(corner, "M-15 -112 L0 -60 15 -112 0 -95Z", { fill: main });
    path(corner, "M0 -136 V-62", { stroke: sub, "stroke-width": 2 });
  }
  animate(target, 0, .36, [
    { transform: "rotate(-65deg) scale(2.2)", opacity: 0 },
    { transform: "rotate(0deg) scale(.83)", opacity: 1, offset: .62 },
    { transform: "rotate(0deg) scale(.83)", opacity: 1, offset: .78 },
    { transform: "rotate(0deg) scale(.05)", opacity: 0 }
  ]);

  const axis = group(scene, "rotate(-24)");
  const blade = group(group(axis, "translate(-820 0)"));
  // 入刃端固定，先扫过中心，短暂停顿后两侧刃光分开消散。
  path(blade, "M0 0 Q820 -98 1640 0 Q820 43 0 0Z", { fill: main, opacity: .63 });
  path(blade, "M0 0 Q820 -37 1640 0 Q820 22 0 0Z", { fill: sub });
  path(blade, "M0 0 L801 -7 1640 0 820 5Z", { fill: "white" });
  animate(blade, .235, .91, [
    { transform: "scale(0, .15)" }, { transform: "scale(.5, .19)", offset: .13 },
    { transform: "scale(1, .27)", offset: .22 }, { transform: "scale(1, 1.7)", offset: .27 },
    { transform: "scale(1, .52)", offset: .41 }, { transform: "scale(1, .05)", offset: .7 },
    { transform: "scale(1, 0)" }
  ]);
  for (const sign of [-1, 1]) {
    const edge = group(group(axis, `scale(1 ${sign})`));
    path(edge, "M-810 0 Q-80 13 809 0 Q180 44 -810 0Z", { fill: main });
    path(edge, "M-511 11 Q-20 52 620 12", { stroke: sub, "stroke-width": 1.4 });
    animate(edge, .36, .78, [
      { transform: "translateY(0)", opacity: 0 }, { opacity: .95, offset: .1 },
      { transform: "translateY(64px)", opacity: 0 }
    ], "ease-out");
  }

  const contact = group(axis);
  halo(contact, 315, 100);
  path(contact, "M-28 -232 L10 -18 28 -45 16 0 45 197 -6 12 -27 64 -16 0Z", { fill: sub });
  path(contact, "M-223 0 L-12 -7 -17 -116 7 -7 226 0 13 5 23 142 -7 6Z", { fill: "white" });
  animate(contact, .308, .76, [
    { transform: "scale(0)" }, { transform: "scale(1.26)", offset: .12 },
    { transform: "scale(.69)", offset: .31 }, { transform: "scale(0)" }
  ]);
  const shock = group(axis);
  ring(shock, 168, main, 4);
  ring(shock, 185, sub, 1.5, "187 7");
  animate(shock, .34, .77, [
    { transform: "scale(.02, .1)", opacity: 0 }, { opacity: 1, offset: .15 },
    { transform: "scale(.56, 1.85)", opacity: 0 }
  ], "ease-out");

  for (let i = 0; i < 26; i++) {
    const angle = (i % 2) * 180 + 24 + (i * 47) % 128;
    const chip = group(group(axis, `rotate(${angle})`));
    const distance = 125 + (i * 73) % 238;
    const width = 2 + i % 5;
    path(chip, `M0 0 L${34 + (i % 5) * 11} -${width} L92 0 L67 ${width}Z`, { fill: i % 3 ? main : sub });
    const t = .32 + (i % 5) * .013;
    animate(chip, t, t + .4 + (i % 4) * .054, [
      { transform: "translateX(0) rotate(0deg) scale(.2)", opacity: 0 },
      { transform: `translateX(${distance * .47}px) rotate(0deg) scale(1)`, opacity: 1, offset: .17 },
      { transform: `translateX(${distance}px) rotate(${i % 3 ? 17 : -33}deg) scale(.07)`, opacity: 0 }
    ]);
  }

  return luminousPass(fx,({front,back,pool,light,spark,arc,tau})=>{
    return t=>{
      for(const ctx of [front,back])ctx.rotate(-24*Math.PI/180);
      const lock=ramp(0,.16,t)*(1-ramp(.25,.33,t));
      const flash=ramp(.31,.358,t)*(1-ramp(.39,.57,t));
      const edge=ramp(.315,.38,t)*(1-ramp(.43,.81,t));
      for(let j=0;j<4;j++){
        const a=j*tau/4+2*t;
        arc(front,0,0,101,101,a,a+.84,sub,2,lock*.87);
      }
      // 斜切过心后留一瞬停顿，双侧的飞屑再向画面外展开。
      const head=Math.min(1,Math.max(0,(t-.235)/.149));
      light(front,-820+1640*(head<.59?.5*head/.59:.5+.5*(head-.59)/.41),0,159,32,Math.sin(head*Math.PI),true);
      light(back,0,0,985,118,edge*.89);light(front,0,0,445,9,edge,true);
      light(back,0,0,334,292,flash);light(front,0,0,44,290,flash,true);
      const age=Math.max(0,t-.354);
      for(const p of pool){
        if(p.i%4===0){
          const k=(t-.235-p.u*.145)/.22;
          if(k<=0||k>=1)continue;
          const sign=p.i%8?-1:1;
          spark(-820+1640*p.u+100*k,sign*(k*85*p.v+5),-55*p.z,sign*-3,1+2*p.w,(1-k)*.89,true);
          continue;
        }
        const k=(age-.04*p.z)/(.15+.39*p.w);
        if(k<=0||k>=1)continue;
        const d=1-(1-k)**3, side=p.i%2?-1:1;
        const dx=p.c*(65+385*p.u),dy=side*(55+312*p.v);
        const x=dx*d+52*p.s,y=dy*d+64*k*k;
        const b=(1-k)**2*.16;
        spark(x,y,-dx*b,-dy*b,1+3*p.z,(1-k)*(.54+.44*Math.sin(p.a+k*13)),p.w>.59);
        if(p.i%17===0){
          front.fillStyle=p.w>.5?sub:main;front.globalAlpha=(1-k)*.83;
          front.save();front.translate(x,y);front.rotate(p.a+k*3);
          front.beginPath();front.moveTo(-12,0);front.lineTo(6,-3);front.lineTo(16,1);front.closePath();front.fill();front.restore();
        }
      }
    };
  });
}
