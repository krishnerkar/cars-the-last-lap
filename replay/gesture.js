// The pointer, click pulses and Space keystrokes are editorial overlays.
i=>{
  const deck=i>=60&&i<496;
  const poster=i>=616;
  const root=poster?document.body:document.querySelector(deck?'#space':'#screen');
  const saturate=x=>Math.min(Math.max(0,x),1);
  const ease=x=>{x=saturate(x);return x*x*(3-2*x)};
  const between=(a,b)=>ease((i-a)/b);
  const pulse=(a,b,c=4)=>between(a,c)*(1-between(b-c,c));
  const fade=1-pulse(386,462,7);
  if(deck){
    root.querySelectorAll('#shade,.spaceHeader,#replayBar').forEach(n=>n.style.opacity=fade);
  }else if(!poster){
    root.classList.remove('idle');
    root.querySelector('.tools').style.opacity=i<60?between(16,8):1-between(496,7);
  }
  let cursor=root.querySelector('.pointerInk');
  if(!cursor){
    const style=document.createElement('style');
    style.textContent='.pointerInk,.pointGlow,.printKey{position:fixed;z-index:99;pointer-events:none} .pointerInk{left:-2px;top:-2px;width:24px;height:32px;filter:drop-shadow(0 2px 2px #0007);transform-origin:2px 2px}.pointGlow{top:-26px;left:-26px;width:52px;height:52px;border-radius:100%;background:#fffcdb3b;border:2px solid #fffef2;box-shadow:0 0 9px #05091344} .printKey{top:calc(100% - 77px);left:50%;color:#fffdf5;display:flex;align-items:center;gap:10px;letter-spacing:-.015em;font-size:18px;line-height:1;padding:10px 16px 10px 10px;border-radius:10px;background:#04060cdf;box-shadow:0 4px 28px #0004} .printKey b{font-weight:500;background:#fffdf4;font-size:15px;border-radius:5px;letter-spacing:-.01em;padding:7px 16px;color:#11121a;box-shadow:inset 0 -2px #b4b4b2} .printKey.site{top:7.1%;left:50%;background:transparent;padding:0;font-size:23px;color:#fffdf6;box-shadow:none;text-shadow:0 1px 10px #02041188;font-weight:550}';
    document.head.append(style);
    const ink=document.createElement('div');
    ink.innerHTML='<div class="pointGlow"></div><svg class="pointerInk" viewBox="0 0 24 32"><path d="M2 2 21 16.5 13.18 17.7 18.25 27.1 13.47 29.5 8.4 19.76 2.55 25.77Z" fill="#fffefb" stroke="#100f12" stroke-width="1.65" stroke-linejoin="round"/></svg><div class="printKey"><b></b><span></span></div>';
    root.append(...ink.childNodes);
    cursor=root.querySelector('.pointerInk');
  }
  const get=s=>{
    if(Array.isArray(s))return s;
    const q=s.startsWith('#')?s:'[data-mode="'+s+'"]';
    const box=document.querySelector(q).getBoundingClientRect();
    return [box.x+box.width*.58,box.y+box.height*.58];
  };
  const track=poster?[[629,[490,560]],[662,'#enterSpace']]:
   !deck?[[18,[903,177]],[55,'#toSpace']]:
   [[60,[1022,38]],[75,'lens'],[86,'lens'],[98,'drone'],[136,'drone'],[149,'chase'],
    [179,'chase'],[193,'fpv'],[247,'fpv'],[269,'lens'],[327,'lens'],[352,'orbit'],
    [356,'orbit'],[368,[929,395]],[406,[400,363]],[455,[915,537]],[490,'#toFilm']];
  let [x,y]=get(track[0][1]);
  for(let n=1;n<track.length;n++){
    const [a]=track[n-1], [z,s]=track[n],u=between(a,z-a);
    const [tx,ty]=get(s);
    x+=(tx-x)*u;
    y+=(ty-y)*u+Math.sin(Math.PI*u)*(z-a>15?12:5);
    if(i<=z)break;
  }
  const clicks=poster?[]:!deck?[59]:[102,153,197,273,356,495];
  const diff=Math.min(...clicks.map(t=>Math.abs(i-t)));
  const age=Math.min(...clicks.map(t=>i-t).filter(a=>a>=0));
  const drag=pulse(366,390,3);
  const size=1.02-.24*ease(1-diff/3)-drag*.15;
  const show=poster?pulse(632,694,8):deck?
    Math.max(1-between(72,7),pulse(80,117),pulse(134,168),pulse(177,213),pulse(243,289),pulse(324,391),between(462,8)):
    i<60?between(18,6):0;
  const trans='translate('+x.toFixed(3)+'px,'+y.toFixed(3)+'px) ';
  cursor.style.opacity=show;
  cursor.style.transform=trans+'scale('+size+')';
  const glow=root.querySelector('.pointGlow');
  glow.style.opacity=show*Math.max(.75*(1-ease(age/9)),drag*.65);
  glow.style.transform=trans+'scale('+Math.max(drag*.61,.15+.92*ease(age/9))+')';
  const key=root.querySelector('.printKey');
  const [alpha,button,desc]=poster?[between(622,10),'','cars.krish.sh']:
    i<156?[pulse(73,100),'Space','Play']:
    i<360?[pulse(327,356),'Space','Pause']:
    i<455?[pulse(361,389),'Drag','Orbit']:
    [pulse(457,488),'Space','Play'];
  key.style.opacity=alpha;
  key.classList.toggle('site',poster);
  key.style.transform='translate(-50%,'+(9*(1-alpha))+'px)';
  const b=key.querySelector('b');
  b.hidden=!button;
  b.textContent=button;
  b.style.transform='scale('+(1-.13*ease(1-Math.min(...[84,340,472].map(t=>Math.abs(i-t)))/3))+')';
  key.querySelector('span').textContent=desc;
}
