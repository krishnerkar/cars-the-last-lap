import * as T from 'three';
import {V,M,clamp,mix,fade,mod,sample,linear} from './race.js';
import {val} from './materials.js';
import film from './film.glsl';
import particles from './particles.vert';
import light from './particles.frag';
import cloud from './tire.frag';
// Same two silhouettes, metric dimensions and Euler order as the
// Geometry Nodes instancer. These are true solids, including at glancing angles.
function debrisForm(g,tread){
  const p=[],ix=[];
  if(tread){
    for(let r=0;r<=12;++r){
      let x=r/12;
      let h=.51*Math.cos(4.76*x+.893);
      let w=(.14+.32*Math.pow(Math.sin(Math.PI*x),.48))*(.86+.18*Math.cos(12.7*r+3.3));
      for(const [k,a,b] of [[0,-1,-1],[1,1,-1],[2,1,1],[3,-1,1]]){
        const i=r*4+k,j=r*4+((k+1)%4);
        p.push(x-.5+.029*Math.sin(i*5.19),w*a,h+.091*b+.249*a*Math.sin(x*6.73));
        if(r)ix.push(i-4,j-4,j,i-4,j,i);
      }
    }
    ix.push(3,2,1,3,1,0,48,49,50,48,50,51);
  }else{
    p.push(-.61,.116,.041,-.452,-.343,-.147,.446,-.479,-.112,.571,.052,.176,.361,.409,.186,-.349,.561,-.223,-.221,-.169,.663,.21,.116,-.781);
    for(let j=0;j<6;++j)ix.push(j,(j+1)%6,6,(j+1)%6,j,7);
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);
}
function instances(group,materials,capacity,method,extra,order){
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  for(const [name,k] of Object.entries({center:3,earlier:3,scaleP:3,spin:3,radiance:4,age:1})){
    g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(capacity*k),k).setUsage(T.DynamicDrawUsage));
  }
  const solid=method==='DEBRIS'||method==='TREAD';
  const opaque=method==='DEBRIS';
  if(solid)debrisForm(g,method==='TREAD');
  const adds=method==='FLASH'||method==='GLOW';
  const mat=new T.ShaderMaterial({
    defines:{...materials.extra,[method]:1},
    uniforms:{...materials.frame,...extra},glslVersion:T.GLSL3,vertexShader:particles,
    fragmentShader:film+(method==='VAPOR'?cloud:light),
    transparent:!opaque,depthTest:true,depthWrite:opaque,side:T.DoubleSide,
    blending:adds?T.AdditiveBlending:T.NormalBlending
  });
  mat.forceSinglePass=true;
  const self=new T.Mesh(g,mat);
  self.renderOrder=order;self.frustumCulled=false;self.start=()=>{g.instanceCount=0;};
  self.finish=()=>{
    self.visible=g.instanceCount>0;
    if(self.visible){
      for(const a of Object.values(g.attributes)){
        if(!a.isInstancedBufferAttribute)continue;
        a.clearUpdateRanges();
        a.addUpdateRange(0,g.instanceCount*a.itemSize);
        a.needsUpdate=true;
      }
    }
  };
  self.addParticle=(x,y,z,dx,dy,dz,l,w,h,vx,vy,vz,c,weight,alpha,t)=>{
    let i=g.instanceCount;
    if(i>=capacity)return;
    const a=g.attributes;
    a.center.setXYZ(i,x,y,z);a.earlier.setXYZ(i,x-dx,y-dy,z-dz);
    a.scaleP.setXYZ(i,l,w,h);a.spin.setXYZ(i,vx,vy,vz);
    a.radiance.setXYZW(i,c.r*weight,c.g*weight,c.b*weight,alpha);
    a.age.setX(i,t);
    g.instanceCount++;
  };
  group.add(self);
  return self;
}
function color(hex){return new T.Color('#'+hex);}
const flashes=[-1,15,20,28,58,134,139,245,245.768,248.34,253],clock=[-1,-0+15,22,33,63,140,145,257,257.768,257.768,262.428];
const lamps=['adcaff','eff9ff','658fff','dceaff'].map(color);
const pyro=['ffd66b','ff9028','fffbce','ff5112','ffc648','f31d33','8ac1ff','ff3d85'].map(color);
const flare=[84.24,36.43,161.37,19.03,56.21,85.,139.46,72.18];
const earth=['312019','24180b','263614','5c5722','58442b'].map(color);
const paint=['1c1b23','2b2832','1d1b23','191b22','302d39','6b6d83','3174a9','d82c36','2fa52f','d2b477'].map(color);
const steam=['d7deff','995628','bdc6d9','bbc8ea','afbdc7'].map(color);
const bright=[1.59,.756,1.146,1.486,1.252],thickness=[.183,.547,.157,.207,.022];
const oxidize=['fffabf','ffde7a','ff991d','ff510b','d52a07','ff3710'].map(color);
const stages=[0,.13,.34,.63,.82,1];
const bias=[.045,.27,0,.422,.152], heat=[106,49,184,26,73];
const ironColor=new T.Color();
function cool(k,u){
  const age=clamp(u*.79+bias[k],0,1);
  let l=0;while(l<4&&stages[l+1]<age)++l;
  ironColor.copy(oxidize[l]).lerp(oxidize[l+1],fade(age,stages[l],stages[l+1]));
  return ironColor;
}
const groups={plumes:[.193,1.39,4.03,5.04],show:[1.,1.,2.09,2.764],embers:[1.,.43,2.373,.75],clods:[1.,0.,24.,.949],chips:[1.,0.,12.,2.141]};
function rubber(group,lib,emissions){
  const g=new T.BufferGeometry();
  const pos=new Float32Array(emissions.count*12),uv=new Float32Array(emissions.count*12),index=new Uint16Array(emissions.count*6);
  for(let i=0;i<emissions.count;i++){
    const a=emissions.row(i),width=a[3];
    for(let k=0;k<3;k++){
      pos[i*12+k]=a[4+k]-a[10+k]*width;
      pos[i*12+3+k]=a[7+k]-a[13+k]*width;
      pos[i*12+6+k]=a[7+k]+a[13+k]*width;
      pos[i*12+9+k]=a[4+k]+a[10+k]*width;
    }
    uv.set([a[1],-1,a[0],a[2],-1,a[0],a[2],1,a[0],a[1],1,a[0]],12*i);
    const k=i*4;
    index.set([k,k+1,k+2,k,k+2,k+3],6*i);
  }
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('elapsed',new T.BufferAttribute(uv,3));
  g.setIndex(new T.BufferAttribute(index,1));
  const m=new T.ShaderMaterial({
    defines:lib.extra,uniforms:lib.frame,glslVersion:T.GLSL3,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-.62,polygonOffsetUnits:-1,side:T.DoubleSide,
    vertexShader:'uniform mat4 uPreviousVP;in vec3 elapsed;out vec3 e;out vec3 p;out vec4 a;out vec4 b;void main(){p=position;e=elapsed;a=projectionMatrix*viewMatrix*vec4(p,1.);b=uPreviousVP*vec4(p,1.);gl_Position=a;}',
    fragmentShader:film+'in vec3 e;in vec3 p;in vec4 a;in vec4 b;uniform float uCurrent;void main(){if(e.x>uCurrent)discard;vec3 c=e.z>.5&&e.z<1.5?vec3(.039,.011,.006):vec3(.012,.011,.019);float tint=.365+.136*sin(dot(p,vec3(113.,57.,3.)));float w=(1.-smoothstep(.47,1.,abs(e.y)))*tint;negative(throughAir(c,a.w),speedOf(a,b),a.w,w);}'
  });
  m.forceSinglePass=true;
  const mesh=new T.Mesh(g,m);
  mesh.renderOrder=2;group.add(mesh);
  return mesh;
}
function volumeNoise(){
  const n=64,block=new Uint8Array(n*n*n);
  let x=25865;
  for(let i=0;i<block.length;i++){
    x^=x<<13;x^=x>>>17;x^=x<<5;
    block[i]=x&255;
  }
  const t=new T.Data3DTexture(block,n,n,n);
  t.format=T.RedFormat;t.type=T.UnsignedByteType;t.minFilter=t.magFilter=T.LinearFilter;
  t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;t.needsUpdate=true;
  return t;
}
const seed=k=>((Math.imul((k+131)^(k<<12),611716771)>>>0)/4294967296);
export class Effects{
  group=new T.Group();
  frustum=new T.Frustum();
  vp=new M();
  sphere=new T.Sphere();
  p=new V();
  constructor(world,points){
    this.library=world.materials;
    this.rear=world.cars.grid[95].tyres;
    this.heat=[world.materials.frame.uHeatL.value,world.materials.frame.uHeatR.value];
    this.lite=world.lite;
    this.gpu=world.gpu;
    this.uniforms={uPixels:val(new T.Vector2()),uClip:val(new M()),uOpacity:val(1),uVapor:val(volumeNoise())};
    const attach=(n,type,order)=>instances(this.group,world.materials,n,type,this.uniforms,order);
    // Keep the small lens bloom on the physical stadium lamps. The color
    // and placement come from the same lighting rig as the rendered race.
    this.rail=world.race.meta.lights.filter(l=>l.p[2]>105).map(({p,r})=>{
      const [x,y,z]=p;
      const tint=new T.Color().fromArray(r).lerp(new T.Color(.56,.72,1.),.52);
      return {x:x*.993,y:y*.993,z:z-.53,tint};
    });
    this.flashes=attach(570,'FLASH',6);
    this.fire=attach(3400,'GLOW',8);
    this.bits=attach(2396,'DEBRIS',4);
    this.belts=attach(810,'TREAD',4);
    this.plume=attach(2090,'VAPOR',5);
    this.tread=rubber(this.group,world.materials,points.rubber);
    this.sections=[this.flashes,this.fire,this.bits,this.belts,this.plume];
    this.data=points;
    const time=points.time;
    this.clock=new Float32Array(time.count);
    for(let i=0;i<time.count;i++)this.clock[i]=time.block[2*i+1];
    this.work=new Array(2100).fill(null).map(()=>new Float64Array(17));
    this.list=[];
    world.scene.add(this.group);
  }
  press(time){
    const tick=linear(flashes,clock,time),out=this.flashes;
    for(const {x,y,z,tint} of this.rail)out.addParticle(x,y,z,0,0,0,3.26,3.26,3.26,1,0,0,tint,6.49,1,0);
    for(let i=0;i<4;i++){
      const {block,count,width}=this.data['bulbs'+i];
      for(let j=0;j<count;j++){
        let k=j*width;
        let u=(tick*block[k+4]+block[k+5])%1;
        if(u<0||u>.02041)continue;
        const r=block[k+3];
        let gate=1.-u*49;
        out.addParticle(block[k],block[k+1],block[k+2],0,0,0,r,r,r,1,0,0,lamps[i],28.,gate*gate,u);
      }
    }
  }
  emit(name,t,dt,camera){
    const range=this.data[name],{width:w,block:a,count}=range;
    if(!count)return;
    const [start,spread,fadeSlope,maxLife]=groups[name];
    if(t<a[1]||t>a[(count-1)*w+1]+maxLife)return;
    let lo=0,hi=count;
    while(lo+1<hi){
      let m=lo+hi>>1;
      if(a[m*w+1]<t-maxLife)lo=m;else hi=m;
    }
    const front=this.frustum;
    const eye=camera.position;
    const smoke=name==='plumes';
    const lit=name==='embers'||name==='show';
    let area=0;
    const square=this.sphere;
    const stash=this.list;
    stash.length=0;
    for(let i=lo;i<count;i++){
      const k=i*w,life=a[k+2],age=t-a[k+1];
      if(age<0)break;
      if(age>life)continue;
      const u=age/life,scale=Math.min(1,start+spread*u)*Math.min(1,fadeSlope*(1-u));
      if(scale<.014)continue;
      let x=a[k+3]+u*(a[k+6]+u*a[k+9]),y=a[k+4]+u*(a[k+7]+u*a[k+10]),z=a[k+5]+u*(a[k+8]+u*a[k+11]);
      const kind=a[k]|0;
      const sx=scale*a[k+12],sy=scale*a[k+13],sz=scale*a[k+14];
      const size=Math.max(sx,sy,sz);
      square.center.set(x,y,z);square.radius=size;
      if(!front.intersectsSphere(square))continue;
      const velx=a[k+6]+u*2*a[k+9],vely=a[k+7]+u*2*a[k+10],velz=a[k+8]+u*2*a[k+11];
      const step=Math.min(.42,dt/life);
      let prevX=step*velx,prevY=step*vely,prevZ=step*velz;
      if(smoke){
        const d2=square.center.distanceToSquared(eye);
        const row=this.work[stash.length];
        if(!row)continue;
        row[0]=d2;row[1]=x;row[2]=y;row[3]=z;row[4]=prevX;row[5]=prevY;row[6]=prevZ;
        row[7]=sx;row[8]=sy;row[9]=sz;
        row[10]=a[k+15]+u*a[k+18];row[11]=a[k+16]+u*a[k+19];row[12]=a[k+17]+u*a[k+20];
        row[13]=u;row[14]=kind;row[15]=i;row[16]=Math.min(1.,size*size/(d2+.01));
        area+=row[16];stash.push(row);
      }else if(lit){
        const hot=name==='embers';
        // The first few centimetres of each shower throw warm light onto the
        // bumper and the bank. Count the live sparks under each rear hub.
        if(hot && u<.33){
          for(const p of this.heat){
            const dx=x-p.x,dy=y-p.y,dz=z-p.z;
            p.w+=Math.max(0,1.-(dx*dx+dy*dy+dz*dz)*2.46)*(1.-u*3.);
          }
        }
        const exposure=hot?fade(square.center.distanceToSquared(eye),.53,3.59)*clamp(1.177-u*1.169,0,1.):clamp(1.-u*u*.51,.11,1.);
        const l=hot?sx+.002:sx;
        const w=hot?Math.max(sy*1.25,.00191):Math.max(sy*1.173,.087);
        const rgb=hot?cool(kind,u):pyro[kind];
        const power=hot?heat[kind]*.746:flare[kind]*.68;
        const yaw=a[k+17]+u*a[k+20],pitch=a[k+16]+u*a[k+19];
        const m=Math.cos(pitch);
        this.fire.addParticle(x,y,z,prevX,prevY,prevZ,l*(hot?.99:1.296),w,w,
          m*Math.cos(yaw),m*Math.sin(yaw),-Math.sin(pitch),rgb,power*exposure,hot?.94:1,u);
      }else{
        const clay=name==='clods',tread=!clay&&kind<5;
        const obj=tread?this.belts:this.bits;
        const plate=!clay&&kind>4;
        const chip=tread?.77:plate?(kind===8?.308:.618):1.;
        obj.addParticle(x,y,z,prevX,prevY,prevZ,sx*chip,sy*chip,sz*chip*(plate?.33:1.),
          a[k+15]+u*a[k+18],a[k+16]+u*a[k+19],a[k+17]+u*a[k+20],
          clay?earth[kind]:paint[kind],1.,!clay&&!tread?1.:0.,u);
      }
    }
    if(!smoke)return;
    stash.sort((a,b)=>b[0]-a[0]);
    const h=camera.projectionMatrix.elements[5];
    const density=clamp((this.lite?5.:15.)/Math.max(1.e-4,area*h*h/camera.aspect),.14,1);
    for(const a of stash){
      let keep=Math.max(density,Math.min(1.,.0084/Math.max(a[16],.00001)));
      if(seed(a[15])>keep)continue;
      const k=a[14];
      this.plume.addParticle(a[1],a[2],a[3],a[4],a[5],a[6],a[7],a[8],a[9],a[10],a[11],a[12],steam[k],bright[k],thickness[k]/Math.pow(keep,.925),a[13]);
    }
  }
  at(time,f,camera){
    this.uniforms.uPixels.value.set(1/this.gpu.domElement.width,1/this.gpu.domElement.height);
    this.uniforms.uClip.value=camera.projectionMatrix;
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    this.tread.visible=time>71.9;
    const absolute=sample(this.clock,(time+1)*24+1);
    const dt=clamp(absolute-(this.last||absolute),0,.099);
    for(const m of this.sections)m.start();
    this.press(time);
    for(let i=0;i<2;i++){
      const m=this.rear[i].matrixWorld.elements;
      this.heat[i].set(m[12]-m[8]*.17,m[13]-m[9]*.17,m[14]-m[10]*.17,0);
    }
    for(const kind of ['show','embers','plumes','clods','chips'])this.emit(kind,kind==='show'?time:absolute,dt,camera);
    for(const p of this.heat)p.w=1-Math.exp(-p.w*.117);
    for(const m of this.sections)m.finish();
    this.last=absolute;
  }
  dispose(){
    this.group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});
    this.uniforms.uVapor.value.dispose();
    this.group.clear();
  }
}
