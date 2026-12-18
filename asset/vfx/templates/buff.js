import { luminousPass, ramp } from "../core/light.js";
import { playTemplate } from "../core/player.js";

const buff = { id: "buff", mainColor: "#32E5B0", subColor: "#FFE598", durationMs: 2700 };

export function play(container, opts = {}) {
  return playTemplate(container, opts, buff, drawBuff);
}

function drawBuff(fx) {
  const { scene, main, sub, group, path, ring, halo, glint, animate } = fx;
  const base = group(scene, "translate(0 181)");
  const pool = group(group(base, "scale(1 .21)"));
  halo(pool, 357, 357, .84);
  ring(pool, 270, main, 5);
  ring(pool, 295, sub, 3, "96 7");
  ring(pool, 243, sub, 9, "3 18");
  animate(pool, 0, .94, [
    { transform: "rotate(0deg) scale(.12)", opacity: 0 },
    { transform: "rotate(26deg) scale(1)", opacity: .96, offset: .24 },
    { transform: "rotate(81deg) scale(.91)", opacity: .8, offset: .79 },
    { transform: "rotate(97deg) scale(.63)", opacity: 0 }
  ]);

  // 光丝与星屑分层升起，中心留给徽记。
  for (let i = 0; i < 24; i++) {
    const x = (i % 2 ? 1 : -1) * (49 + (i * 79) % 248);
    const y = 24 * Math.sin(i * 2.4);
    const mote = group(group(base, `translate(${x} ${y})`));
    const size = 5 + (i * 7) % 13;
    const color = i % 3 ? main : sub;
    path(mote, `M-1 0 L0 ${size * 9} L1 0Z`, { fill: color, opacity: .72 });
    halo(mote, size * 1.7, size * 2.4, .64);
    glint(mote, 0, 0, size, color);
    const start = .04 + (i * .137) % .49;
    animate(mote, start, start + .43, [
      { transform: "translate(0, 0) scale(.3)", opacity: 0 }, { opacity: .92, offset: .28 },
      { opacity: .76, offset: .62 },
      { transform: `translate(${x * .23}px, -${310 + (i * 29) % 175}px) scale(1.1)`, opacity: 0 }
    ], "ease-out");
  }

  const crest = group(scene);
  animate(crest, .09, 1, [
    { transform: "translateY(128px) scale(.54)", opacity: 0 },
    { transform: "translateY(-19px) scale(1.02)", opacity: 1, offset: .39 },
    { transform: "translateY(-15px) scale(1)", opacity: 1, offset: .72 },
    { transform: "translateY(-96px) scale(.86)", opacity: 0 }
  ]);
  halo(crest, 330, 262, .51);
  // 两侧依次展开的叶羽，根部始终贴合盾缘。
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const feather = group(group(crest, `scale(${side} 1) translate(${[98, 92, 83, 70][i]} ${-15 + i * 24}) rotate(${i * 14 - 13})`));
      const length = 238 - 32 * i;
      path(feather, `M0 0 Q${length * .59} -10 ${length} -95 Q${length * .74} -6 0 16Z`, {
        fill: main, "fill-opacity": .28, stroke: main, "stroke-width": 2
      });
      path(feather, `M0 5 Q${length * .6} -10 ${length} -95 Q${length * .55} -15 0 9Z`, { fill: sub });
      glint(feather, length, -95, 10 - i, sub);
      animate(feather, .18 + i * .048, .84 + i * .032, [
        { transform: "rotate(48deg) scale(0)", opacity: 0 },
        { transform: "rotate(-4deg) scale(1)", opacity: 1, offset: .35 },
        { transform: "rotate(0deg) scale(.96)", opacity: .9, offset: .76 },
        { transform: "rotate(-18deg) scale(1.09)", opacity: 0 }
      ]);
    }
  }
  const shield = "M0 -120 Q45 -81 106 -76 Q111 66 0 135 Q-111 66 -106 -76 Q-45 -81 0 -120Z";
  path(crest, shield, { stroke: main, "stroke-width": 6, fill: main, "fill-opacity": .1 });
  path(crest, shield, { transform: "scale(.87)", stroke: sub, "stroke-width": 2.5 });
  const tracery=group(crest);
  for(const side of [-1,1]){
    path(tracery,'M0 109 Q72 56 77 -46 L52 -26 M0 -88 Q35 -56 69 -55 L41 -41 M0 99 L21 60 43 45',{
      transform:'scale('+side+' 1)',stroke:sub,'stroke-width':1.6
    });
  }
  const heart = group(crest);
  path(heart, "M0 -73 L16 -16 54 0 16 16 0 76 -16 16 -54 0 -16 -16Z", { fill: sub });
  halo(heart, 92, 110);
  glint(heart, 0, 0, 55);
  animate(heart, .21, .94, [
    { transform: "scale(0)" }, { transform: "scale(1.22)", offset: .32 },
    { transform: "scale(.8)", offset: .51 }, { transform: "scale(1)", offset: .78 },
    { transform: "scale(.4)" }
  ]);
  const crown = group(group(crest, "translate(0 -159) scale(1 .22)"));
  ring(crown, 91, sub, 7);
  ring(crown, 105, main, 3, "6 6");
  animate(crown, .32, .94, [
    { transform: "scale(0)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: .32 },
    { transform: "scale(1.1)", opacity: 1, offset: .74 }, { transform: "scale(1.4)", opacity: 0 }
  ]);

  return luminousPass(fx,({back,front,pool,light,spark,arc,tau})=>{
    return t=>{
      const breath=ramp(.09,.37,t)*(1-ramp(.7,.975,t));
      const bloom=ramp(.32,.49,t)*(1-ramp(.5,.75,t));
      light(back,0,179,443,87,breath*.76);
      light(back,0,-26,304,320,breath*.53);light(front,0,-15,140,12,bloom*.84,true);
      // 环带后半段穿到盾后，前半段从盾面前方升起。
      for(let j=0;j<3;j++){
        const k=(t-.13-j*.116)/.55;
        if(k<=0||k>=1)continue;
        const y=184-k*393,r=242-93*k+42*Math.sin(k*Math.PI),alpha=Math.sin(k*Math.PI);
        arc(back,0,y,r,r*.23,Math.PI,tau,main,4,alpha*.7);
        arc(front,0,y,r,r*.23,0,Math.PI,sub,1.6,alpha*.67);
        for(const side of [-1,1])light(front,side*r,y,31,8,alpha,true);
      }
      for(let j=0;j<14;j++){
        const x=47+19*j, y=135-242*((t*1.45+j*.31)%1);
        for(const sign of [-1,1])light(back,sign*x,y,12,202,breath*.22);
      }
      for(const p of pool){
        const k=(t-.025-p.u*.48)/(.31+p.v*.24);
        if(k<=0||k>=1)continue;
        const a=p.a+k*3.9,r=111+160*p.w+45*Math.sin(k*Math.PI);
        const x=r*Math.cos(a), y=181-k*(330+145*p.z)+r*.22*Math.sin(a);
        const alpha=Math.sin(k*Math.PI)*(.58+.41*Math.cos(20*k+p.a))*(1-ramp(.83,1,t));
        if(Math.sin(a)<0 && Math.abs(x)<100)continue;
        const size=1.1+p.z**4*2.6;
        spark(x,y,Math.sin(a)*7,5+p.z*8,size,alpha,p.w>.48);
        if(p.i%16===0){
          light(front,x,y,3,21,alpha,true);light(front,x,y,13,2,alpha,true);
        }
      }
    };
  });
}
