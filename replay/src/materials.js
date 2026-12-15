import * as T from 'three';
import paintVertex from './paint.vert';
import paintFragment from './paint.frag';
import film from './film.glsl';
import {V,Q,M,clamp,mix,fade,take,imageData,chapterAt} from './race.js';

export const val=x=>({value:x});
export const vsHeader=()=>film;
const press=[[15.7,16.64,17.96,18.41,19.66,20.572,21.142,21.537],[15.4,16.185,17.224,18.687,19.248,20.11,21.414,22.301]];
function flash(n,t){
  if(t<15||t>22.449)return 0;
  for(let cue of press[n]){
    const d=t-cue;
    if(d>-.045&&d<.077)return d<0?1+d/.045:1-d/.077;
  }
  return 0;
}
const score=[[0,0],[38,1],[67.8,0],[126.8,2],[163.75,3],[192.906,4],[245.41,0]];
const flags=[[0,0],[29.073,1],[31.652,2],[136.2,1],[169.25,2],[245.33,0]];
export class Materials{
  textures={};
  mats=[];
  constructor(race,lite,high,renderer){
    this.lite=lite;this.race=race;
    this.extra=high?{}:{LOW_RANGE:1};
    this.aniso=Math.min(lite?2:8,renderer.capabilities.getMaxAnisotropy());
    this.frame={
      uPreviousVP:val(new M()),
      uAir:val(new T.Vector4(.137,.156,.227,.000793)),
      uCurrent:val(0),
      uHeatL:val(new T.Vector4(0,0,0,0)),uHeatR:val(new T.Vector4(0,0,0,0)),
      uShutter:val(0),
      uBoard:val(new T.Vector4()),
      uFlash:val(new T.Vector2()),
      uDoor:val(new T.Vector4()),
      uLastModel:val(new M()),uWheelTag:val(0),
      uPupil:val(new T.Vector2()),
      uRect:val(new T.Vector4())
    };
  }
  async tex(name,mode='atlas',lite=false){
    const key=name+(lite?'-lite':'');
    const source=await imageData(key);
    const t=new T.Texture(source);
    if(mode==='atlas'||mode==='feed')t.colorSpace=T.SRGBColorSpace;
    if(mode==='dome')t.wrapS=T.RepeatWrapping;
    if(mode==='road')t.wrapS=t.wrapT=T.RepeatWrapping;
    if(mode==='feed'){t.generateMipmaps=false;t.minFilter=T.LinearFilter;}
    if(mode==='atlas'||mode==='road')t.anisotropy=this.aniso;
    t.name=name;
    t.needsUpdate=true;
    this.textures[name]=t;
    return t;
  }
  async shared(){
    const inView=Object.entries({uStraight:'straight',uApex:'apex',uInside:'inside',uAsphalt:'surface',uRubber:'rubber',uFeed:'feed'});
    await Promise.all(inView.map(async([key,id],i)=>{
      const t=await this.tex(id,i<=2?'dome':i===5?'feed':'road');
      this.frame[key]=val(t);
    }));
  }
  async paint(group,ao){
    const car=group!=='grounds';
    const [tex,{lut}]=await Promise.all([this.tex(group+'-ink','atlas',this.lite),take(group+'-stock')]);
    const lookup=new T.DataTexture(new Float32Array(lut.buffer),4,1024,T.RGBAFormat,T.FloatType);
    lookup.name=group+' • Paint index';
    lookup.needsUpdate=true;this.textures[group+'-table']=lookup;
    const mat=(type,options={},parts={})=>{
      const m=new T.ShaderMaterial({
        glslVersion:T.GLSL3,defines:{...this.extra,...options},
        uniforms:{...this.frame,uTrackAO:val(ao),uAtlas:val(tex),uSize:val(tex.image.width),uMaterials:val(lookup)},
        vertexShader:paintVertex,fragmentShader:film+paintFragment,
        side:T.DoubleSide,...parts
      });
      m.forceSinglePass=true;
      m.name=group+' • '+type;
      m.userData.motion=!!options.DYNAMIC;
      this.mats.push(m);
      return m;
    };
    if(car)return {
      baseMat:mat('racer',{CAR:1,DYNAMIC:1}),
      flex:mat('tread strips',{CAR:1,DYNAMIC:1,FLEX:1},{transparent:true,depthWrite:false})
    };
    const road=mat('turf and paint',{ROAD:1});
    return {
      baseMat:mat('raceway'),
      bank:mat('banking',{ROAD:1,BLACKTOP:1}),
      patch:mat('lane',{ROAD:1},{polygonOffset:true,polygonOffsetFactor:-.35,polygonOffsetUnits:-1}),
      apron:road,base:road,
      mesh:mat('net',{}, {transparent:true,depthWrite:false}),
      motor:mat('equipment',{DYNAMIC:1}),trailer:mat('trailer',{TRAILER:1})
    };
  }
  update(time,f){
    const a=this.frame;
    a.uCurrent.value=time;
    a.uBoard.value.set(this.race.feedAt(f),this.race.lapAt(time),chapterAt(score,time)[1],chapterAt(flags,time)[1]);
    a.uFlash.value.set(flash(0,time),flash(1,time));
    a.uDoor.value.set(1.-fade(time,23,25),fade(time,10.77,14.58),0,0);
  }
  dispose(){for(let m of this.mats)m.dispose();Object.values(this.textures).forEach(t=>t.dispose());}
}
// The footprint map is redrawn from the current poses on the bank. Its scale
// expands with the boom. Underbody and wheel shadows project separately.
export class Contact{
  constructor(cars,library,lite){
    this.cars=cars;this.lib=library;
    this.scene=new T.Scene();
    this.camera=new T.Camera();
    this.prev=new T.Color();
    const size=lite?768:1536;
    this.rt=new T.WebGLRenderTarget(size,size,{depthBuffer:false,format:T.RedFormat,type:T.UnsignedByteType,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
    const geom=new T.InstancedBufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
    geom.setIndex([0,1,2,0,2,3]);
    for(let k of ['foot','sway'])geom.setAttribute(k,new T.InstancedBufferAttribute(new Float32Array((cars.all.length*5+935)*4),4).setUsage(T.DynamicDrawUsage));
    this.geom=geom;
    const mat=new T.ShaderMaterial({
      vertexShader:'attribute vec4 foot; attribute vec4 sway; varying vec3 v; uniform vec4 rect; void main(){ vec2 p=sway.xy*position.x; p+=vec2(-sway.y,sway.x)*sway.z*position.y; gl_Position=vec4(((foot.xy-rect.xy)+p)*rect.zw*2.,0.,1.); v=vec3(position.xy,foot.z); }',
      fragmentShader:'varying vec3 v; void main(){ vec2 q=abs(v.xy); float d=length(q*q); float opacity=v.z*(1.-smoothstep(.25,1.,d))*(1.-.27*d); gl_FragColor=vec4(opacity,0.,0.,opacity); }',
      uniforms:{rect:library.frame.uRect},
      depthTest:false,depthWrite:false,transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcColorFactor
    });
    this.map=new T.Mesh(geom,mat);
    this.map.frustumCulled=false;
    this.scene.add(this.map);
    this.tire=new V();this.point=new V();this.forward=new V();
  }
  draw(renderer,target,camera){
    const half=clamp(43+camera.position.distanceTo(target)*1.82,52,438);
    const r=this.lib.frame.uRect.value;
    r.set(target.x,target.y,.5/half,.5/half);
    let id=0;
    const {foot,sway}=this.geom.attributes;
    const stamp=(x,y,weight,angle,l,w)=>{
      foot.setXYZW(id,x,y,weight,0);
      sway.setXYZW(id,Math.cos(angle)*l,Math.sin(angle)*l,w/l,0);
      id++;
    };
    for(const car of this.cars.all){
      if(car.path.scale.x<.00091)continue;
      const p=car.path.position;
      if(Math.abs(p.x-target.x)>half+6||Math.abs(p.y-target.y)>half+6)continue;
      const e=car.path.matrixWorld.elements;
      const rot=Math.atan2(e[1],e[0]);
      const {z,idx,up}=this.cars.race.deck(p.x,p.y,car.hint||0,car.hint==null?512:60);
      car.hint=idx;
      let h=p.z-z;
      if(h>1.25||h<-.4){car.hint=null;h=Math.max(0,p.z-this.cars.race.deck(p.x,p.y).z);}
      const lift=clamp(h,0,4);
      let weight=.93*(1.-fade(lift,.05,2.98))+.067;
      stamp(p.x,p.y,weight,rot,car.desc.length*.754+lift*.371,(1.76+lift*.341)*up.z);
      for(const tire of car.tyres){
        const hub=this.tire.setFromMatrixPosition(tire.matrixWorld);
        const x=hub.x-up.x*car.desc.r,y=hub.y-up.y*car.desc.r;
        const deck=this.cars.race.deck(x,y,car.hint||0,car.hint==null?512:5);
        const gap=hub.z-car.desc.r*up.z-deck.z;
        const alpha=.911*(1.-fade(gap,.019,.553));
        if(alpha>.02)stamp(x,y,alpha,rot,.518+Math.max(gap,0)*.3,.38+Math.max(gap,0)*.36);
      }
    }
    if(this.extra){
      const rv=this.extra.rvs;
      for(let j=0;j<rv.count;j++){
        let i=j*10,b=rv.block;
        if(Math.abs(b[i]-target.x)>half+7||Math.abs(b[i+1]-target.y)>half+7)continue;
        stamp(b[i],b[i+1],.673,b[i+5]+Math.PI*.5,5.44*b[i+7],2.111*b[i+6]);
      }
    }
    for(let i of [5,7,9,11,14,16,18,20,23,25,27,29,32,33]){
      const o=this.cars.nodes.grounds[i];
      if(o.scale.x<.001)continue;
      const t=o.matrixWorld.elements;
      const z=i>30?2.208:1.09;
      stamp(t[12],t[13],.833,Math.atan2(t[1],t[0]),z,z*.739);
    }
    stamp(-147.31,-94.51,.851,0,10.21,2.83);
    for(let i=0;i<21;i++)stamp(-133.5+13.5*i,-80.01,.751,Math.PI*.5,6.825,9.442);
    this.geom.instanceCount=id;
    foot.needsUpdate=sway.needsUpdate=true;
    renderer.setRenderTarget(this.rt);
    const alpha=renderer.getClearAlpha();
    renderer.getClearColor(this.prev);renderer.setClearColor(0x000000,0);
    renderer.clear();renderer.render(this.scene,this.camera);
    renderer.setClearColor(this.prev,alpha);
  }
  reset(){for(const car of this.cars.all)car.hint=null;}
  dispose(){this.geom.dispose();this.map.material.dispose();this.rt.dispose();}
}
