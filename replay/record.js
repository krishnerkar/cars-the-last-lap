// Capture harness. Appended to the unbundled deck module inside Playwright.
// Use the real camera state and scene graph. Only the clock and pixel budget
// change. Interactions are addressed with a zero-based frame on the video.
window.record3 = async function(i,ratio) {
  if(!started())throw Error('Race is still loading');
  if(!window.highRes){
    measure3.disconnect();
    world.aa=4;
    world.detailSoft=1;
    world.userLimit=9600000;
    world.maxDPR=ratio;
    world.resize(stage3.clientWidth,stage3.clientHeight,ratio,true);
    window.highRes=true;
  }
  interrupt();
  releaseGate();
  const step=walkthroughPose(i);
  const running=i>=84&&(i<340||i>=472);
  tick3=step.f;
  const cut=mode!==step.view;
  if(cut)changeMode(step.view);
  const args={driver:95,view:mode,playing:running,offset:step.offset||pose(),reduced:false,shutter:.405};
  applyPose(args.offset);
  cancelAnimationFrame(renderId);
  renderId=0;
  dirty=false;
  if(running&&(cut||world.frame!==step.f-1)){
    world.reset();
    world.render((step.f-2)/24,args);
  }
  world.render((step.f-1)/24,args);
  timeDisplay();
  shutter();
  setSprite('roll3d',running?'pauseReel':'play');
  set($('toFilm').querySelector('span'),running?'Watch film':'View in film');
  await Promise.all([...space.querySelectorAll('.spaceHeader img')].filter(el=>el.src).map(el=>el.decode()));
  return [step.f,mode,pad3.width,pad3.height];
};
