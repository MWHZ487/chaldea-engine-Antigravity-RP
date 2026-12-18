import { luminousPass, ramp } from "../core/light.js";
import { playTemplate } from "../core/player.js";

const domain = { id: "domain", mainColor: "#9670FF", subColor: "#94F6FF", durationMs: 3000 };

export function play(container, opts = {}) {
  return playTemplate(container, opts, domain, drawDomain);
}

function drawDomain(fx) {
  const { scene, main, sub, group, path, ring, halo, glint, animate } = fx;
  // 把同一套圆阵投影到地面，横向展开后再沿经线抬起穹顶。
  const field = group(group(scene, "translate(0 130)"));
  animate(field, 0, 1, [
    { transform: "scale(.03)" }, { transform: "scale(1.04)", offset: .32 },
    { transform: "scale(1)", offset: .42 }, { transform: "scale(1)", offset: .83 },
    { transform: "scale(1.18)" }
  ]);
  const plane = group(field, "scale(1 .27)");
  halo(plane, 515, 496, .46);
  const rim = group(plane);
  ring(rim, 457, sub, 4);
  ring(rim, 444, main, 16, "90 6 14 6");
  ring(rim, 423, sub, 9, "2 9");
  ring(rim, 394, main, 4);
  animate(rim, 0, 1, [{ transform: "rotate(-85deg)" }, { transform: "rotate(37deg)" }]);

  const lattice = group(plane);
  for (let i = 0; i < 12; i++) {
    const sector = group(lattice, `rotate(${i * 30})`);
    path(sector, "M0 -409 L191 -108 0 -168 -191 -108Z", { stroke: main, "stroke-width": 4 });
    path(sector, "M0 -384 L16 -350 0 -301 -16 -350Z M0 -274 V-218", { stroke: sub, "stroke-width": 5 });
    path(sector, "M0 -364 L7 -350 0 -330 -7 -350Z", { fill: sub });
  }
  ring(lattice, 215, sub, 5);
  ring(lattice, 199, main, 14, "45 7");
  ring(lattice, 163, sub, 3);
  animate(lattice, .04, 1, [{ transform: "rotate(24deg)" }, { transform: "rotate(-70deg)" }]);

  const dome = group(field);
  animate(dome, .18, .98, [
    { transform: "scaleY(.01)", opacity: 0 }, { transform: "scaleY(1.03)", opacity: .94, offset: .44 },
    { transform: "scaleY(1)", opacity: 1, offset: .56 }, { transform: "scaleY(1)", opacity: 1, offset: .84 },
    { transform: "scaleY(1.1)", opacity: 0 }
  ]);
  path(dome, "M-457 0 A457 390 0 0 1 457 0", { stroke: main, "stroke-width": 7, opacity: .65 });
  path(dome, "M-465 0 A465 398 0 0 1 465 0", { stroke: sub, "stroke-width": 1.6, "stroke-dasharray": "70 6 4 6" });
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const x = 457 * Math.cos(angle);
    const y = 123 * Math.sin(angle);
    const near = y >= 0;
    // 三次曲线近似四分之一椭圆，所有经线交于顶端同一点。
    path(dome, `M${x} ${y} C${x} ${y - 215} ${x * .552} -390 0 -390`, {
      stroke: near ? sub : main, "stroke-width": near ? 1.8 : 1, opacity: near ? .65 : .43
    });
    const pillar = group(group(field, `translate(${x} ${y})`));
    const height = 70 + (i % 3) * 31;
    path(pillar, `M-8 0 L0 -${height} L8 0Z`, { fill: main, opacity: .72 });
    path(pillar, `M0 -${height + 22} l8 13 -8 13 -8 -13Z`, { fill: sub });
    halo(pillar, 54, 28);
    animate(pillar, .13 + i * .016, .92, [
      { transform: "scaleY(0)", opacity: 0 }, { transform: "scaleY(1)", opacity: 1, offset: .25 },
      { transform: "scaleY(.62)", opacity: .9, offset: .86 }, { transform: "scaleY(1.6)", opacity: 0 }
    ]);
  }
  for (let i = 0; i < 3; i++) {
    const hoop = group(dome);
    ring(hoop, 457, i === 1 ? main : sub, 2.5, i === 1 ? "58 7" : "none");
    animate(hoop, .23 + i * .12, .64 + i * .12, [
      { transform: "translateY(0) scale(1, .27)", opacity: 0 },
      { transform: "translateY(-149px) scale(.924, .25)", opacity: .94, offset: .25 },
      { transform: "translateY(-276px) scale(.707, .19)", opacity: .86, offset: .5 },
      { transform: "translateY(-360px) scale(.383, .1)", opacity: .7, offset: .75 },
      { transform: "translateY(-390px) scale(0, 0)", opacity: 0 }
    ]);
  }
  const keystone = group(group(field, "translate(0 -390)"));
  halo(keystone, 170, 58);
  glint(keystone, 0, 0, 46);
  animate(keystone, .51, .96, [
    { transform: "scale(0)" }, { transform: "scale(1.45)", offset: .21 },
    { transform: "scale(.68)", offset: .42 }, { transform: "scale(0)" }
  ]);

  return luminousPass(fx,({back,front,pool,light,spark,arc,tau})=>{
    // 地面与穹顶共享投影中心。前半球亮、后半球暗，中心保留透明空间。
    return t=>{
      const strength=ramp(.04,.26,t)*(1-ramp(.8,.985,t));
      const size=t<.32?.03+1.01*t/.32:t<.42?1.04-.04*(t-.32)/.1:1+.18*Math.max(0,t-.83)/.17;
      const height=t<.18?.01:t<.532?.01+1.02*(t-.18)/.352:t<.628?1.03-.03*(t-.532)/.096:1;
      for(const ctx of [back,front]){ctx.translate(0,130);ctx.scale(size,size)}
      light(back,0,0,615,156,.49*strength);
      for(let j=0;j<12;j++){
        const a=j*tau/12, x=457*Math.cos(a), y=123*Math.sin(a);
        const h=ramp(.13+j*.016,.31+j*.016,t)*strength;
        light(back,x,y-56,23,178,h*.74);light(front,x,y,66,18,h*.82,true);
      }
      for(let j=0;j<3;j++){
        const k=(t-.23-j*.12)/.41;
        if(k<=0||k>=1)continue;
        const a=k*Math.PI/2, r=457*Math.cos(a), y=-390*Math.sin(a)*height;
        arc(back,0,y,r,r*.27*height,0,tau,main,14,.18*Math.sin(k*Math.PI));
        arc(front,0,y,r,r*.27*height,0,Math.PI,sub,2,.78*Math.sin(k*Math.PI));
      }
      for(const p of pool){
        const floor=p.i%3===0;
        const k=floor?0:Math.max(0,Math.min(1,(t-.135-.39*p.u)/(.28+.18*p.v)));
        const lat=k*Math.PI/2, a=p.a+t*(floor?1.42:.38);
        const r=floor?260+p.z*202:457*Math.cos(lat);
        const x=r*Math.cos(a), y=(r*.27*Math.sin(a)-390*Math.sin(lat))*(floor?1:height);
        const power=floor?.7:Math.sin(k*Math.PI)*(.58+.42*Math.sin(a));
        spark(x,y,Math.sin(a)*5,floor?-2:4+13*p.z,1+2*p.w,strength*power*(.55+.44*Math.sin(p.u*50+19*t)),p.v>.5);
      }
      const crown=ramp(.49,.59,t)*(1-ramp(.6,.87,t));
      light(front,0,-390*height,275,15,crown,true);light(back,0,-390*height,189,96,crown);
    };
  });
}
