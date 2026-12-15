import * as T from 'three';
import { MeshoptDecoder } from 'meshoptimizer/meshopt_decoder.module.js';
import { unzlibSync } from 'fflate';
import { V,M,Q,linear,more,take,clamp } from './race.js';

const typed=buffer=>new Uint8Array(buffer.buffer,buffer.byteOffset,buffer.byteLength);
const u=new T.Euler();
const signed=x=>x<0?-1:1;
export class Channel{
  constructor(binding){
    this.b=binding;
    this.hint=0;
  }
  sample(f){
    const a=this.b,x=a[a.length-2],y=a[a.length-1],n=x.length;
    let i=this.hint;
    if(f<x[i]||i+1<n&&x[i+1]<=f){
      if(i+1<n&&x[i+1]<=f&&(i+2===n||x[i+2]>f))i++;
      else{
        let lo=0,hi=n;
        while(lo+1<hi){let j=lo+hi>>1;if(x[j]<=f)lo=j;else hi=j;}
        i=lo;
      }
      this.hint=i;
    }
    if(i+1===n||f<=x[i])return y[i];
    return y[i]+(f-x[i])/(x[i+1]-x[i])*(y[i+1]-y[i]);
  }
}
class Joint extends T.Object3D{
  constructor(a,race){
    super();
    this.matrixAutoUpdate=false;
    this.base=a.b?new M().set(...a.b):null;
    this.role=a.role;
    this.driver=a.n;
    this.name=(a.n||'Set')+' / '+a.role;
    this.channels=race.bind(a.a).map(x=>new Channel(x));
    this.pose=[a.l.slice(),a.q.slice(),a.s.slice()];
    this.animate(1);
  }
  animate(f){
    let [x,q,s]=this.pose;
    for(let i=0;i<this.channels.length;i++){
      const h=this.channels[i],a=h.b;
      this.pose[a[0]][a[1]]=h.sample(f);
    }
    this.position.fromArray(x);
    if(q.length==4)this.quaternion.set(q[1],q[2],q[3],q[0]).normalize();
    else this.quaternion.setFromEuler(u.set(q[0],q[1],q[2],'ZYX'));
    this.scale.fromArray(s);
    this.matrix.compose(this.position,this.quaternion,this.scale);
    if(this.base)this.matrix.premultiply(this.base);
    this.visible=Math.max(Math.abs(s[0]),Math.abs(s[1]),Math.abs(s[2]))>.00091;
    this.matrixWorldNeedsUpdate=true;
  }
}
class Expression{
  constructor(race,shape,geo,desc,delta){
    this.geometry=geo;
    this.bind=race.bind(shape[1]).map(x=>new Channel(x));
    this.coef=shape[0].slice();
    this.d=delta;
    this.k=desc.dm/32767;
    this.pos=geo.attributes.position;
    // The peeling tread moves mostly through deformation, independently of
    // its mount. Only the flexible strips need another vertex stream.
    if(desc.a==='rig'&&desc.dm>1){
      this.prior=new T.BufferAttribute(this.pos.array.slice(),3).setUsage(T.DynamicDrawUsage);
      geo.setAttribute('prior',this.prior);
    }
    this.rest=this.pos.array.slice();
    this.pos.setUsage(T.DynamicDrawUsage);
    this.last=-1;
    if(this.d.length!==this.coef.length*this.pos.count*3)throw Error('Invalid expression envelope');
    this.geometry.boundingSphere.radius+=2*desc.dm;
  }
  at(f){
    if(this.last===f)return;
    let changed=this.last<0;
    this.last=f;
    for(const entry of this.bind){
      const v=entry.sample(f);
      if(Math.abs(this.coef[entry.b[0]]-v)>.00005)changed=true;
      this.coef[entry.b[0]]=v;
    }
    if(!changed)return;
    const v=this.pos.array,d=this.d,b=this.rest,k=this.k,w=this.coef,n=w.length;
    for(let i=0,j=0;i<b.length;i+=3){
      let x=0,y=0,z=0;
      for(let h=0;h<n;h++,j+=3){
        const c=w[h];x+=c*d[j];y+=c*d[j+1];z+=c*d[j+2];
      }
      v[i]=b[i]+x*k;v[i+1]=b[i+1]+y*k;v[i+2]=b[i+2]+z*k;
    }
    this.pos.needsUpdate=true;
  }
}
function readGeo(label,a,buffer,offset){
  const g=a.a==='rig'&&a.d&&a.dm>1?new T.InstancedBufferGeometry():new T.BufferGeometry();
  g.instanceCount=1;
  const n=a.n;
  const verts=new Uint16Array(n*8),idx=n>65535?new Uint32Array(a.i):new Uint16Array(a.i);
  const p=new Float32Array(3*n),norm=new Int16Array(3*n),uv=new Float32Array(2*n),slot=new Uint16Array(n);
  MeshoptDecoder.decodeVertexBuffer(typed(verts),n,16,buffer.subarray(offset,offset+a.x));
  offset+=a.x;
  MeshoptDecoder.decodeIndexBuffer(typed(idx),a.i,idx.BYTES_PER_ELEMENT,buffer.subarray(offset,offset+a.y));
  const sn=1/(label==='hero'?16383:label==='grounds'?511:4095);
  const a0=a.offset?.[0]||0,a1=a.offset?.[1]||0,uvscale=a.uv/32767;
  const b=a.lo,w=a.s;
  for(let i=0,j=0,t=0;i<n;i++,j+=8,t+=3){
    p[t]=b[0]+w[0]*verts[j]/65535;
    p[t+1]=b[1]+w[1]*verts[j+1]/65535;
    p[t+2]=b[2]+w[2]*verts[j+2]/65535;
    slot[i]=verts[j+3];
    let x=verts[j+4]*sn-1,y=verts[j+5]*sn-1,z=1-Math.abs(x)-Math.abs(y);
    if(z<0){let c=(1-Math.abs(y))*signed(x);y=(1-Math.abs(x))*signed(y);x=c;}
    const scale=32766/Math.sqrt(x*x+y*y+z*z);
    norm[t]=Math.round(x*scale);norm[t+1]=Math.round(y*scale);norm[t+2]=Math.round(z*scale);
    uv[2*i]=(verts[j+6]-32768)*uvscale+a0;uv[2*i+1]=(verts[j+7]-32768)*uvscale+a1;
  }
  g.setIndex(new T.BufferAttribute(idx,1));
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('normal',new T.BufferAttribute(norm,3,true));
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setAttribute('packedMat',new T.BufferAttribute(slot,1));
  g.computeBoundingSphere();
  return g;
}
export class Cars{
  root=new T.Group();
  animated=[];
  nodes={};
  motion=[];
  hubs=[];
  localToEye=new M();
  expressions=[];
  eyes=[];
  grid={};
  track=[];
  meshes=[];
  constructor(race){
    this.race=race;
    this.root.name='Motor Speedway of the South';
    for(const group of ['hero','pack','grounds']){
      const m=race.meta[group];
      const chain=m.j.map(j=>new Joint(j,race));
      this.nodes[group]=chain;
      for(let i=0;i<chain.length;i++){
        const node=chain[i],n=node.driver;
        const parent=m.j[i].p;
        const p=parent===-1?this.root:parent===-2?this.grid[74].path:chain[parent];
        p.add(node);
        if(node.channels.length)this.animated.push(node);
        if(node.role.startsWith('Spin ')){
          node.slot=this.hubs.length+1;
          if(node.slot>192)throw Error('Unexpected number of wheel hubs');
          this.hubs.push(node);
          node.twist=new M();node.lastAngle=0;
        }
        if(node.role==='Path')this.grid[n]={n:Number(n),path:node,hero:group==='hero',gaze:new T.Vector2(),tyres:[],all:[],desc:race.meta.cars[n],decks:[]};
        if(node.role==='Body')this.grid[n].body=node;
        if(node.role.startsWith('Carrier'))this.grid[n].tyres.push(node);
      }
      for(const [n,a] of m.e){
        const channels=race.bind(a).map(x=>new Channel(x));
        this.eyes.push([this.grid[n],channels]);
      }
    }
    this.all=Object.values(this.grid);
  }
  async unpack(group,mat){
    await MeshoptDecoder.ready;
    const {geometry}=await take(group);
    const buf=unzlibSync(geometry),meta=this.race.meta[group],chain=this.nodes[group];
    let next=0,chunk=performance.now();
    for(const k of meta.geometry){
      let obj=k.j>=0?chain[k.j]:this.root;
      const g=readGeo(group,k,buf,next);
      next+=k.x+k.y;
      if(k.d){
        const d=new Int16Array(buf.slice(next,next+k.d).buffer);
        this.expressions.push(new Expression(this.race,meta.m[k.h],g,k,d));
        next+=k.d;
      }
      const mesh=new T.Mesh(g,g.attributes.prior?mat.flex:(mat[k.a]||mat.baseMat));
      mesh.matrixAutoUpdate=false;
      mesh.name=group+' / '+k.a+(obj.driver?' '+obj.driver:'');
      mesh.part=k.a;
      mesh.prev=new M();
      mesh.isStatic=obj===this.root;
      mesh.userData.motion=k.j>=0;
      mesh.car=group==='grounds'?null:this.grid[obj.driver];
      if(k.a==='tire'){
        const hub=obj.slot?obj:obj.parent?.slot?obj.parent:null;
        if(hub)mesh.hub=hub;
      }
      if(mesh.car)mesh.car.all.push(mesh);
      else this.track.push(mesh);
      this.meshes.push(mesh);
      if(mesh.material.userData.motion){
        mesh.onBeforeRender=drawState;
        if(!mesh.isStatic)this.motion.push(mesh);
      }
      obj.add(mesh);
      if(performance.now()-chunk>11){await more();chunk=performance.now();}
    }
    if(next!==buf.length)throw Error('Missing part of '+group);
  }
  at(f){
    if(this.lastFrame===f)return;
    for(const a of this.animated)a.animate(f);
    for(const a of this.expressions)a.at(f);
    for(const [car,channels] of this.eyes){
      car.gaze.set(channels[0].sample(f),channels[1].sample(f));
    }
    this.root.updateMatrixWorld();
    this.lastFrame=f;
  }
  // A chord through a fast wheel produces radial stripes on whitewall tyres.
  // Unroll it from the old transform so that the ordinary motion buffer
  // contains travelling and steering only. Integrate the actual swept arc
  // using the hub and axle in view space during the resolve.
  roll(camera,post,exposure){
    if(exposure<=0)return;
    const data=post.rotors.image.data;
    for(const n of this.hubs){
      const d=n.pose[1][1]-n.lastAngle;
      n.twist.makeRotationY(d);
      const t=this.localToEye.multiplyMatrices(camera.matrixWorldInverse,n.matrixWorld).elements;
      let at=(n.slot-1)*12;
      for(const k of [12,0,8]){
        const factor=k===12?1:1/Math.max(1e-9,Math.hypot(t[k],t[k+1],t[k+2]));
        for(let i=0;i<3;i++)data[at++]=t[k+i]*factor;
        data[at++]=k===12?Math.max(-6.283185,Math.min(6.283185,d*exposure)):0;
      }
    }
    for(const m of this.motion)if(m.hub)m.prev.multiply(m.hub.twist);
    const p=camera.projectionMatrix.elements;
    post.finish.uniforms.uGate.value.set(p[0],p[5],p[8],p[9]);
    post.rotors.needsUpdate=true;
  }
  expose(moving){
    for(const a of this.expressions)if(a.prior){
      a.geometry.instanceCount=moving?11:1;
    }
  }
  save(){
    for(const a of this.expressions)if(a.prior){
      a.prior.array.set(a.pos.array);
      a.prior.needsUpdate=true;
    }
    for(const n of this.hubs)n.lastAngle=n.pose[1][1];
    for(let i=0;i<this.motion.length;i++){
      let m=this.motion[i];
      m.prev.copy(m.matrixWorld);
    }
  }
  cull(camera,lite=false){
    const here=camera.position;
    for(const car of this.all){
      const d=here.distanceToSquared(car.path.position);
      const limit=car.hero?1000:lite?355:720;
      car.path.visible=d<limit*limit&&car.path.scale.x>.00091;
      const near=car.hero?620:lite?98:190;
      for(const m of car.all)if(m.part==='tire')m.visible=d<near*near;
    }
    if(this.track.length){
      for(const t of this.track){
        if(t.part==='mesh'||t.part==='lane'||t.part==='city'){
          const b=t.geometry.boundingSphere;
          const margin=t.part==='mesh'?150:t.part==='lane'?290:595;
          t.visible=here.distanceTo(b.center)<b.radius+margin+(lite?0:90);
        }
      }
    }
  }
  release(){
    for(const m of this.meshes)m.geometry.dispose();
    this.root.clear();
  }
}
function drawState(renderer,scene,camera,geo,mat){
  mat.uniforms.uLastModel.value=this.prev;
  mat.uniforms.uWheelTag.value=this.hub?.slot??0;
  if(this.car)mat.uniforms.uPupil.value=this.car.gaze;
  mat.uniformsNeedUpdate=true;
}
