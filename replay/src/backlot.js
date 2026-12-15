import * as T from 'three';
import {unzlibSync} from 'fflate';
import {take,mix,clamp,fade,M,V,linear} from './race.js';
import {val} from './materials.js';
import grade from './film.glsl';
import lotVert from './lot.vert';
import lotFrag from './lot.frag';
import sparksVert from './sparks.vert';
import sparksFrag from './sparks.frag';
import portrait from './portrait.glsl';

function poseMaterial(source){
  const fresh=new T.ShaderMaterial({
    defines:{...source.defines,STUDIO:1},uniforms:{...source.uniforms},
    vertexShader:source.vertexShader,
    fragmentShader:source.fragmentShader.replace('// SOUNDSTAGE',portrait),
    side:T.DoubleSide,glslVersion:T.GLSL3
  });
  return fresh;
}
function actor(stage,rig,mirror=false){
  const gaze=new T.Vector2((rig.n===86?1:-1)*.084,-.023);
  const root=new T.Group();
  if(mirror){root.scale.z=-1;root.position.z=-.011;}
  const roles=(obj,p)=>{
    for(let bone of obj.children){
      if(bone.isMesh){
        const g=stage.faces.get(bone.geometry)||bone.geometry;
        const a=new T.Mesh(g,stage.paint);
        a.onBeforeRender=function(renderer,scene,camera,geometry,material){
          material.uniforms.uLastModel.value=a.matrixWorld;
          material.uniforms.uPupil.value=gaze;
          material.uniformsNeedUpdate=true;
        };
        p.add(a);continue;
      }
      const skip=/^(Tongue|Shred|Axle)/.test(bone.role);
      if(skip)continue;
      const frame=new T.Group();
      if(bone.role.startsWith('Carrier')){
        frame.position.copy(bone.position);
        frame.position.z=rig.desc.r;
        frame.rotation.x=frame.position.y<0?.012:-.012;
      }
      p.add(frame);roles(bone,frame);
    }
  };
  roles(rig.path,root);return root;
}
// The first blend shape is the original grin on each bumper and the
// original focus control on the top and bottom edge of each painted lid.
function stillFace(expr,weight){
  const g=expr.geometry.clone(),p=g.getAttribute('position');
  const size=3*expr.coef.length;
  for(let i=0;i<p.count;i++){
    for(let k=0;k<3;k++)p.array[3*i+k]=expr.rest[3*i+k]+expr.k*weight*expr.d[i*size+k];
  }
  g.computeBoundingSphere();
  return g;
}
function staticPart(desc,bytes){
  const [count,indices,off,scale,ptr]=desc;
  const arr=new Uint16Array(bytes.buffer,bytes.byteOffset+ptr,count*12);
  const at=(i,k)=>arr[i+k*count];
  const position=new Float32Array(count*3),normal=new Float32Array(count*3);
  const tint=new Float32Array(count*4),uv=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    for(let k=0;k<3;k++){
      position[3*i+k]=at(i,k)*scale+off[k];
      normal[3*i+k]=at(i,k+3)/32767-1;
      tint[4*i+k]=(at(i,k+8)/24576)**2;
    }
    uv[2*i]=at(i,6)/65535;
    uv[2*i+1]=at(i,7)/65535;
    tint[4*i+3]=at(i,11);
  }
  const g=new T.BufferGeometry();
  for(const [key,data,n] of [['position',position,3],['uv',uv,2],['normal',normal,3],['surface',tint,4]]){
    g.setAttribute(key,new T.BufferAttribute(data,n));
  }
  const index=new Uint32Array(bytes.buffer,ptr+bytes.byteOffset+count*24,indices);
  g.setIndex(new T.BufferAttribute(new Uint16Array(index),1));
  g.computeBoundingSphere();
  return g;
}
function special(stage,desc,bytes,dust){
  const [count,n,ptr]=desc;
  const arr=new Float32Array(bytes.buffer,bytes.byteOffset+ptr,count*n*3);
  const geo=new T.BufferGeometry();
  const tint=new Float32Array(4*count),size=new Float32Array(count);
  for(let j=0;j<4;j++){
    const frame=new Float32Array(count*3);
    for(let i=0;i<count;i++)for(let k=0;k<3;k++)frame[i*3+k]=arr[(i*n+Math.min(n-1,j))*3+k];
    geo.setAttribute(['position','second','third','fourth'][j],new T.BufferAttribute(frame,3));
  }
  let seed=183;
  const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/(2**32);};
  for(let i=0;i<count;i++){
    const k=rand();
    let w=dust?[1.,.61,.357,.136]:k<.121?[13.891,.48,.231,.89]:k<.292?[29.6,24.1,19.6,1.]:k<.74?[17.91,7.85,.846,1.]:[6.8,2.9,1.,.866];
    tint.set(w,i*4);
    size[i]=dust?.231+.013*(i%22):(.0132+.053*rand())*(i<779?1.51:1.);
  }
  geo.setAttribute('tint',new T.BufferAttribute(tint,4));geo.setAttribute('size',new T.BufferAttribute(size,1));
  const shader=new T.ShaderMaterial({
    glslVersion:T.GLSL3,vertexShader:sparksVert,fragmentShader:grade+sparksFrag,
    uniforms:stage.surface.uniforms,
    defines:{...stage.surface.defines,...(dust?{SMOKE:1}:{})},
    transparent:true,depthWrite:false,blending:dust?T.NormalBlending:T.AdditiveBlending
  });
  stage.shaders.push(shader);stage.geometry.push(geo);
  const dots=new T.Points(geo,shader);dots.frustumCulled=false;dots.renderOrder=dust?1:2;
  return dots;
}
function setTransform(obj,f,fx,x,z,t,s){
  obj.position.set(linear(fx,x,f),0.,linear(fx,z,f));
  obj.rotation.set(.008,-.008,linear(fx,t,f),'ZYX');
  obj.scale.setScalar(linear(fx,s,f));
}
const origins={43:1120,86:1200,95:1280};
export class Backlot{
  static async create(world){
    const mat=world.materials;
    const [{info,block},wall,truck]=await Promise.all([take('lot'),mat.tex('wall2'),mat.tex('truck86')]);
    return new Backlot(world,info,unzlibSync(block),wall,truck);
  }
  scene=new T.Scene();
  shaders=[];
  geometry=[];
  faces=new Map();
  portraits={};
  practice={};
  setups=[];
  moved=[];
  constructor(world,info,bytes,wall,truck){
    this.world=world;
    this.paint=poseMaterial(world.cars.grid[95].all[0].material);
    this.surface=new T.ShaderMaterial({
      glslVersion:T.GLSL3,vertexShader:lotVert,fragmentShader:grade+lotFrag,
      uniforms:{...world.materials.frame,uWall:val(wall),uTruck:val(truck),uHeight:val(1000),uPrior:val(2350)},
      defines:{...world.materials.extra},
      side:T.DoubleSide
    });
    this.shaders.push(this.paint,this.surface);
    let j=0;
    for(const n of [95,86,43]){
      const rig=world.cars.grid[n];
      for(let i=0;i<3;i++){
        const shape=world.cars.expressions[j++];
        const weight=i===0?(n===95?.951:.792):n===86?.811:.309;
        const g=stillFace(shape,weight);
        this.geometry.push(g);this.faces.set(shape.geometry,g);
      }
      if(n===95)j++;
      const portrait=this.setup(origins[n],1090,352);
      portrait.add(actor(this,rig),actor(this,rig,true));
      const day=this.setup(origins[n],1210,352);
      const car=actor(this,rig);
      if(n===95)car.rotation.z=.183;
      day.add(car,this.makePart(n,info,bytes));
      this.portraits[n]=portrait;
      this.practice[n]=day;
    }
    const title=this.ceremony=this.setup(1138,1350,354);
    this.cup=this.makePart('cup',info,bytes);
    this.wave=this.makePart('rays',info,bytes);
    this.spray=special(this,info.spray,bytes,false);
    this.dust=special(this,info.dust,bytes,true);
    title.add(this.cup,this.wave,this.spray,this.dust);
    const geo=new T.SphereGeometry(1,20,12);
    const raw=geo.attributes.position.count;
    const light=new Float32Array(raw*4);
    for(let i=0;i<raw;i++)light.set([38.,26.,16.,7],i*4);
    geo.setAttribute('surface',new T.BufferAttribute(light,4));this.geometry.push(geo);
    this.pins=[];
    for(let [x,y,z] of [[-.413,-.361,3.244],[.127,-.361,.894],[.63,-.361,2.971],[-.174,-.361,.219],[.191,-2.41,1.21]]){
      const pin=new T.Mesh(geo,this.surface);pin.position.set(x,y,z);
      pin.onBeforeRender=useLast;pin.previous=new M();this.moved.push(pin);
      title.add(pin);this.pins.push(pin);
    }
  }
  setup(x,y,z){
    const obj=new T.Group();obj.position.set(x,y,z);obj.visible=false;
    this.scene.add(obj);this.setups.push(obj);return obj;
  }
  makePart(tag,info,bytes){
    const g=staticPart(info[tag],bytes);this.geometry.push(g);
    const m=new T.Mesh(g,this.surface);
    m.previous=new M();m.onBeforeRender=useLast;this.moved.push(m);return m;
  }
  at(f,prior,cut,renderer){
    const day=f>=2320&&f<2351;
    const choose=f<2320?this.portraits:f<2351?this.practice:null;
    const actor=this.world.race.shotAt(f)[3];
    const setup=choose?choose[actor]:this.ceremony;
    for(const item of this.setups)item.visible=item===setup;
    if(!cut)for(const m of this.moved)m.previous.copy(m.matrixWorld);
    if(!choose){
      const k=[2349,2352,2356,2362,2367,2367.49,2368];
      const wide=[.307,.641,1,1,1,1,.00001];
      this.cup.visible=f<2368;
      this.wave.visible=f<2368;
      this.spray.visible=f>2365;
      this.dust.visible=f>2366;
      setTransform(this.cup,f,k,[.611,.283,0,0,0,0,0],[.98,-.316,0,0,0,0,0],[.21,.193,.087,-.034,-.114,-.116,-.118],wide);
      this.wave.position.x=mix(-1.816,.414,clamp((f-2350)/18,0,1));
      this.wave.scale.setScalar(1-fade(f,2367,2368));
      for(let j=0;j<this.pins.length;j++){
        const p=this.pins[j];
        const hot=fade(f,2363+j,2366+j);
        const a=j===4?linear([2380,2385,2387,2388],[0,.47,1.1,2.776],f):(.031+.081*hot)*fade(f,2352,2356+j)*(1.-fade(f,2367+j,2369+j));
        p.visible=a>.00087;
        if(j===4)p.scale.set(.28*a,.074*a,.143*a);else p.scale.setScalar(a);
      }
    }
    this.scene.updateMatrixWorld();
    if(cut)for(const m of this.moved)m.previous.copy(m.matrixWorld);
    this.surface.uniforms.uPrior.value=cut?f:prior;
    this.surface.uniforms.uHeight.value=this.world.canvas.height;
    if(day)renderer.setClearColor(this.world.high?new T.Color().setRGB(.971,1.42,2.19):new T.Color().setRGB(.391,.476,.591),1);
    else renderer.setClearColor(0,1);
    return this.scene;
  }
  dispose(){
    for(const g of this.geometry)g.dispose();
    for(const m of this.shaders)m.dispose();
    this.scene.clear();
  }
}
function useLast(renderer,scene,camera,geometry,material){
  material.uniforms.uLastModel.value=this.previous;material.uniformsNeedUpdate=true;
}
