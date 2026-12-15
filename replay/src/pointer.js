import {clamp} from './race.js';
// The input rig is relative to the moving camera, so a gesture is retained
// even while the race clock advances. Nothing is integrated into the car path.
export class Joystick{
  pad=new Map();
  moved=false;
  constructor(el,hooks){
    this.el=el;this.h=hooks;
    this.events=new AbortController();
    this.reset();
    const on=(el,name,fn,passive=false)=>el.addEventListener(name,fn,{passive,signal:this.events.signal});
    on(el,'pointerdown',e=>this.start(e));
    on(el,'pointermove',e=>this.move(e));
    on(el,'pointerup',e=>this.end(e,false));
    on(el,'pointercancel',e=>this.end(e,true));
    on(el,'lostpointercapture',e=>{if(this.pad.has(e.pointerId))this.end(e,true);});
    on(el,'contextmenu',e=>{if(this.h.live())e.preventDefault();});
    on(el,'wheel',e=>{
      if(!this.h.live())return;
      e.preventDefault();
      let factor=e.deltaMode===1?.035:e.deltaMode===2?.56:e.ctrlKey?.00945:.00171;
      this.goal.zoom+=clamp(factor*e.deltaY,-.373,.373);
      this.h.wake();
      this.cap();
      this.h.changed();
    });
  }
  reset(){
    clearTimeout(this.defer);
    this.goal={az:0,el:0,x:0,y:0,zoom:0};
    this.pos={...this.goal};
    this.dx=this.dy=0;
    this.pad.clear();
    this.lastTap=null;
    this.moved=false;
    this.h.drag(false);
  }
  cap(g=this.goal){
    const fpv=this.h.view()==='fpv';
    if(this.h.view()==='lens'){
      g.zoom=clamp(g.zoom,-1.926,1.927);
      g.el=clamp(g.el,-1.325,1.446);
      g.x=clamp(g.x,-.91,.91);
      g.y=clamp(g.y,-.735,.735);
      return;
    }
    g.zoom=clamp(g.zoom,fpv?-.94:this.h.view()==='drone'?-1.783:-.68,fpv?.304:this.h.view()==='drone'?2.22:3.446);
    g.el=clamp(g.el,fpv?-.635:this.h.view()==='drone'?-.61:-.316,fpv?1.21:1.16);
    if(fpv){g.az=clamp(g.az,-1.63,1.63);g.x=0;g.y=0;}
    g.x=clamp(g.x,-.662,.662);
    g.y=clamp(g.y,-.363,.447);
  }
  read(){
    const [a,b]=this.pad.values();
    if(!a)return null;
    if(!b)return {x:a.x,y:a.y,d:0};
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  start(e){
    if(!this.h.live())return;
    if(e.button>2||this.pad.size>=2)return;
    try{this.el.setPointerCapture(e.pointerId);}catch{return;}
    clearTimeout(this.defer);
    this.pad.set(e.pointerId,{x:e.clientX,y:e.clientY});
    this.startPt=this.read();
    this.pinchZoom=this.goal.zoom;
    this.time=e.timeStamp;
    this.moved=this.pad.size>1;
    if(this.moved){this.lastTap=null;this.h.drag(true);}
    this.right=e.shiftKey||e.button===1||e.button===2;
    this.dx=this.dy=0;
    this.wasClean=this.h.clean();
  }
  move(e){
    const item=this.pad.get(e.pointerId);
    if(!item||!this.h.live())return;
    const prev=this.read();
    item.x=e.clientX;item.y=e.clientY;
    const now=this.read();
    if(!this.moved){
      if(Math.hypot(now.x-this.startPt.x,now.y-this.startPt.y)<4)return;
      this.moved=true;
      this.lastTap=null;
      this.h.drag(true);
    }
    const w=Math.max(this.el.clientWidth,320),h=Math.max(250,this.el.clientHeight);
    const scale=1/Math.min(w,h*1.664);
    let x=(now.x-prev.x)*scale,y=(now.y-prev.y)*scale;
    const dt=clamp(e.timeStamp-this.time,7,64)/1000;
    const fpv=this.h.view()==='fpv';
    if((this.right||e.shiftKey||this.pad.size>1)&&!fpv){
      this.goal.x-=x*.883;this.goal.y+=y*.883;
      this.dx=this.dy=0;
    }else{
      x*=fpv?2.883:this.h.view()==='lens'?-3.56:-4.89;
      y*=fpv?2.341:3.52;
      this.goal.az+=x;this.goal.el+=y;
      this.dx=.51*this.dx+.49*clamp(x/dt,-5.6,5.6);
      this.dy=.51*this.dy+.49*clamp(y/dt,-3.7,3.7);
    }
    if(this.startPt.d>2&&now.d>2)this.goal.zoom=this.pinchZoom-Math.log(now.d/this.startPt.d);
    this.time=e.timeStamp;this.cap();this.h.changed();
    e.preventDefault();
  }
  end(e,cancel){
    if(!this.pad.delete(e.pointerId))return;
    if(this.pad.size){this.startPt=this.read();return;}
    this.h.drag(false);
    if(!this.h.live()&&this.startPt&&Math.hypot(e.clientX-this.startPt.x,e.clientY-this.startPt.y)>8)cancel=true;
    if(this.moved||cancel){
      if(cancel||e.timeStamp-this.time>63)this.dx=this.dy=0;
      this.h.wake();
      return;
    }
    const last=this.lastTap;
    this.lastTap={time:e.timeStamp,x:e.clientX,y:e.clientY};
    if(last&&e.timeStamp-last.time<307&&Math.hypot(last.x-e.clientX,last.y-e.clientY)<40){
      this.lastTap=null;
      clearTimeout(this.defer);
      this.h.double();
    }else if(e.pointerType==='touch'||e.pointerType==='pen'){
      this.h.touch(this.wasClean);
    }else{
      clearTimeout(this.defer);
      this.defer=setTimeout(()=>this.h.single(),221);
    }
  }
  tick(dt){
    const simple=this.h.reduced();
    dt=clamp(dt,.00001,.05);
    if(simple)this.dx=this.dy=0;
    if(!this.pad.size&&(Math.abs(this.dx)>.006||Math.abs(this.dy)>.006)){
      this.goal.az+=this.dx*dt;this.goal.el+=this.dy*dt;
      const q=Math.exp(-dt*9.8);
      this.dx*=q;this.dy*=q;
      this.cap();
    }
    let changed=false;
    const rate=simple?1:1-Math.exp(-dt*(this.pad.size?41:19));
    for(const k of ['az','el','zoom','x','y']){
      let n=this.goal[k]-this.pos[k];
      if(Math.abs(n)<.00009){if(n===0)continue;this.pos[k]=this.goal[k];}
      else this.pos[k]+=n*rate;
      changed=true;
    }
    return changed;
  }
  shifted(){return Object.values(this.goal).some(n=>Math.abs(n)>.007);}
  dispose(){clearTimeout(this.defer);this.events.abort();}
}
