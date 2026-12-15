import {headAt} from './blender.js';
import {Backlot} from './backlot.js';
import {Effects} from './effects.js';
import * as T from 'three';
import {TAU,mod,fade,clamp,mix,V,Q,M,toFrame,sleepFrame,more,take,readMisc} from './race.js';
import {Cars} from './objects.js';
import {Lenses} from './lenses.js';
import {Materials,Contact} from './materials.js';
import {Terrace} from './terrace.js';
import {Post} from './post.js';

export class World{
  constructor(canvas,race,options={}){
    this.canvas=canvas;this.race=race;
    this.trackOnly=!!options.trackOnly;
    const lite=this.lite=options.lite??(matchMedia('(pointer:coarse)').matches||navigator.deviceMemory&&navigator.deviceMemory<6||false);
    const renderer=this.gpu=new T.WebGLRenderer({
      canvas,alpha:false,antialias:false,depth:true,stencil:false,powerPreference:'high-performance',
      preserveDrawingBuffer:options.keep||false,failIfMajorPerformanceCaveat:false
    });
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.autoClear=false;
    renderer.info.autoReset=false;
    renderer.setClearColor(0x090c15,1);
    this.high=options.high??(renderer.extensions.has('EXT_color_buffer_float')&&!lite);
    this.detail=options.detail??(lite?.83:1);
    this.aa=options.aa??0;
    this.maxDPR=lite?1.5:2;
    this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(45,2.38,.051,2120);
    this.camera.up.set(0,0,1);
    this.cars=new Cars(race);
    this.scene.add(this.cars.root);
    this.materials=new Materials(race,lite,this.high,renderer);
    this.post=new Post(renderer,{lite,high:this.high});
    this.lenses=new Lenses(race,this.cars);
    this.shadows=new Contact(this.cars,this.materials,lite);
    this.oldVP=new M();
    this.studio=null;
    this.effects=null;
    this.valid=false;
    this.frame=-2;
    this.initSize=[0,0,0];
    this.rested=false;
    this.detailSoft=1;
    this.userLimit=options.pixels;
    this.slow=0;
  }
  async load(progress=()=>{}){
    const step=async x=>{progress(x);await more();};
    const m=this.materials;
    await step(.04);
    await m.shared();
    await step(.145);
    const context=this.gpu;
    for(const [group,num] of [['hero',.338],['pack',.54],['grounds',.813]]){
      const materials=await m.paint(group,this.shadows.rt.texture);
      await this.cars.unpack(group,materials);
      context.initTexture(m.textures[group+'-ink']);
      await step(num);
    }
    const {info,block}=await take('misc');
    const entries=readMisc(info,block);
    this.extra=entries;this.shadows.extra=entries;
    await this.createSet(entries);
    await step(.929);
    if(!this.trackOnly)this.backlot=await Backlot.create(this);
    await step(.977);
    this.cars.at(31.3);
    this.valid=true;
    progress(1);
    return this;
  }
  async createSet(entries){this.studio=await Terrace.build(this,entries);this.effects=new Effects(this,entries);await this.post.look();}
  reset(){
    this.frame=-1;
    this.shadows.reset();
  }
  resize(width,height,dpr=window.devicePixelRatio||1,force=false){
    if(width<=0||height<=0)return;
    const [w,h,k]=this.initSize;
    if(!force&&Math.abs(w-width)<2&&Math.abs(h-height)<2&&k===dpr)return;
    this.initSize=[width,height,dpr];
    const total=this.userLimit??(this.lite?1013760:2640000);
    const ratio=Math.min(Math.sqrt(total/(width*height)),this.maxDPR,dpr)*this.detail*this.detailSoft;
    this.gpu.setPixelRatio(ratio);
    this.gpu.setSize(width,height,false);
    this.post.set(this.canvas.width,this.canvas.height,this.aa);
    this.aspect=width/height;
    this.reset();
  }
  render(time,state){
    if(!this.valid||!this.aspect)return;
    const f=toFrame(time);
    const {gpu,scene,camera,cars,lenses,materials}=this;
    const label=state.view+state.driver;
    const leap=Math.abs(f-this.frame),cutNow=state.rig?headAt(state.rig,f):(state.view==='director'||state.view==='lens')?this.race.shotAt(Math.floor(f))[0]:0;
    const discontinuity=this.frame<1||this.label!==label||leap>4.27||(f>=4063)!==(this.frame>=4063)||cutNow!==this.cutNow;
    let moving=state.playing&&!discontinuity&&leap>0&&!state.reduced;
    if(this.frame>0&&!discontinuity)cars.save();
    if(discontinuity)this.shadows.reset();
    gpu.info.reset();
    cars.at(f);
    this.center=lenses.solve(camera,f,{...state,aspect:state.gate||this.aspect});
    const onSet=lenses.onSet;
    if(!onSet)cars.cull(camera,this.lite);
    if(discontinuity){
      cars.save();
      this.oldVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    }
    materials.update(time,f);
    if(!onSet){
      this.effects?.at(time,f,camera);
      this.studio?.at(time,f,camera);
    }
    materials.frame.uPreviousVP.value.copy(this.oldVP);
    const optics=lenses.glass;
    const speed=state.view==='lens'||state.view==='director'?optics.speed:state.shutter??.405;
    materials.frame.uShutter.value=moving?clamp(speed/Math.max(leap,.068),.032,3.51):0;
    cars.expose(moving);
    if(moving&&!onSet)cars.roll(camera,this.post,materials.frame.uShutter.value);
    this.post.finish.uniforms.uExposure.value=(onSet?.88:1.304)*2**optics.comp;
    if(!onSet)this.shadows.draw(gpu,this.center,camera);
    const post=this.post;
    // A close follow camera catches more of the light from the sparks.
    const kick=materials.frame.uHeatL.value.w+materials.frame.uHeatR.value.w;
    post.finish.uniforms.uBloom.value=.172+.043*kick;
    gpu.setRenderTarget(post.sceneRT);
    let current=scene;
    if(onSet)current=this.backlot.at(f,this.frame,discontinuity,gpu);
    else gpu.setClearColor(this.high?0x0c0e1a:0x363e51,this.high?1:0);
    gpu.clear(true,true,false);
    gpu.render(current,camera);
    post.present(time,moving,this.lite?8:this.detailSoft<.852?11:19);
    this.frame=f;this.label=label;this.cutNow=cutNow;
    this.oldVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  }
  stats(){
    const gpu=this.gpu;
    return {...gpu.info.render,...gpu.info.memory,programs:gpu.info.programs.length,
      buffer:[this.canvas.width,this.canvas.height],gpu:gpu.getContext().getError(),time:(this.frame-1)/24};
  }
  dispose(){
    this.valid=false;
    this.scene.clear();
    this.backlot?.dispose();this.studio?.dispose();this.effects?.dispose();
    this.post.dispose();this.shadows.dispose();this.cars.release();this.materials.dispose();
    this.gpu.dispose();this.gpu.forceContextLoss();
  }
}
