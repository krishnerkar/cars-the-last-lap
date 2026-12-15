import * as T from 'three';
import { unzlibSync } from 'fflate';

export const TAU=2*Math.PI, clamp=T.MathUtils.clamp, mix=T.MathUtils.lerp;
export const fade=(v,a,b)=>T.MathUtils.smoothstep(v,a,b);
export const V=T.Vector3, Q=T.Quaternion, M=T.Matrix4, Z=new V(0,0,1);
export const sleepFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
export const more=()=>new Promise(resolve=>setTimeout(resolve,0));
export const chapterAt=(list,value)=>list[right(list,value,0)];
export const mod=(n,x)=>((n%x)+x)%x;
export const toFrame=time=>{
  const raw=clamp(time*24+1,1,6048),f=Math.abs(raw-Math.round(raw))<.00001?Math.round(raw):raw;
  // Lap ellipsis. Do not interpolate through the centre of the oval.
  return (f>4062&&f<4063)?Math.round(f):f;
};
export function right(arr,f,k=-1){
  let lo=0,hi=arr.length;
  if(k<0){while(lo+1<hi){const m=lo+hi>>1;if(arr[m]<=f)lo=m;else hi=m;}}
  else{while(lo+1<hi){const m=lo+hi>>1;if(arr[m][k]<=f)lo=m;else hi=m;}}
  return lo;
}
export function linear(xs,ys,x){
  let a=right(xs,x);
  if(xs[a]>=x||a==xs.length-1)return ys[a];
  return ys[a]+(x-xs[a])/(xs[a+1]-xs[a])*(ys[a+1]-ys[a]);
}
export function sample(a,f){
  const x=clamp(f-1,0,a.length-1),i=x|0;
  return x===i?a[i]:a[i]+(a[i+1]-a[i])*(x-i);
}
export function delta32(raw,start,n,rate){
  const a=new Float32Array(n);
  let delta=0,x=0,step=1/rate;
  for(let i=0,j=start;i<n;i++,j++){
    const d=raw[j]|raw[j+n]<<8|raw[j+n*2]<<16|raw[j+n*3]<<24;
    delta=(delta+d)|0;
    x=(x+delta)|0;
    a[i]=step*x;
  }
  return a;
}
export function readMisc(misc,compressed){
  const packed=unzlibSync(compressed),n=packed.length/4;
  const a=new Uint32Array(n);
  for(let i=0;i<n;i++)a[i]=packed[i]|packed[i+n]<<8|packed[i+n*2]<<16|packed[i+n*3]<<24;
  const data=new Float32Array(a.buffer);
  const out={};
  for(const [key,[start,count,width]] of Object.entries(misc)){
    const block=data.subarray(start,start+count*width);
    out[key]={block,count,width,row:i=>block.subarray(i*width,(i+1)*width)};
  }
  return out;
}
export class Race{
  constructor(meta,poses,feeds){
    this.meta=meta;
    this.feeds=feeds;
    const raw=unzlibSync(poses);
    let at=0;
    this.data=meta.parts.map(([n,r])=>{const block=delta32(raw,at,n,r);at+=4*n;return block;});
    if(at!==raw.length)throw Error("Missing animation data");
    this.views=Object.fromEntries(Object.entries(meta.cameras).map(([k,v])=>[k,v.map(x=>this.data[x])]));
    this.leads=Object.fromEntries(Object.entries(meta.telemetry).map(([k,v])=>[Number(k),v.map(x=>this.data[x])]));
    this.lap=meta.lapLength;
    this.cuts=meta.cuts;
    this.frames=meta.frames;
    this.fps=meta.fps;
    this.duration=this.frames/this.fps;
    this.table=meta.road;
    this.step=(this.table.length-1)/this.lap;
    this.roadHint=0;
  }
  lapAt(time){return chapterAt(this.meta.lapAt,time)[1];}
  shotAt(f){return chapterAt(this.cuts,f);}
  feedAt(f){return right(this.feeds,Math.round(f));}
  at(n,f){
    const a=this.leads[n];
    return {s:sample(a[0],f),v:sample(a[1],f),slip:sample(a[2],f),y:sample(a[3],f)};
  }
  road(s,out=[]){
    const r=mod(s,this.lap)*this.step;
    const k=Math.min(this.table.length-2,r|0),a=r-k,h=this.table[k],j=this.table[k+1];
    for(let c=0;c<5;c++)out[c]=h[c]+a*(j[c]-h[c]);
    // The final sample shares the first sample's heading of zero. Follow
    // the short arc across the stripe, also at subframes during slow motion.
    if(Math.abs(j[3]-h[3])>Math.PI)out[3]-=Math.sign(j[3]-h[3])*a*TAU;
    return out;
  }
  nearest(x,y,k=0,a=512){
    // Short straight segments sampled densely enough for banked side cameras.
    let best=Infinity,b=k,s=0,side=0;
    for(let t=k-a;t<=k+a;t++){
      const j=t&1023,p=this.table[j],dx=x-p[0],dy=y-p[1],d=dx*dx+dy*dy;
      if(d<best){best=d;b=j;}
    }
    const pos=this.table[b],c=Math.cos(pos[3]),sn=Math.sin(pos[3]),dx=x-pos[0],dy=y-pos[1];
    const ds=clamp(dx*c+dy*sn,-1/this.step,1/this.step);
    side=dy*c-dx*sn;
    s=b/this.step+ds;
    return {idx:b,s,side,road:this.road(s)};
  }
  deck(x,y,k,a){
    const r=this.nearest(x,y,k,a),h=r.road[3],bank=r.road[4],c=Math.cos(bank),sn=Math.sin(bank);
    const A=8.91,B=12.63,D=B-A,Y=r.side;
    let width=Y/c,t=clamp((width-A)/D,0,1);
    // Solve the changing camber across the apron in horizontal coordinates.
    for(let i=0;i<3&&t>0&&t<1;i++)t=clamp((Y-A*c)/(D*(c+.5*(1-c)*t)),0,1);
    const z=t<=0? (A+D*.5-width)*sn:D*.5*(1-t)*(1-t)*sn;
    const roll=bank*(1-t),up=new V(-Math.sin(h)*Math.sin(roll),Math.cos(h)*Math.sin(roll),Math.cos(roll));
    return {...r,up,z,bank:roll};
  }
  view(name,f,eye,rotation){
    // Director cuts have different focal lengths, tracked cars and camera splines.
    if(name==='director'&&this.shotAt(Math.floor(f))[1]<Math.ceil(f))f=Math.floor(f);
    const a=this.views[name];
    eye.set(sample(a[0],f),sample(a[1],f),sample(a[2],f));
    rotation.set(sample(a[4],f),sample(a[5],f),sample(a[6],f),sample(a[3],f)).normalize();
    return {lens:sample(a[7],f),focus:sample(a[8],f)};
  }
  bind(channels){
    return channels.map(a=>[...a.slice(0,-2),this.data[a.at(-2)],this.data[a.at(-1)]]);
  }
}
import { fetchScene, take } from './load.js';
export { take, imageData, discard } from './load.js';

export async function loadRace(folder,lite,signal,progress){
  await fetchScene(folder,lite,signal,progress);
  const {meta,poses,feeds}=take('motion');
  return new Race(meta,poses,feeds);
}
