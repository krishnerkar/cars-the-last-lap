// Lazy camera controller for The Last Lap. The film page owns navigation and focus.
const $=id=>document.getElementById(id);
const root=document.body.dataset.world, media=document.body.dataset.media;
const video=document.querySelector('#screen video');
const stamp=v=>String(v).padStart(2,'0');
const clock=t=>stamp(Math.floor(t/60))+':'+stamp(Math.floor(t%60));
const timecode=f=>clock((f-1)/24)+':'+stamp((f-1)%24);
const motion=matchMedia('(prefers-reduced-motion: reduce)');
function set(el,value){if(el.textContent!==value)el.textContent=value}
function expand(btn,state){btn.setAttribute('aria-expanded',String(state))}
let subs=false, bridge, download, timer=0, copied=0, retryPose;
const modes3=['orbit','fpv','chase','drone','lens'];
const moments=[
  [792, "Green flag"], [1254, "Through traffic"], [1445, "Two wheels"], [2071, "Three through"],
  [2767, "At the stripe"], [2992, "Into the grass"], [3275, "The pileup"], [3766, "Up and over"],
  [4487, "Pit road"], [5019, "White flag"], [5369, "Blowout"], [5783, "The chase"], [5881, "Photo finish"]
];

function filesFor(keys,ext,dir=''){
  return Object.fromEntries(keys.map(k=>[k,root+dir+k+'.'+ext]));
}
function flightCovers(shape){
  return filesFor(modes3.slice(0,4),'webp',shape+'-');
}
const reels={
  moments,
  race:{captions:[]},
  plates:filesFor([95,86,43,'tall','wide',...modes3.slice(0,4)],'webp'),
  covers:{wide:flightCovers('wide'),tall:flightCovers('tall')},
  flight:{...filesFor(['wide','tall'],'mp4'),commentary:root+'commentary.m4a'}
};
// Reuse the film captions so a correction also reaches the replay.
let cues;
function loadCues(){
  if(cues)return;
  function seconds(x){return x.split(':').reduce((v,p)=>v*60+Number(p),0)}
  cues=fetch(media+'race.vtt').then(r=>{
    if(!r.ok)throw Error('Missing captions');
    return r.text();
  }).then(text=>{
    for(const block of text.trim().split(/\r?\n\r?\n/)){
      const [timing,...lines]=block.split(/\r?\n/);
      if(!timing.includes(' --> '))continue;
      const [start,end]=timing.split(' --> ').map(seconds);
      reels.race.captions.push([start,end,lines.join('\n')]);
    }
    if(started())timeDisplay(true);
  }).catch(()=>{cues=null});
}
// Live 3D uses the production replay renderer and its existing Blender motion packets.
// Keep the world out of the critical path until the visitor asks for a camera.
const space=$('space'),flight=$('flight'),score=$('score'),rail3=$('seek3d');
const stage3=$('trackStage'),modes=Array.from(space.querySelectorAll('[data-mode]'));
const people=[{car:95,name:'Lightning McQueen',short:'McQueen'},{car:86,name:'Chick Hicks',short:'Hicks'},{car:43,name:'The King',short:'The King'}];
const poses=modes3;
const flag=792,first3=+rail3.min,last3=+rail3.max;
const time3=f=>(f-1)/24;
const clamp3=(f,lo=first3,hi=last3)=>Math.max(lo,Math.min(hi,f));
const moments3=reels.moments;
const coarse=matchMedia('(pointer:coarse)');
const alsoMotion=()=>!motion.matches&&!navigator.connection?.saveData;
let kit=null;
function flightPose(u,ratio){
  const blend=Math.max(0,Math.min(1,(1.42-ratio)/.95)),wide=Math.min(.38,Math.max(0,(ratio-1.8)*.47));
  const r=Math.max(0,Math.min(1,u)),x=(2-r)*r;
  const rise=Math.sin(Math.PI*r)**2;
  return {az:2.45-2.876*(r*(1+r-r*r)),el:-.15+.15*(1-x)+.60*rise,zoom:.114+.385*(1-x)+.564*rise+.109*blend+wide,x:0,y:0};
}
// The deck and its printed contact sheets use the same lens offsets.
function startPose(mode,driver,f,ratio){
  if(mode==='orbit'){
    const extra=Math.min(.52,Math.max(0,(ratio-1.76)*.52));
    // Keep the King's rear wing clear of Hicks' windshield when they draft.
    if(driver===86&&f<3900)return {az:.13,el:.046,zoom:.19+extra,x:0,y:0};
    if(driver===95&&f>=1200&&f<1354)return {az:-.17,el:.14,zoom:.17+extra,x:0,y:0};
    if(driver===95&&f>=1354&&f<=1570)return {az:-.86,el:-.154,zoom:.26+extra,x:0,y:0};
    if(f>3300&&f<3910)return {az:-.34,el:-.12,zoom:.28+extra,x:0,y:0};
    if(f>=5119)return {az:-.33,el:-.16,zoom:.21+extra,x:0,y:0};
    return flightPose(1,ratio);
  }
  return {az:0,el:0,zoom:0,x:0,y:0};
}

let world=null,stick=null,pad3=$('track'),loading=null,renderId=0,destroyId=0,hideId=0,fadeId=0;
let mode='orbit',driver3=95,tick3=flag,speed3=1,visit=0,live=false,changing=false;
let loopStart=0,moveStart=0,dragging=false,dirty=false,ranBefore=false,spin=false;
let chosen=false,last3dFrame=0,lastScene=-1,rateSince=0,rateCount=0;
let broken=false,pending3=0,videoFallback=false,ownFull=false,manualClean=false,deckFocus=false;
let proofKey='';
let filmGate=null,coverShot='',resolveId=0;
const isRunning=()=>!score.paused&&!score.ended;
const setSprite=(el,k)=>$(el).querySelector('use').setAttribute('href','#'+k);
const started=()=>space.open&&space.dataset.state==='live'&&live;
const shortLabel=()=>innerWidth<458||(innerWidth<765&&innerHeight<531)||(innerWidth>=811&&innerWidth<898);
const selectedDriver=()=>people.find(p=>p.car===driver3);

function loadingStage(n,label){
  set($('loadLabel'),label);
  set($('loadPercent'),n+'%');
  $('loaded').setAttribute('aria-valuenow',String(n));
  $('loaded').firstElementChild.style.transform='scaleX('+(n/100)+')';
}
function loadingStep(f){
  const name=f<.14?'Lighting the track':f<.33?'Loading the leaders':f<.54?'Loading the field':f<.81?'Building the speedway':f<.92?'Filling the stands':'Setting the camera';
  loadingStage(Math.round(76+f*21),name);
}
function intended(){
  const p=selectedDriver();
  if(mode==='lens')return 'Film camera';
  return p.name+' · '+modes[poses.indexOf(mode)].textContent.trim();
}
function currentPose(){
  const offset=stick?.pos;
  return {f:Math.round(tick3),car:driver3,view:mode,offset:offset?{...offset}:null,cc:subs};
}
function hideShare(){
  space.querySelector('.share-note').hidden=true;
}
async function shareView(){
  if(!started())return;
  pause3();interrupt();releaseGate();closeMenus();
  // Lock angular momentum before copying a shot, even during a long flick.
  stick.dx=stick.dy=0;
  applyPose({...stick.pos});
  const data=currentPose();
  const url=new URL('/',location.href);
  url.hash='explore';
  url.searchParams.set('frame',data.f);
  url.searchParams.set('view',data.view);
  url.searchParams.set('car',data.car);
  if(subs)url.searchParams.set('cc','1');
  for(const k of ['az','el','x','y','zoom']){
    let n=data.offset[k];
    if(k==='az')n=Math.atan2(Math.sin(n),Math.cos(n));
    url.searchParams.set(k,String(+n.toFixed(5)));
  }
  try{
    await navigator.clipboard.writeText(url.href);
    if(!started())return;
    const button=$('studio');
    set(button.querySelector('span'),'Link copied');
    set($('say3d'),'Link to this camera angle copied');
    clearTimeout(copied);
    copied=setTimeout(()=>set(button.querySelector('span'),'Share view'),2200);
  }catch{
    if(!started())return;
    space.querySelector('.share-note').hidden=false;
    $('lensLink').value=url.href;
    $('lensLink').focus({preventScroll:true});$('lensLink').select();
  }
}
function cameraProofs(){
  const k=scene3(Math.round(tick3)),key=driver3+'-'+k;
  if(proofKey===key)return;
  proofKey=key;
  const list=poses.map(x=>root+'angles/'+moments3[k][0]+'-'+(x==='lens'?'lens':driver3+'-'+x)+'.webp');
  modes.forEach((b,i)=>{b.querySelector('img').src=list[i]});
}
function describe(){
  const p=selectedDriver(),who=$('driverButton');
  if(who.dataset.number!==String(driver3)||who.dataset.lens!==String(mode==='lens')){
    who.dataset.lens=String(mode==='lens');
    who.dataset.number=driver3;
    who.querySelector('img').src=reels.plates[driver3];
    who.setAttribute('aria-label',mode==='lens'?'Film camera, choose a car to follow':'Change car, following number '+driver3+', '+p.name);
    who.querySelector('img').hidden=mode==='lens';
    set(who.querySelector('small'),mode==='lens'?'Follow a car':'Change car');
  }
  set(who.querySelector('b'),mode==='lens'?'Film camera':driver3+' '+(shortLabel()?p.short:p.name));
  for(const b of $('people').children)b.setAttribute('aria-pressed',String(mode!=='lens'&&+b.dataset.car===driver3));
  for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  space.dataset.camera=mode;
  space.dataset.car=driver3;
  cameraProofs();
  if(started()){
    const verb=mode==='lens'?'reframe':mode==='fpv'?'look around':'orbit';
    set($('touchHint'),'Drag to '+verb+' · '+(coarse.matches?'Pinch':'Scroll')+' to zoom');
    set($('say3d'),intended());
  }else if(chosen)set($('loadPrompt'),intended()+' selected');
}
function shutter(){
  const yes=isRunning();
  setSprite('roll3d',yes?'pauseReel':tick3>=last3?'rewind':'play');
  $('roll3d').setAttribute('aria-label',yes?'Pause race':tick3>=last3?'Replay race':'Play race');
  setSprite('sound3d',score.muted?'silent':'speaker');
  $('sound3d').setAttribute('aria-label',score.muted?'Unmute':'Mute');
  $('sound3d').title=(score.muted?'Unmute':'Mute')+' (M)';
  $('text3d').setAttribute('aria-pressed',String(subs));
  set($('speed3d'),speed3+'×');
  set($('toFilm').querySelector('span'),yes?'Watch film':'View in film');
}
function scene3(f){
  let k=moments3.length-1;
  while(k>0&&f<moments3[k][0])--k;
  return k;
}
function timeDisplay(force=false){
  const n=Math.round(tick3);
  if(!force&&last3dFrame===n)return;
  last3dFrame=n;
  const k=scene3(n);
  if(lastScene!==k||force){
    lastScene=k;
    cameraProofs();
    set($('sceneChoice').querySelector('span'),moments3[k][1]);
    Array.from($('landmarks').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(k===i)));
  }
  space.dataset.frame=n;
  set($('time3d'),innerWidth<363?clock(time3(n)):timecode(n));
  rail3.value=n;
  rail3.setAttribute('aria-valuetext',moments3[k][1]+', '+timecode(n));
  rail3.parentNode.style.setProperty('--filled',(n-first3)*100/(last3-first3)+'%');
  const t=time3(n);
  const cue=subs?reels.race.captions.find(([a,z])=>t>=a&&t<z):null;
  if(cue)set($('subtitles'),cue[2]);
  $('subtitles').hidden=!cue;
}
function closeMenus(except=null){
  for(const id of ['people','landmarks']){
    if(id===except)continue;
    const box=$(id);
    box.hidden=true;
    expand(box.previousElementSibling,false);
  }
}
function menuToggle(id){
  const box=$(id),will=box.hidden;
  closeMenus();
  if(will){
    box.hidden=false;
    expand(box.previousElementSibling,true);
    const current=box.querySelector('[aria-pressed=true]')||box.firstElementChild;
    current.focus({preventScroll:true});
    box.scrollTop=Math.max(0,current.offsetTop-(box.clientHeight-current.offsetHeight)/2);
  }
}
function clearDeck(clear,manual=true){
  if(!started())return;
  manualClean=clear&&manual;
  if(clear===space.classList.contains('clean'))return;
  if(clear){clearTimeout(hideId); closeMenus()}
  $('seekTip').hidden=true;
  $('unclean').hidden=!clear;
  space.classList.toggle('clean',clear);
  for(const node of [space.querySelector('.spaceHeader'),$('replayBar')])node.inert=clear;
  if(clear&&document.activeElement!==pad3)pad3.focus({preventScroll:true});
}
function wakeDeck(){
  if(!started())return;
  clearTimeout(hideId);clearDeck(false);
  if(isRunning())hideId=setTimeout(()=>{
    if(isRunning()&&!dragging&&!changing&&$('people').hidden&&$('landmarks').hidden&&!deckFocus)clearDeck(true,false);
  },3250);
}
function changeSpeed(){
  const speeds=[1,.5,.25];
  speed3=speeds[(speeds.indexOf(speed3)+1)%speeds.length];
  score.playbackRate=speed3;shutter();
}
function mute3(){
  score.muted=!score.muted;
  video.muted=score.muted;
  shutter();
}
function set3dTime(){
  if(!pending3||!score.readyState)return;
  const want=pending3;pending3=0;
  score.currentTime=time3(want)+.00006;
}
function seek3(f){
  interrupt();
  tick3=clamp3(Math.round(f));
  pending3=tick3;
  set3dTime();
  if(started()){
    world.reset();timeDisplay(true);
    schedule();shutter();
  }
}
function pause3(){
  if(isRunning()&&!pending3&&!score.seeking)tick3=clamp3(1+Math.round(24*score.currentTime));
  score.pause();
  if(started()){shutter();timeDisplay(true);wakeDeck();schedule()}
}
function play3(autostart=false){
  if(!started())return;
  interrupt();
  if(tick3>=last3)seek3(first3);
  score.playbackRate=speed3;
  set3dTime();
  const promise=score.play();
  promise?.catch(e=>{
    if(!started()||e.name==='AbortError')return;
    if(e.name==='NotAllowedError'){
      if(autostart)score.muted=video.muted;
      shutter();wakeDeck();set($('touchHint'),'Press play to start the race');return;
    }
    useFallback();
  });
  shutter();wakeDeck();schedule();
}
function useFallback(){
  if(!space.open)return;
  if(!videoFallback){
    videoFallback=true;
    pending3=tick3;
    score.src=media+'race.mp4';
    score.load();
    if(started())set($('touchHint'),'Press play to continue with film audio');
  }else{
    $('roll3d').disabled=true;
    set($('touchHint'),'The soundtrack is unavailable. Drag the timeline to move through the race.');
  }
}
function toggle3(){if(isRunning())pause3();else play3()}
score.addEventListener('loadedmetadata',()=>{set3dTime();score.playbackRate=speed3});
score.addEventListener('error',useFallback);
score.addEventListener('pause',()=>{if(started()){shutter();if(!manualClean)wakeDeck()}});
score.addEventListener('playing',()=>{if(started()){shutter();if(!manualClean)wakeDeck();schedule()}else score.pause()});
score.addEventListener('ended',()=>{if(started()){pause3();seek3(last3)}});
function schedule(){
  dirty=true;
  if(started()&&!document.hidden&&!renderId)renderId=requestAnimationFrame(update3);
}
function interrupt(){
  if(!spin)return;
  spin=false;
  if(stick)Object.assign(stick.goal,stick.pos);
}
function applyPose(offset){
  Object.assign(stick.goal,offset);
  Object.assign(stick.pos,offset);
}
function pose(){
  const ratio=stage3.clientWidth/Math.max(1,stage3.clientHeight);
  return startPose(mode,driver3,tick3,ratio);
}
// During an orbit, the movie fills the viewport via object-fit:cover. Its
// horizontal film gate and the interactive camera must agree at the dissolve.
function matchGate(source,when){
  const target=world.aspect;
  const gate=a=>Math.max(a,1.045)*(a>=1?1:.559+.441*clamp3((a-.407)/.593,0,1));
  const magnification=gate(source)*Math.max(1,target/source)/gate(target);
  const delta=flightPose(0,source).zoom-flightPose(0,target).zoom;
  filmGate={magnification,delta,when};
  world.camera.zoom=magnification;
}
function releaseGate(){
  filmGate=null;
  if(world)world.camera.zoom=1;
}
function reset3(){
  interrupt();releaseGate();stick.reset();
  applyPose(pose());world.reset();
  schedule();wakeDeck();
}
function changeMode(id,car=driver3){
  if(!poses.includes(id)||!people.some(d=>d.car===car))return;
  chosen=true;closeMenus();hideShare();
  mode=id;driver3=car;
  if(started())reset3();
  else if(space.dataset.state==='load'&&tick3===flag&&driver3===95){
    flight.pause();
    flight.classList.remove('exposed');
    $('arrivalStill').src=id==='lens'?root+'angles/'+flag+'-lens.webp':reels.covers[coverShot][id];
  }
  describe();
}
function resize3(){
  if(!space.open||!world||!world.valid)return;
  const w=stage3.clientWidth,h=stage3.clientHeight;
  if(w<2||h<2)return;
  world.resize(w,h,Math.max(devicePixelRatio||1,world.lite?1.35:1.22));
  describe();timeDisplay(true);
  schedule();
}
const measure3=new ResizeObserver(()=>{if(started())resize3()});
function draw3(){
  world.render(time3(tick3),{driver:driver3,view:mode,offset:stick.pos,playing:isRunning()&&!changing,reduced:motion.matches,shutter:.405});
}
function adaptWorld(now){
  // A slow device may lower its render scale while the field moves.
  // A paused camera should resolve at full inspection quality again.
  clearTimeout(resolveId);
  if(!isRunning()&&!stick.pad.size||changing){
    rateCount=0;rateSince=0;
    if(!changing&&(world.detailSoft<1||!world.lite&&!world.aa)){
      resolveId=setTimeout(()=>{
        if(!started()||isRunning()||changing||dragging||document.hidden)return;
        world.detailSoft=1;world.aa=world.lite?0:4;
        world.resize(...world.initSize,true);
        schedule();
      },500);
    }
    return;
  }
  if(!rateSince){rateSince=now;rateCount=0;return}
  ++rateCount;
  const ms=now-rateSince;
  if(ms<1750)return;
  if(rateCount<ms*.031&&world.detailSoft>.66){
    if(world.aa)world.aa=0;
    else world.detailSoft=Math.max(.65,world.detailSoft*.84);
    world.resize(...world.initSize,true);
    dirty=true;
  }
  rateCount=0;rateSince=now;
}
function update3(now){
  renderId=0;
  if(!started()||document.hidden)return;
  const dt=loopStart?(now-loopStart)/1000:.016;
  loopStart=now;
  let redraw=dirty;
  dirty=false;
  if(isRunning()&&!pending3&&!score.seeking&&!changing){
    const next=clamp3(score.currentTime*24+1);
    if(next!==tick3){tick3=next;redraw=true;timeDisplay()}
    if(next>=last3){pause3();seek3(last3);redraw=true}
  }
  let blend=0;
  if(filmGate){
    const x=motion.matches?1:clamp3((now-filmGate.when-182)/880,0,1);
    blend=1-x*x*(3-2*x);
    world.camera.zoom=1+(filmGate.magnification-1)*blend;
    if(x===1)releaseGate();
    redraw=true;
  }
  if(spin){
    const u=clamp3((now-moveStart)/(1000*203/48),0,1);
    const path=flightPose(u,world.aspect);
    if(filmGate)path.zoom+=filmGate.delta*blend;
    applyPose(path);
    redraw=true;
    if(u>=1||motion.matches){spin=false;applyPose(pose())}
  }
  const changed=stick.tick(dt);
  try{
    if(redraw||changed){draw3();adaptWorld(now)}
  }catch(e){failSpace(e);return}
  if(!renderId&&(spin||filmGate||isRunning()||changed||dirty))renderId=requestAnimationFrame(update3);
}

// Each open owns one canvas. A quick return reuses its GPU buffers. Unused
// worlds are released, including the GL context, after the return window.
function release3(){
  clearTimeout(resolveId);
  clearTimeout(destroyId);
  cancelAnimationFrame(renderId);renderId=0;
  measure3.disconnect();
  stick?.dispose();stick=null;
  const retired=world;
  world=null;
  const old=pad3;
  pad3=old.cloneNode(false);
  pad3.removeAttribute('width');pad3.removeAttribute('height');
  old.replaceWith(pad3);
  kit?.discard();
  if(retired)retired.dispose();
  else old.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
}
function sleep3(){
  clearTimeout(destroyId);
  if(!space.open&&!loading&&world)destroyId=setTimeout(()=>{if(!space.open&&!loading)release3()},45000);
}
function failSpace(err){
  console.warn('Unable to initialize replay:',String(err.message||err).slice(0,130));
  broken=true;
  download?.abort();
  if(!space.open){sleep3();return}
  live=false;spin=false;
  score.pause();flight.pause();
  clearTimeout(fadeId);
  space.dataset.state='error';
  space.classList.remove('clean');
  space.querySelector('.spaceHeader').inert=false;
  $('arrival').hidden=$('landing').hidden=$('recover').hidden=false;
  $('driverBox').hidden=$('progressLine').hidden=$('replayBar').hidden=$('unclean').hidden=true;
  $('spaceBrand').hidden=false;
  set($('arrivalTitle'),'3D unavailable');
  set($('loadPrompt'),/WebGL|context/i.test(err.message)?'This view needs WebGL 2. Watch the camera moves in the walkthrough.':'The track couldn’t load. Try again or watch the walkthrough.');
  set($('say3d'),$('loadPrompt').textContent);
  $('reloadWorld').focus({preventScroll:true});
}
async function build3(signal){
  const ctx=pad3.getContext('webgl2',{powerPreference:'high-performance',alpha:false,antialias:false});
  if(!ctx)throw Error('WebGL 2 unavailable');
  const can=pad3;
  can.addEventListener('webglcontextlost',e=>{
    if(can===pad3){e.preventDefault();failSpace(Error('WebGL context lost'))}
  });
  loadingStage(3,'Opening the track');
  kit=await import('./engine.js');
  if(signal.aborted)return;
  const lite=coarse.matches||!!(navigator.deviceMemory&&navigator.deviceMemory<6);
  loadingStage(5,'Loading the race');
  const race=await kit.loadRace(root+'data/',lite,signal,pct=>{
    if(!signal.aborted)loadingStage(5+pct,'Loading the race');
  });
  if(signal.aborted)return;
  world=new kit.World(pad3,race,{lite,aa:lite?0:4,detail:1,pixels:lite?1296000:3564000});
  await world.load(f=>{if(!signal.aborted)loadingStep(f)});
  if(ctx.isContextLost())throw Error('Graphics context lost');
  stick=new kit.Joystick(pad3,{
    view:()=>mode,live:started,reduced:()=>motion.matches,
    clean:()=>space.classList.contains('clean'),
    drag:active=>{dragging=active},
    wake:()=>{if(!manualClean)wakeDeck()},changed:()=>{interrupt();schedule()},
    single:()=>{if(started())toggle3()},double:()=>{if(started())reset3()},
    touch:was=>{if(started())clearDeck(!was)}
  });
  can.addEventListener('pointerdown',()=>{interrupt();closeMenus()},{capture:true});
  can.addEventListener('wheel',interrupt,{capture:true,passive:true});
  for(const type of ['gesturestart','gesturechange','gestureend'])can.addEventListener(type,e=>e.preventDefault(),{passive:false});
}
function oncePainted(){return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))}
function haltFlight(){
  clearTimeout(fadeId);
  flight.pause();
  $('arrival').hidden=true;
  flight.classList.remove('exposed');
  if(flight.hasAttribute('src')){flight.removeAttribute('src');flight.load()}
}
function takeOff(onFlag,modeKey,t,ride){
  clearTimeout(fadeId);
  const shape=innerWidth>=innerHeight?'wide':'tall';
  coverShot=shape;
  $('arrival').hidden=false;
  flight.classList.remove('exposed');
  if(ride){$('arrivalStill').src='/share/fpv.jpg';return}
  $('arrivalStill').src=reels.plates[shape];
  if(!onFlag||!alsoMotion()){
    const pair=[1254,1445,2645,3769,5369,5783].includes(t);
    if(onFlag)$('arrivalStill').src=reels.covers[shape].orbit;
    else if(pair)$('arrivalStill').src=document.body.dataset.plates+'film'+t+'-960.webp';
    else if(modeKey==='lens')$('arrivalStill').src=root+'angles/'+moments3[scene3(t)][0]+'-lens.webp';
    else if(!onFlag)$('arrivalStill').src=reels.plates[modeKey];
    return;
  }
  flight.muted=true;
  flight.src=reels.flight[shape];
  flight.play().catch(()=>{ /* The still remains until a live frame is drawn. */ });
}
flight.addEventListener('playing',()=>{
  if(space.open&&!chosen&&space.dataset.state==='load')flight.classList.add('exposed');
});
export async function open3(args,delegate){
  bridge=delegate;
  retryPose=args;
  const {f=flag,view='orbit',car=95,intro=false,offset=null,cc=false}=args;
  const token=++visit;
  clearTimeout(destroyId);
  clearTimeout(timer);
  loadCues();
  subs=cc;
  space.classList.add('ready');
  $('leave').focus({preventScroll:true});
  hideShare();
  clearTimeout(copied);
  set($('studio').querySelector('span'),'Share view');
  if(broken&&!loading){release3();broken=false}
  live=changing=spin=dragging=chosen=manualClean=deckFocus=false;
  loopStart=rateCount=rateSince=0;
  closeMenus();
  space.classList.remove('clean');
  space.querySelector('.spaceHeader').inert=$('replayBar').inert=false;
  space.dataset.state='load';
  $('driverBox').hidden=$('replayBar').hidden=$('recover').hidden=$('unclean').hidden=$('subtitles').hidden=true;
  $('seekTip').hidden=true;
  $('loadPrompt').hidden=$('landing').hidden=$('progressLine').hidden=$('spaceBrand').hidden=false;
  tick3=clamp3(f);
  mode=poses.includes(view)?view:'orbit';
  driver3=people.some(p=>p.car===car)?car:95;
  const tour=intro&&tick3===flag&&mode==='orbit'&&driver3===95;
  set($('arrivalTitle'),args.ride?'Ride with McQueen':tour?'Every angle.':moments3[scene3(tick3)][1]);
  set($('loadPrompt'),args.ride?'Drag to look around. Switch cars at any time.':tour?'Choose a camera. Drag to look around.':intended()+' · '+timecode(tick3));
  loadingStage(0,'Loading the race');
  describe();
  document.title=args.ride?'McQueen’s POV · Cars · The Last Lap':'Explore in 3D · Cars · The Last Lap';
  takeOff(tour,mode,tick3,args.ride);
  speed3=1;
  score.muted=video.muted;
  score.volume=video.volume;
  score.pause();
  $('roll3d').disabled=false;
  pending3=tick3;
  score.preload='metadata';
  videoFallback=false;
  score.src=reels.flight.commentary;
  score.playbackRate=1;
  if(score.readyState)set3dTime();
  try{
    // Paint the loading surface before compiling or uploading anything.
    await oncePainted();
    if(!space.open||token!==visit)return;
    if(loading)await loading.catch(()=>{});
    if(!space.open||token!==visit)return;
    if(broken){release3();broken=false}
    if(!world?.valid){
      download=new AbortController();
      timer=setTimeout(()=>download?.abort(),120000);
      const own=download;
      loading=build3(own.signal).finally(()=>{
        clearTimeout(timer);loading=null;download=null;sleep3();
        if(own.signal.aborted&&!space.open){release3();broken=false}
      });
      await loading;
      if(own.signal.aborted && space.open && token===visit)throw Error('Loading interrupted');
    }
    if(!space.open||token!==visit||broken)return;
    loadingStage(98,'Focusing the camera');
    resize3();
    stick.reset();
    releaseGate();
    const cameraInFlight=()=>tour&&!chosen&&alsoMotion()&&flight.classList.contains('exposed')&&flight.videoWidth>0;
    const filmRatio=()=>flight.videoWidth/flight.videoHeight;
    let running=cameraInFlight();
    if(offset)stick.cap(offset);
    const initial=()=>offset&&!chosen?offset:pose();
    if(running)matchGate(filmRatio(),performance.now());
    applyPose(running?flightPose(flight.currentTime*48/203,filmRatio()):initial());
    world.reset();draw3();
    await oncePainted();
    if(!space.open||token!==visit||broken)return;
    running=cameraInFlight();
    const seconds=flight.currentTime;
    spin=running&&seconds<203/48;
    const now=performance.now();
    moveStart=now-1000*seconds;
    if(running)matchGate(filmRatio(),now);
    else releaseGate();
    applyPose(running?flightPose(seconds*48/203,filmRatio()):initial());
    draw3();
    loadingStage(100,'Ready');
    live=true;
    space.dataset.state='live';
    $('driverBox').hidden=$('replayBar').hidden=false;
    $('spaceBrand').hidden=$('landing').hidden=true;
    describe();shutter();timeDisplay(true);
    if(!spin)flight.pause();
    fadeId=setTimeout(haltFlight,motion.matches?0:235);
    measure3.observe(stage3);
    schedule();wakeDeck();
    // Only the short ride link requests muted playback. Exact shared frames stay paused.
    if(args.ride&&!chosen&&!document.hidden&&alsoMotion()&&!$('roll3d').disabled){
      score.muted=true;
      play3(true);
    }
  }catch(e){
    if(token===visit)failSpace(e);
    else {broken=!!world&&!world.valid;sleep3()}
  }
}
export function close3(){
  ++visit;
  clearTimeout(timer);download?.abort();
  if(loading)broken=true;
  cancelAnimationFrame(renderId);renderId=0;
  clearTimeout(hideId);clearTimeout(resolveId);measure3.disconnect();
  live=spin=false;
  score.pause();score.removeAttribute('src');score.load();
  haltFlight();closeMenus();hideShare();
  if(ownFull&&document.fullscreenElement)document.exitFullscreen()?.catch(()=>{});
  ownFull=false;
  sleep3();
}
function matchFilm(){
  const run=isRunning();
  pause3();interrupt();
  bridge.film(currentPose(),run);
}
function full3(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else if(document.documentElement.requestFullscreen){
    ownFull=true;
    document.documentElement.requestFullscreen().catch(()=>{ownFull=false});
  }
}
function paintExpand(){
  const yes=!!document.fullscreenElement;
  if(!yes)ownFull=false;
  $('envelop').hidden=!document.fullscreenEnabled;
  $('envelop').setAttribute('aria-label',yes?'Exit full screen':'Full screen');
  setSprite('envelop',yes?'shrink':'expand');
}
document.addEventListener('fullscreenchange',paintExpand);
paintExpand();
$('reloadWorld').onclick=()=>open3(retryPose,bridge);
$('rescueFilm').onclick=()=>bridge.show('race');
$('rescueWalk').onclick=()=>bridge.show('walkthrough');
export function cancel(){
  if(!space.querySelector('.share-note').hidden){hideShare();$('studio').focus()}
  else if(!$('people').hidden||!$('landmarks').hidden){
    const owner=$('people').hidden?'sceneChoice':'driverButton';
    closeMenus();wakeDeck();
    $(owner).focus({preventScroll:true});
  }
  else if(space.classList.contains('clean'))wakeDeck();
  else bridge.exit();
}
$('driverButton').onclick=()=>menuToggle('people');
$('sceneChoice').onclick=()=>menuToggle('landmarks');
$('roll3d').onclick=toggle3;
$('centerView').onclick=reset3;
$('speed3d').onclick=changeSpeed;
$('toFilm').onclick=matchFilm;
$('sound3d').onclick=mute3;
$('text3d').onclick=()=>{subs=!subs;timeDisplay(true);shutter()};
$('clean').onclick=()=>clearDeck(true);
$('unclean').onclick=()=>{wakeDeck();$('clean').focus({preventScroll:true})};
$('envelop').onclick=full3;
$('studio').onclick=shareView;
$('closeShare').onclick=()=>{hideShare();$('studio').focus()};
for(const b of modes)b.onclick=()=>changeMode(b.dataset.mode);
for(const p of people){
  const b=document.createElement('button'),img=document.createElement('img');
  b.dataset.car=p.car;
  img.src=reels.plates[p.car];img.alt='';
  b.append(img,p.car+' '+p.name);
  b.onclick=()=>{changeMode(mode==='lens'?'orbit':mode,p.car);$('driverButton').focus({preventScroll:true})};
  $('people').append(b);
}
for(const [f,label] of moments3){
  const b=document.createElement('button');
  b.innerHTML='<time>'+clock(time3(f))+'</time><span>'+label+'</span>';
  b.dataset.moment=f;
  b.onclick=()=>{
    pause3();closeMenus();seek3(f);
    reset3();$('sceneChoice').focus({preventScroll:true});
  };
  $('landmarks').append(b);
  if(f>flag){
    const i=document.createElement('i');
    i.style.left=(f-first3)*100/(last3-first3)+'%';
    $('tics').appendChild(i);
  }
}
rail3.addEventListener('pointerdown',e=>{
  if(!started())return;
  changing=true;ranBefore=isRunning();pause3();
  try{rail3.setPointerCapture(e.pointerId)}catch{}
});
rail3.addEventListener('input',()=>{
  if(!changing&&isRunning())pause3();
  seek3(+rail3.value);
});
function endDrag(){
  if(!changing)return;
  changing=false;
  if(started()&&ranBefore)play3();
  ranBefore=false;
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])rail3.addEventListener(type,endDrag);
rail3.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse')return;
  const b=rail3.getBoundingClientRect(),f=clamp3(Math.round(first3+(last3-first3)*(e.clientX-b.left)/b.width));
  const label=$('seekTip');
  label.hidden=false;
  set(label,clock(time3(f))+' · '+moments3[scene3(f)][1]);
  label.style.left=clamp3(e.clientX-b.left-label.offsetWidth/2,0,b.width-label.offsetWidth)+'px';
});
rail3.addEventListener('pointerleave',()=>{$('seekTip').hidden=true});
space.addEventListener('pointerdown',e=>{
  deckFocus=false;
  if(!e.target.closest('.chooser'))closeMenus();
  if(!e.target.closest('.share-note'))hideShare();
  if(!e.target.closest('#track,#unclean'))wakeDeck();
});
space.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'&&!manualClean&&!dragging&&started()&&isRunning())wakeDeck();
});
space.addEventListener('focusin',e=>{
  const box=e.target.closest('.chooser');
  if(!box)closeMenus();
  if(e.target!==pad3&&e.target!==$('unclean'))wakeDeck();
});
space.addEventListener('keydown',e=>{
  // A repeated native dialog cancel can be non-cancelable in Chromium.
  // Give Escape to the open menu before the browser sees a dialog close.
  if(e.key==='Escape'&&space.classList.contains('ready')){
    e.preventDefault();
    if(!e.repeat)cancel();
    return;
  }
  if(e.altKey||e.ctrlKey||e.metaKey||e.target===$('lensLink'))return;
  const k=e.key.toLowerCase();
  if(k==='tab')deckFocus=true;

  if(k===' '&&!started()&&!deckFocus){e.preventDefault();return}
  if(['1','2','3','4','5'].includes(k)){
    e.preventDefault();if(!e.repeat&&!broken)changeMode(poses[+k-1]);return;
  }
  if(!started())return;
  const box=e.target.closest('.menu');
  if(box&&['arrowup','arrowdown'].includes(k)){
    e.preventDefault();
    const b=e.target;
    (k==='arrowup'?(b.previousElementSibling||box.lastElementChild):(b.nextElementSibling||box.firstElementChild)).focus();
    return;
  }
  if(k===' '&&deckFocus&&e.target.matches('button,a'))return;
  if(e.target===rail3&&['arrowleft','arrowright','arrowup','arrowdown','home','end'].includes(k))return;
  if(![' ','k','h','m','c','f','r','d',',','.','arrowleft','arrowright','arrowup','arrowdown','-','=','+'].includes(k))return;
  e.preventDefault();
  if(e.repeat&&[' ','k','h','m','c','f','r','d'].includes(k))return;
  if(k==='h'){clearDeck(!space.classList.contains('clean'));return}
  wakeDeck();
  if(k===' '||k==='k')toggle3();
  else if(k==='m')mute3();
  else if(k==='c')$('text3d').click();
  else if(k==='f')full3();
  else if(k==='r')reset3();
  else if(k==='d')changeMode(mode==='lens'?'orbit':mode,mode==='lens'?driver3:people[(people.indexOf(selectedDriver())+1)%3].car);
  else if(k===','||k==='.'){pause3();seek3(tick3+(k==='.'?1:-1))}
  else{
    interrupt();
    if(k==='arrowleft'||k==='arrowright')stick.goal.az+=k==='arrowleft'?-.165:.165;
    else if(k==='arrowup'||k==='arrowdown')stick.goal.el+=k==='arrowup'?.083:-.083;
    else stick.goal.zoom+=k==='-'?.15:-.15;
    stick.cap();schedule();
  }
});
motion.addEventListener('change',()=>{
  if(motion.matches&&space.open){flight.pause();interrupt();schedule()}
});
document.addEventListener('visibilitychange',()=>{
  if(!space.open)return;
  if(document.hidden){
    if(started()){pause3();interrupt()}
    cancelAnimationFrame(renderId);renderId=0;flight.pause();
  }else if(started()){resize3();wakeDeck()}
});
window.addEventListener('pagehide',e=>{
  if(!loading&&world)release3();
});
