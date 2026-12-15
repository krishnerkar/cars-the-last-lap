(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const {media,lib,plates} = document.body.dataset;
  const dialog = $('#screen'), video = $('video'), credits = $('#credit-sheet');
  const title = $('#title-film'), quality = $('#quality'), choose = $('select');
  const wait = $('.waiting'), message = $('.intermission'), retry = $('#again'), next = $('#next');
  const names = {race:'Full race', behind:'Behind the scenes', highlights:'Highlights', walkthrough:'3D walkthrough'};
  const streams = {auto:'play', wide:'wide', hd:'hd', save:'save'};
  const levels = {auto:0, wide:3840, hd:1920, save:768};
  const allowsHls = video.canPlayType('application/vnd.apple.mpegurl') && (!window.MediaSource || /Apple/.test(navigator.vendor));
  const low = navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || '');
  const hasDialog = typeof dialog.showModal === 'function';
  let source=0, current='', originTime=0, films=null, library=null, fallback=false;
  let idleTimer, loadingTimer, stallTimer, lastButton, error=false, activeCaption=false;
  const clipRoot = asset => asset==='walkthrough'?document.body.dataset.guide:media;
  const nativeFile = asset => clipRoot(asset)+asset+'.mp4';
  const adaptive = () => (current==='race'||current==='walkthrough')&&!document.body.hasAttribute('data-progressive');
  const hlsRoot = () => clipRoot(current)+current+'/';
  const manifest = () => hlsRoot()+streams[choose.value]+'.m3u8';
  function showTools() {
    dialog.classList.remove('idle');
    clearTimeout(idleTimer);
    if (!video.paused && !video.ended && message.hidden)
      idleTimer = setTimeout(() => dialog.classList.add('idle'),2400);
  }
  function waiting(active) {
    clearTimeout(loadingTimer); clearTimeout(stallTimer);
    wait.hidden=true;
    if(!active || !dialog.open || !message.hidden) return;
    loadingTimer=setTimeout(()=>{if(dialog.open && message.hidden)wait.hidden=false},350);
    stallTimer=setTimeout(()=>{if(dialog.open && message.hidden && video.readyState<3)defect()},16000);
  }
  function dispose() {
    ++source;
    waiting(false);
    if (films){films.destroy();films=null}
    video.pause();
    video.removeAttribute('src');
    video.replaceChildren();
    video.load();
  }
  function done(failed) {
    error=failed;
    waiting(false);
    video.controls=false;
    message.hidden=false;
    $('.intermission p').textContent=failed?'The video couldn’t load.':names[current];
    retry.textContent=failed?'Try again':'Watch again';
    const which=current==='race'?'behind':current==='walkthrough'?'explore':'race';
    next.textContent=failed?'Open MP4 ↗':which==='explore'?'Explore in 3D':names[which];
    next.href=!failed&&which==='explore'?'#explore':nativeFile(failed?current:which);
    if(failed)next.target='_blank';else next.removeAttribute('target');
    showTools();
  }
  function defect() {
    if(!dialog.open || !message.hidden) return;
    if (adaptive()&&!fallback) {
      const position=video.currentTime || originTime;
      fallback=true;
      run(position,true);
    } else done(true);
  }
  function loadLibrary() {
    if(window.Hls)return Promise.resolve(window.Hls);
    if(!library) library=new Promise((resolve,reject)=>{
      const node=document.createElement('script');
      node.src=lib;
      node.onload=()=> window.Hls?resolve(window.Hls):reject();
      node.onerror=()=>{node.remove();library=null;reject()};
      document.head.append(node);
    });
    return library;
  }
  function applySizeCap(){
    if(!films || !films.levels.length)return;
    if(choose.value!=='auto'){films.autoLevelCapping=-1;return}
    // Letterbox bars are not part of the image. Use only the projected picture size.
    const displayWidth=Math.min(video.clientWidth,video.clientHeight*3840/(current==='race'?1608:2160));
    const pixels=displayWidth*Math.min(window.devicePixelRatio||1,2);
    const small=matchMedia('(max-width: 900px)').matches && !document.fullscreenElement;
    const maxWidth=small ? (pixels>1430?1920:1280) : pixels>2200?3840:pixels>1400?1920:1280;
    const limit=films.levels.findIndex(s=>s.width===maxWidth);
    films.autoLevelCapping=limit;
  }
  function hlsQuality() {
    if(!films) return;
    const width=levels[choose.value];
    const index=films.levels.findIndex(s=>s.width===width);
    if(width && index<0){choose.value='auto'}
    applySizeCap();
    if(choose.value==='auto'){
      films.nextLevel=-1;
    } else {
      films.autoLevelCapping=-1;
      films.currentLevel=index;
    }
  }
  function run(position, shouldPlay) {
    if(video.textTracks.length && video.textTracks[0].mode==='showing')activeCaption=true;
    dispose();
    const ticket=source;
    const valid=()=>ticket===source && dialog.open;
    originTime=position;
    message.hidden=true;video.controls=true;quality.hidden=true;error=false;
    waiting(true);showTools();
    let track=document.createElement('track');
    track.kind='captions';track.srclang='en';track.label='English';track.src=clipRoot(current)+current+'.vtt';
    if(activeCaption)track.default=true;
    video.append(track);
    if(activeCaption)track.track.mode='showing';
    function play() {
      if(!valid() || !shouldPlay) return;
      video.play().catch(reason=>{
        if(!valid() || reason.name==='AbortError')return;
        if(reason.name==='NotAllowedError'){waiting(false);showTools();return}
        defect();
      });
    }
    const direct = (url,hls) => {
      if(!valid())return;
      quality.hidden=!hls;
      video.src=url;
      if(position>0)video.addEventListener('loadedmetadata',()=>{
        if(!valid())return;
        video.currentTime=position;
      },{once:true});
      video.load();play();
    };
    if(position>0&&!shouldPlay)video.addEventListener('loadedmetadata',()=>{
      if(valid() && Math.abs(position-video.currentTime)>.0002)video.currentTime=position;
    },{once:true});
    if(!adaptive()||fallback){direct(nativeFile(current),false);return}
    if(allowsHls){direct(manifest(),true);return}
    if(!window.MediaSource && !window.ManagedMediaSource){fallback=true;direct(nativeFile(current),false);return}
    // Cold start: request only playlist metadata while loading the JS decoder.
    // Keep all requests behind an intentional tap, click or keyboard activation.
    if(window.fetch && !window.Hls){
      for(const url of ['play.m3u8',(low?'low':'mobile')+'/join.m3u8']){
        fetch(hlsRoot()+url,{cache:'default'}).then(r=>r.ok?r.text():null).catch(()=>{});
      }
    }
    loadLibrary().then(Hls=>{
      if(!valid())return;
      if(!Hls.isSupported()){fallback=true;direct(nativeFile(current),false);return}
      const h=films=new Hls({
        startPosition:position, startLevel:low?0:-1,
        autoStartLoad:false, enableWorker:true, lowLatencyMode:false,
        capLevelToPlayerSize:false,
        maxBufferLength:15, maxMaxBufferLength:24, maxBufferSize:48e6,
        backBufferLength:12, abrEwmaDefaultEstimate:low?1e6:4.5e6,
        testBandwidth:false,debug:false
      });
      h.on(Hls.Events.ERROR,(_,info)=>{if(valid() && info.fatal)defect()});
      h.once(Hls.Events.MEDIA_ATTACHED,()=>{if(valid())h.loadSource(hlsRoot()+'play.m3u8')});
      h.once(Hls.Events.MANIFEST_PARSED,()=>{
        if(!valid())return;
        quality.hidden=false;
        if(choose.value==='auto'){
          applySizeCap();
        } else {
          const i=h.levels.findIndex(s=>s.width===levels[choose.value]);
          if(i>=0){h.loadLevel=i;h.startLevel=i}
        }
        h.startLoad(position);
        play();
      });
      h.attachMedia(video);
    }).catch(()=>{if(valid())defect()});
  }
  const space=$('#space'), enter=$('#enterSpace'), toSpace=$('#toSpace');
  const normal=e=>!e.defaultPrevented && e.button===0 && !e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;
  const posterTitle=document.body.dataset.posterTitle||document.title;
  const inRace=f=>f>=768&&f<=5996;
  let forwarding=false, panel=null, currentPage='', ticket3=0, deck, cssPromise, angle, openedFrom;
  const highlights=[[1,19,161],[20,47,230],[48,93,740],[94,111,786],[112,147,1249],[148,171,1393],[172,263,1417],[264,284,2825],[285,311,2875],[312,334,2927],[335,364,2962],[365,447,3209],[448,471,3400],[472,498,3640],[499,553,3684],[554,586,3751],[587,615,3818],[616,642,3883],[643,666,4063],[667,754,4436],[755,784,4626],[785,807,4977],[808,821,5059],[822,899,5120],[900,942,5351],[943,994,5411],[995,1026,5516],[1027,1384,5664],[1385,1438,6022]];
  // Every Angle is a frame-stepped recording of this deck. The two holds
  // extend the movie clock without changing the underlying race.
  function walkthroughPose(i){
    if(i<0||i>=616)return {f:3769,view:'orbit'};
    const f=3453+i-Math.max(0,Math.min(i-60,24))-Math.max(0,Math.min(i-340,132));
    let view='lens';
    if(i>=102&&i<153)view='drone';
    if(i>=153&&i<197)view='chase';
    if(i>=197&&i<273)view='fpv';
    if(i>=356&&i<496){
      const u=Math.min(1,Math.max(0,(i-361)/105));
      const az=-.34+2*Math.PI*(.11*u+.89*u*u*(3-2*u));
      const arc=Math.sin(Math.PI*u)**2;
      return {f,view:'orbit',offset:{az,el:-.12-.16*arc,zoom:.289-.23*arc,x:0,y:0}};
    }
    return {f,view};
  }
  const movieFrame=()=>Math.floor((video.readyState||video.currentTime?video.currentTime:originTime)*24+.0001);
  function raceFrame(){
    const frame=1+movieFrame();
    if(current==='race')return frame;
    if(current==='walkthrough')return walkthroughPose(frame-1).f;
    if(current==='highlights'){
      const row=highlights.find(([a,z])=>a<=frame&&frame<=z);
      return row?row[2]+frame-row[0]:0;
    }
    return 0;
  }
  function filmTools(){
    if(!dialog.open)return;
    const same=inRace(raceFrame());
    const action=same?'View in 3D':'Explore in 3D';
    if(toSpace.title!==action){
      toSpace.title=action;
      toSpace.querySelector('span').textContent=action;
    }
  }
  function show(clip,from=0,playNow=true,cc=false){
    if(!Object.hasOwn(names,clip))return;
    if(from>0 && !Number.isFinite(from))from=0;
    openPanel(dialog,clip,from?{frame:Math.round(from*24)+1}:{});
    current=clip;fallback=false;
    title.textContent=names[current];
    document.title=names[current]+' · Cars · The Last Lap';
    choose.value=low?'save':'auto';
    activeCaption=cc;
    toSpace.hidden=false;
    video.focus({preventScroll:true});
    run(from,playNow);
    filmTools();
  }
  // Switching between film and scene replaces the current stop. Back and Escape
  // always return to the same scroll position in the poster or the shot gallery.
  function takeDown(){
    if(!panel)return;
    const old=panel;
    panel=null;
    old.close();
    if(old===dialog){
      current='';
      dispose();
      clearTimeout(idleTimer);
      dialog.classList.remove('idle');
    }
    if(old===space){
      ++ticket3;
      deck?.close3();
    }
    document.title=posterTitle;
  }
  function openPanel(node,page,query={},path=null){
    const moving=!!panel;
    if(!moving){
      lastButton=document.activeElement;
      openedFrom=forwarding?history.state?.from||new URL("/",location.href).href:location.href;
    }
    if(panel!==node){
      takeDown();panel=node;
      node.showModal();
    }
    currentPage=page;
    const url=new URL(path||'/',location.href);
    if(!path){
      url.hash=page;
      for(const [key,value] of Object.entries(query))url.searchParams.set(key,value);
    }
    try{
      const method=(moving||forwarding)?'replaceState':'pushState';
      history[method]({filmPanel:page,from:openedFrom},'',url.href);
    }catch{}
  }
  function closePanel(node,back=false){
    if(panel!==node)return;
    takeDown();
    if(lastButton?.isConnected)lastButton.focus({preventScroll:true});
    if(!back && history.state?.filmPanel===currentPage)history.back();
    currentPage='';
  }
  function deckStyles(){
    if(!cssPromise)cssPromise=new Promise((resolve,reject)=>{
      const style=document.createElement('link');
      style.href=lib.replace('hls.min.js','deck.css');
      style.rel='stylesheet';
      style.onload=resolve;
      style.onerror=()=>{style.remove();cssPromise=null;reject(Error('Cannot load the camera controls'))};
      document.head.appendChild(style);
    });
    return cssPromise;
  }
  const bridge={
    exit:()=>closePanel(space),
    show,
    film:(pose,playing)=>{
      angle=pose;
      show('race',(pose.f-1)/24+.002,playing,pose.cc);
    }
  };
  async function explore(opts={intro:true}){
    const query=opts.f?{frame:opts.f,view:opts.view||'orbit',car:opts.car||95}:{};
    if(opts.cc)query.cc='1';
    if(opts.offset)Object.assign(query,opts.offset);
    space.dataset.state='load';
    openPanel(space,'explore',query,opts.ride?'/fpv':null);
    const linked=++ticket3;
    space.classList.remove('ready');
    if(!deck)$('#preflight p').textContent='Opening the track…';
    try{
      const [module]=await Promise.all([import(lib.replace('hls.min.js','deck.js')),deckStyles()]);
      if(linked!==ticket3||!space.open)return;
      deck=module;
      await deck.open3(opts,bridge);
    }catch(cause){
      if(linked!==ticket3||!space.open)return;
      console.warn('3D camera unavailable',cause.message);
      space.classList.remove('ready');
      $('#preflight p').textContent='The camera couldn’t load.';
      $('#backupWalk').focus();
    }
  }
  function fromFilm(){
    const f=raceFrame(),cc=video.textTracks[0]?.mode==='showing';
    if(current==='walkthrough'){
      const {f,view,offset}=walkthroughPose(movieFrame());
      explore({f,view,offset,cc});
    }else if(inRace(f)){
      if(angle?.f===f)explore({...angle,cc});
      else explore({f,view:'lens',cc});
    }else if(current==='behind'){
      explore({f:3769,view:'orbit',cc});
    }else explore({intro:true,cc});
  }
  function readLocation(){
    if(!hasDialog)return;
    // /fpv starts on the same hood camera as the short film. Preserve other shared views.
    const ride=!location.hash && (location.pathname==='/fpv'||location.pathname==='/fpv/');
    const page=ride?'explore':location.hash.slice(1);
    if(page!=='explore'&&page!=='credits'&&!Object.hasOwn(names,page))return;
    const q=new URLSearchParams(location.search);
    const f=Number(q.get('frame'));
    // A directly shared URL gets its own landing page underneath the dialog.
    if(!forwarding)try{history.replaceState(null,'','/')}catch{}
    if(ride){
      explore({f:1217,view:'fpv',car:95,ride:true});
      return;
    }
    if(page==='explore'){
      if(!Number.isInteger(f)||!inRace(f)){explore();return}
      const offset={};
      const keys=['az','el','x','y','zoom'];
      for(const k of keys){
        const v=Number(q.get(k));
        offset[k]=Number.isFinite(v)?Math.max(-7,Math.min(7,v)):0;
      }
      const view=['fpv','chase','drone','orbit','lens'].find(v=>q.get('view')===v)||'orbit';
      const car=[95,86,43].find(n=>n===+q.get('car'))||95;
      explore({f,car,view,cc:q.get('cc')==='1',offset:keys.some(k=>q.has(k))?offset:null});
    }else if(page==='credits')openPanel(credits,'credits');
    else show(page,Number.isInteger(f)&&f>0&&f<=6180?(f-1)/24+.002:0);
  }
  if(hasDialog){
    for(const a of document.querySelectorAll('a[data-show]'))a.addEventListener('click',e=>{
      if(!normal(e))return;
      e.preventDefault();show(a.dataset.show,Number(a.dataset.time)||0);
    });
    $('#open-credits').addEventListener('click',e=>{
      if(!normal(e))return;
      e.preventDefault();openPanel(credits,'credits')
    });
    enter.onclick=e=>{if(normal(e)){e.preventDefault();explore()}};
    $('#shot3d').onclick=e=>{
      if(normal(e)){e.preventDefault();explore({f:Number(active)||1254,view:'lens'})}
    };
    $('#backupWalk').onclick=()=>show('walkthrough');
    toSpace.onclick=fromFilm;
    video.addEventListener('timeupdate',filmTools);
    $('#leave').onclick=bridge.exit;
    $('#exit').onclick=()=>closePanel(dialog);
    $('#credit-sheet button').onclick=()=>closePanel(credits);
    credits.onclick=e=>{if(e.target===credits)closePanel(credits)};
    for(const node of [dialog,credits,space])node.oncancel=e=>{
      e.preventDefault();
      if(e.cancelable&&node===space&&deck&&space.classList.contains('ready'))deck.cancel();
      else closePanel(node);
    };
    addEventListener('popstate',e=>{
      if(panel){closePanel(panel,true);return}
      if(e.state?.filmPanel){
        forwarding=true;
        try{readLocation()}finally{forwarding=false}
      }
    });
    addEventListener('pagehide',()=>{if(panel)closePanel(panel,true)});
    addEventListener('pageshow',e=>{
      if(e.persisted && !panel && history.state?.filmPanel){
        forwarding=true;
        try{readLocation()}finally{forwarding=false}
      }
    });
  }else enter.href=nativeFile('walkthrough');
  retry.onclick=()=>{
    if(error){show(current,video.currentTime||originTime);return}
    video.controls=true;message.hidden=true;video.currentTime=0;
    video.focus({preventScroll:true});video.play().catch(()=>show(current));
  };
  next.onclick=e=>{
    if(!error&&normal(e)){e.preventDefault();if(current==='walkthrough')fromFilm();else show(current==='race'?'behind':'race')}
  };
  choose.onchange=()=>{
    if(!dialog.open)return;
    if(films)hlsQuality();
    else if(allowsHls)run(video.currentTime,!video.paused);
    video.focus({preventScroll:true});
  };
  for(const type of ['fullscreenchange','resize'])addEventListener(type,()=>{
    if(films&&choose.value==='auto')applySizeCap();
  });
  for(const type of ['pointermove','pointerdown','keydown','focusin'])dialog.addEventListener(type,showTools,{passive:true});
  for(const type of ['waiting','stalled'])video.addEventListener(type,()=>{if(!video.paused && video.readyState<3)waiting(true)});
  for(const type of ['canplay','playing','seeked'])video.addEventListener(type,()=>{waiting(false);showTools()});
  video.addEventListener('pause',showTools);
  video.addEventListener('ended',()=>{if(dialog.open&&video.ended)done(false)});
  video.addEventListener('error',()=>{if(video.error && video.currentSrc && dialog.open)defect()});
  video.textTracks.addEventListener('change',()=>{
    if(video.textTracks.length)activeCaption=video.textTracks[0].mode==='showing';
  });
  dialog.addEventListener('keydown',e=>{
    if(e.target.closest('button, label, a')||e.metaKey||e.altKey||e.ctrlKey)return;
    if(e.key===' '||e.key.toLowerCase()==='k'){
      e.preventDefault();
      if(!message.hidden){retry.click();return}
      if(video.paused)video.play().catch(()=>{});else video.pause();
    }
    if(e.key===','||e.key==='.'){
      e.preventDefault();
      video.pause();
      const f=1+Math.floor(video.currentTime*24+.0001)+(e.key==='.'?1:-1);
      video.currentTime=Math.max(0,(f-1)/24+.002);
    }
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      video.currentTime=Math.max(0,Math.min(video.duration||0,video.currentTime+(e.key==='ArrowLeft'?-5:5)));
    }
    if(e.key.toLowerCase()==='m'){e.preventDefault();video.muted=!video.muted}
    if(e.key.toLowerCase()==='f'){
      e.preventDefault();
      if(document.fullscreenElement)document.exitFullscreen?.();
      else if(video.requestFullscreen)video.requestFullscreen().catch(()=>{});
      else video.webkitEnterFullscreen?.();
    }
  });
  // One matched, pre-rendered image pair at a time. Both plates swap together.
  const studio=$('#inside'),slider=$('#split'),plate=$('.match'),pair=$('#pair'),pick=$('.pickup');
  const strip=Array.from(document.querySelectorAll('.strip button'));
  const pickFrame=new URLSearchParams(location.search).get('frame');
  const requested=(!location.hash||location.hash==='#inside')&&strip.find(button=>button.dataset.frame===pickFrame);
  let active=0, request=0;
  function slide(){
    plate.style.setProperty('--split',slider.value+'%');
    slider.setAttribute('aria-valuetext',slider.value+'% Blender, '+(100-Number(slider.value))+'% final render');
  }
  function getPlate(type,f){
    const img=new Image();
    img.decoding='async';img.alt='';
    const url=w=>plates+type+f+'-'+w+'.webp';
    img.sizes='(max-width:760px) 100vw, min(91.32vw, 1920px)';
    img.srcset=(low?[960]:[960,1600,2400,3200]).map(w=>url(w)+' '+w+'w').join(', ');
    img.src=url(960);
    if(img.decode)return img.decode().then(()=>img);
    return new Promise((resolve,reject)=>{img.onload=()=>resolve(img);img.onerror=reject});
  }
  function loadShot(button) {
    const {frame:f,name,lens}=button.dataset;
    const seq=++request;
    $('.still-error').hidden=true;
    if(f===active){plate.removeAttribute('aria-busy');return}
    plate.setAttribute('aria-busy','true');
    Promise.all([getPlate('film',f),getPlate('clay',f)]).then(images=>{
      if(request!==seq)return;
      active=f;
      pair.replaceChildren(...images);
      pair.setAttribute('role','img');
      pair.setAttribute('aria-label',button.getAttribute('aria-label'));
      plate.removeAttribute('aria-busy');
      strip.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
      const sec=Math.floor((Number(f)-1)/24);
      const tc=[Math.floor(sec/60),sec%60].map(x=>String(x).padStart(2,'0')).join(':');
      $('#shot').textContent=name;
      $('#lens').textContent=lens;
      $('#shot3d').href='/?frame='+f+'&view=lens#explore';
      pick.dataset.time=String(sec);
      pick.href=nativeFile('race')+'#t='+sec;
      $('.pickup span').textContent='Watch from '+tc;
    }).catch(()=>{
      if(request!==seq)return;
      plate.removeAttribute('aria-busy');
      $('.still-error').hidden=false;
    });
  }
  function first(){
    for(const b of strip){
      const i=b.firstElementChild;
      i.src=plates+'cut'+b.dataset.frame+'-320.webp';
    }
    if(!active&&!request)loadShot(requested||strip[0]);
  }
  slider.addEventListener('input',slide);slide();
  for(const [i,b] of strip.entries()){
    b.addEventListener('click',()=>loadShot(b));
    b.addEventListener('keydown',e=>{
      if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
      e.preventDefault();
      const dest=strip[(i+(e.key==='ArrowLeft'?-1:1)+strip.length)%strip.length];
      dest.focus();loadShot(dest);
    });
  }
  studio.hidden=false;
  if(requested || location.hash==='#inside'){
    first();
    studio.scrollIntoView({block:'start',behavior:'instant'});
  }
  else if('IntersectionObserver'in window){
    const observer=new IntersectionObserver(rows=>{
      if(!rows.some(row=>row.isIntersecting))return;
      observer.disconnect();first();
    },{rootMargin:'0px 0px -1px 0px'});
    observer.observe(studio);
    $('.below').addEventListener('click',()=>{observer.disconnect();first()},{once:true});
  }else first();
  readLocation();
})();
