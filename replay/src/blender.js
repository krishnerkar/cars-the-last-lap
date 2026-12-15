// A camera baked by Blender already includes the mount, tracking constraints,
// cuts and the artist's changes to the child lens. Its frames are authoritative.
// No imported data is executable and it never leaves this browser.
import {Euler} from 'three';
import {Q,V,clamp,right,mix} from './race.js';

const sane=(r,n)=>Array.isArray(r)&&r.length===n&&r.every(Number.isFinite);
export function fromBlender(file,fail){
  if(file.source!=='Blender'||file.keyframes!=null)fail();
  const {camera,frameStart:a,frameEnd:b,optics,aspect}=file;
  if(!Array.isArray(camera)||!Array.isArray(optics)||camera.length!==b-a+1||camera.length!==optics.length)fail();
  for(let i=0;i<camera.length;i++){
    const r=camera[i],g=optics[i];
    if(!sane(r,11)||r[0]!==i+a||Math.max(Math.abs(r[1]),Math.abs(r[2]),Math.abs(r[3]))>=2800||
       Math.abs(r[4]**2+r[5]**2+r[6]**2+r[7]**2-1)>=.001||r[8]<=.1||r[8]>=155||
       r[9]<=.01||r[9]>=5200||r[10]<.001||r[10]>4)fail();
    if(!sane(g,4)||g[0]<1||g[0]>100||g[1]<0||g[1]>128||g[2]<.01||g[2]>1||Math.abs(g[3])>=20)fail();
    const mm=.5*g[0]/Math.tan(r[8]*Math.PI/360);
    if(mm<1||mm>1200)fail();
  }
  return {a,b,camera,optics,aspect,cuts:file.cuts};
}
export const headAt=(path,f)=>path.cuts[right(path.cuts,f+1e-6,0)][0];
export const atRig=(track,f)=>track?.rig||(track?.rigs?track.rigs[clamp(Math.floor(f+1e-6)-track.frameStart,0,track.rigs.length-1)]:null);
const tail=new Q(),rot=new Euler(),delta=new V();
export function absolute(unit,camera,f,device){
  const {rig,aspect}=device;
  // Use shortest-arc rotation and linear position at subframes. Never
  // interpolate over a hard cut, even when adjacent cameras share a driver.
  const idx=right(rig.cuts,f+1e-6,0),lo=rig.cuts[idx][0],hi=(rig.cuts[idx+1]?.[0]??rig.b+1)-1;
  f=clamp(f,lo,hi);
  const i=Math.floor(f)-rig.a,j=Math.min(i+1,hi-rig.a),t=f-Math.floor(f);
  const r=rig.camera[i],s=rig.camera[j],g=rig.optics[i],h=rig.optics[j];
  const x=k=>mix(r[k],s[k],t),y=k=>mix(g[k],h[k],t);
  const p=unit.eye.set(x(1),x(2),x(3));
  const q=unit.quat.set(r[5],r[6],r[7],r[4]).normalize();
  if(t>0)q.slerp(tail.set(s[5],s[6],s[7],s[4]).normalize(),t);
  unit.onSet=f>=2257&&f<2389&&p.y>800&&p.z>220;
  const focus=x(9),height=y(0),raw=Math.tan(x(8)*Math.PI/360);
  const v=device.offset||{};
  // A nudge rotates the camera head on its recorded platform. Preserve the
  // original frame when centred and let a drag or a pinch override the head.
  if(v.az||v.el||v.x||v.y){
    const gain=Math.min(1.4,2*raw*rig.aspect);
    const pan=Math.atan(gain*(.363*(v.az||0)+(v.x||0)));
    const pitch=Math.atan(gain*(-.368*(v.el||0)-(v.y||0)));
    q.multiply(tail.setFromEuler(rot.set(-pitch,-pan,0,'YXZ'))).normalize();
  }
  const base=height/(2*raw);
  const mm=v.zoom?clamp(base/Math.exp(v.zoom),Math.min(base,5),Math.max(base,340)):base;
  unit.mm=mm;
  unit.focus=focus;
  unit.aim.copy(p).add(delta.set(0,0,-focus).applyQuaternion(q));
  camera.position.copy(p);camera.quaternion.copy(q);
  camera.aspect=aspect;
  camera.near=x(10);
  camera.far=unit.onSet?74:2500;
  const grow=rig.aspect>aspect?Math.min(2.28,rig.aspect/aspect):1;
  const heightFit=clamp(height*grow,1,100);
  camera.fov=clamp(2*Math.atan(heightFit/(2*mm))*180/Math.PI,.12,154.95);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  unit.glass={height:2*mm*Math.tan(camera.fov*Math.PI/360),stop:y(1),speed:y(2),comp:y(3)};
  return unit.aim;
}
