const active = new WeakMap();
let sequence = 0;

function add(parent, tag, attrs = {}) {
  const node = parent.ownerDocument.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.append(node);
  return node;
}

const group = (parent, transform = "") => add(parent, "g", transform ? { transform } : {});
const path = (parent, d, attrs) => add(parent, "path", { d, ...attrs });
const ring = (parent, r, stroke, width = 1, dash = "none") =>
  add(parent, "circle", { r, stroke, "stroke-width": width, "stroke-dasharray": dash });

function glint(parent, x, y, size, fill = "white") {
  return path(parent, "M0 -1 Q.06 -.1 .72 0 Q.06 .1 0 1 Q-.06 .1 -.72 0 Q-.06 -.1 0 -1Z", {
    transform: `translate(${x} ${y}) scale(${size})`, fill
  });
}

function paint(svg, main, sub) {
  const defs = add(svg, "defs");
  const id = `np-light-${++sequence}`;
  const gradient = add(defs, "radialGradient", { id });
  for (const [offset, color, opacity] of [[0, "white", 1], [.12, sub, .92], [.36, main, .56], [1, main, 0]]) {
    add(gradient, "stop", { offset, "stop-color": color, "stop-opacity": opacity });
  }
  // 以透明渐变限定光晕范围，避免对整幅舞台做模糊运算。
  function halo(parent, rx, ry = rx, opacity = 1) {
    return add(parent, "ellipse", { rx, ry, opacity, fill: `url(#${id})` });
  }
  return { main, sub, group, path, ring, halo, glint };
}

function color(value, fallback) {
  return typeof value === "string" && CSS.supports("color", value) && !/var\(|url\(/i.test(value)
    ? value : fallback;
}

// 同一时间轴驱动暂停的 WAAPI 轨道、Canvas 采样和逐字字幕。
// 返回值既是清理函数，也是可选的预览控制器：seek(ms), resume(), setRate(rate)。
export function playTemplate(container, opts, defaults, draw) {
  if (container?.id !== 'vfx-layer') throw new TypeError('需要 #vfx-layer 容器');
  const main = color(opts.mainColor, defaults.mainColor);
  const sub = color(opts.subColor, defaults.subColor);
  const duration = Number.isFinite(opts.durationMs) && opts.durationMs > 0 ? opts.durationMs : defaults.durationMs;
  const chant = typeof opts.chant === 'string' ? opts.chant.trim() : '';
  active.get(container)?.();
  Object.assign(container.style, {pointerEvents:'none', background:'transparent'});
  const svg = add(container, 'svg', {
    'data-vfx':defaults.id, 'aria-hidden':'true', viewBox:'0 0 1280 720',
    width:'100%',height:'100%',fill:'none','pointer-events':'none',
    style:'position:absolute;inset:0;overflow:visible;background:transparent'
  });
  const tracks = [];
  const layers = [];
  let caption, effect, frame, observer, last, pos = 0, rate = 1, playing = false;
  const centerY = chant ? 334 : 360;
  function animate(node, start, end, frames, easing='linear') {
    const a=node.animate(frames,{delay:start*duration,duration:(end-start)*duration,fill:'both',easing});
    a.pause();
    tracks.push(a);
  }
  function canvas(behind, maxWidth) {
    const el=container.ownerDocument.createElement('canvas');
    const ctx=el.getContext('2d',{alpha:true});
    if(!ctx)return null;
    el.setAttribute('aria-hidden','true');
    el.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    container.insertBefore(el,behind?svg:null);
    layers.push({el,ctx,maxWidth});
    return ctx;
  }
  function resize() {
    const w=container.clientWidth||1280, h=container.clientHeight||720;
    for(const {el,ctx,maxWidth} of layers) {
      const ratio=Math.min(window.devicePixelRatio||1,maxWidth/w,maxWidth/h);
      el.width=Math.max(1,Math.round(w*ratio)); el.height=Math.max(1,Math.round(h*ratio));
      const s=Math.min(el.width/1280,el.height/720);
      ctx.setTransform(s,0,0,s,el.width/2,el.height/2+(centerY-360)*s);
    }
  }
  function cleanup() {
    if(active.get(container)!==cleanup)return;
    active.delete(container);
    playing=false;cancelAnimationFrame(frame);observer?.disconnect();
    for(const a of tracks)a.cancel();
    for(const {el} of layers){el.remove();el.width=el.height=0}
    svg.remove();caption?.remove();
  }
  active.set(container,cleanup);
  function sample(ms,interval=0) {
    pos=Math.min(duration,Math.max(0,ms));
    for(const a of tracks) a.currentTime=pos;
    for(const {ctx,el} of layers){
      ctx.save();ctx.resetTransform();ctx.clearRect(0,0,el.width,el.height);ctx.restore();
    }
    const count=effect?.(pos/duration)??0;
    opts.onFrame?.(pos,count,interval);
  }
  function tick(now) {
    if(!playing || active.get(container)!==cleanup)return;
    const delta=last==null?0:Math.max(0,now-last);
    last=now;
    try { sample(pos+delta*rate,delta); } catch(e) { cleanup();throw e; }
    if(active.get(container)!==cleanup || !playing)return;
    if(pos>=duration){
      cleanup();
      if(typeof opts.onDone==='function')opts.onDone();
    } else frame=requestAnimationFrame(tick);
  }
  cleanup.seek=ms=>{
    if(active.get(container)!==cleanup)return;
    playing=false;cancelAnimationFrame(frame);sample(ms);
  };
  cleanup.resume=()=>{
    if(playing||active.get(container)!==cleanup)return;
    if(pos>=duration)sample(0);
    playing=true;last=null;frame=requestAnimationFrame(tick);
  };
  cleanup.setRate=value=>{if(Number.isFinite(value)&&value>0)rate=value};
  try {
    const scene=group(svg,`translate(640 ${centerY})`);
    effect=draw({scene,svg,add,animate,canvas,opts,...paint(svg,main,sub)});
    if(chant){
      caption=container.ownerDocument.createElement('div');
      caption.className='vfx-chant';
      caption.setAttribute('aria-label',chant);
      Object.assign(caption.style,{
        position:'absolute',bottom:'7%',left:'5%',right:'5%',textAlign:'center',
        color:'white',whiteSpace:'pre-line',pointerEvents:'none',overflowWrap:'anywhere',
        font:'600 clamp(16px,2.2vw,29px)/1.55 var(--font-serif,serif)',letterSpacing:'.14em',
        textShadow:`0 1px 4px #172037,0 0 10px ${main}`
      });
      container.append(caption);
      const chars=Array.from(chant);
      // 长文本按小组点亮，限制同时创建的动画数量。
      const stride=Math.ceil(chars.length/96);
      for(let i=0;i<chars.length;i+=stride){
        const span=container.ownerDocument.createElement('span');
        span.textContent=chars.slice(i,i+stride).join('');caption.append(span);
        const t=.02+.42*i/chars.length;
        animate(span,t,t+.115,[{opacity:0,color:main},{opacity:1,color:sub,offset:.48,textShadow:`0 0 14px ${sub},0 0 5px white`},{opacity:1,color:'white'}]);
      }
      animate(caption,.81,1,[{opacity:1},{opacity:0}]);
    }
    animate(svg,0,1,[{opacity:0},{opacity:1,offset:.07},{opacity:1,offset:.87},{opacity:0}]);
    if(layers.length){
      resize();
      if(typeof ResizeObserver!=='undefined'){
        observer=new ResizeObserver(()=>{if(active.get(container)===cleanup){resize();sample(pos)}});
        observer.observe(container);
      }
    }
    sample(0);
    if(!opts.paused)cleanup.resume();
    return cleanup;
  } catch(e){cleanup();throw e}
}
