import * as T from 'three';
import {val} from './materials.js';
import {unzlibSync} from 'fflate';
import {take} from './race.js';
import print from './finish.frag';
const vert='out vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}';
const halo=[
'uniform sampler2D uMap;uniform vec2 stride;uniform float knee;in vec2 at;out vec4 result;',
'vec3 pixel(vec2 p){ vec3 col=texture(uMap,p).rgb;',
'#ifdef LOW_RANGE',
'col*=col/.163;',
'#endif',
'if(knee>.0){float peak=max(col.r,max(col.g,col.b));col*=smoothstep(.64,2.1,peak)*min(1.,15.6/max(.01,peak));}return col;}',
'void main(){ vec3 c=pixel(at)*.19648255;',
'vec2 p=1.41176471*stride; c+=(pixel(at+p)+pixel(at-p))*.29690696;',
'p=3.29411765*stride; c+=(pixel(at+p)+pixel(at-p))*.09447040;',
'p=5.17647059*stride; c+=(pixel(at+p)+pixel(at-p))*.01038136;',
'#ifdef LOW_RANGE',
'c=sqrt(max(vec3(.0),c)*.163);',
'#endif',
'result=vec4(c,1.);}'
].join('\n');
const resolve=[
'in vec2 at;uniform sampler2D uFrame;uniform vec2 inv;out vec4 result;',
'float light(vec3 c){return dot(c,vec3(.299,.587,.114));}',
'void main(){ vec3 center=texture(uFrame,at).rgb;',
'vec3 W=texture(uFrame,at-vec2(inv.x,0.)).rgb,E=texture(uFrame,at+vec2(inv.x,0.)).rgb;',
'vec3 N=texture(uFrame,at+vec2(0.,inv.y)).rgb,S=texture(uFrame,at-vec2(0.,inv.y)).rgb;',
'float m=light(center),n=light(N),s=light(S),w=light(W),e=light(E);',
'float hi=max(m,max(max(n,s),max(w,e))),lo=min(m,min(min(n,s),min(w,e)));',
'vec3 soft=.25*(N+S+W+E);',
'if(hi-lo<max(.029,hi*.133)){result=vec4(center+.077*(center-soft),1.);return;}',
'vec2 axis=vec2(n-s,w-e); axis/=max(.05,max(abs(axis.x),abs(axis.y)));',
'vec3 res=.5*(texture(uFrame,at+axis*inv*.642).rgb+texture(uFrame,at-axis*inv*.642).rgb);',
'float l=light(res);float mixin=smoothstep(.07,.46,abs(m-light(soft)));',
'if(l<lo||l>hi)res=soft;result=vec4(mix(mix(center,res,.53),soft,.228*mixin),1.);}'
].join('\n');
function material(fragmentShader,uniforms,defines={}){
  return new T.ShaderMaterial({glslVersion:T.GLSL3,vertexShader:vert,fragmentShader,defines,uniforms,toneMapped:false,depthTest:false,depthWrite:false});
}
export class Post{
  constructor(renderer,options){
    this.gpu=renderer;this.camera=new T.Camera();
    this.scene=new T.Scene();
    this.lite=options.lite;
    const quad=new T.BufferGeometry();
    quad.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    quad.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2));
    const defines=options.high?{}:{LOW_RANGE:1};
    this.blur=material(halo,{uMap:val(null),stride:val(new T.Vector2()),knee:val(0)},defines);
    const type=options.high?T.HalfFloatType:T.UnsignedByteType;
    const make=()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});
    this.sceneRT=new T.WebGLRenderTarget(1,1,{count:2,type,depthBuffer:true,depthTexture:null,samples:0});
    this.sceneRT.textures[0].name='Exposure';
    this.sceneRT.textures[1].name='Velocity';
    this.inner=[make(),make()];this.outer=[make(),make()];
    this.crisp=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
    this.rotors=new T.DataTexture(new Float32Array(12*192),3,192,T.RGBAFormat,T.FloatType);
    this.rotors.needsUpdate=true;
    this.finish=material(print,{
      uRotors:val(this.rotors),uGate:val(new T.Vector4(1,1,0,0)),
      uColor:val(this.sceneRT.textures[0]),uVelocity:val(this.sceneRT.textures[1]),
      uHalation:val(this.inner[1].texture),uHalo:val(this.outer[1].texture),
      uTime:val(0),uScreen:val(new T.Vector4()),uExposure:val(.794),uStock:val(null),uBloom:val(.173),
      uSaturation:val(1.015),uSteps:val(this.lite?8:17)
    },defines);
    this.resolve=material(resolve,{uFrame:val(this.crisp.texture),inv:val(new T.Vector2())});
    this.plane=new T.Mesh(quad,this.finish);
    this.plane.frustumCulled=false;
    this.scene.add(this.plane);
    this.samples=0;
    this.high=options.high;
  }
  async look(){
    const raw=await take('grade');
    const lut=new T.Data3DTexture(unzlibSync(raw.bytes),48,48,48);
    lut.format=T.RGBAFormat;lut.type=T.UnsignedByteType;lut.minFilter=lut.magFilter=T.LinearFilter;
    lut.needsUpdate=true;
    this.finish.uniforms.uStock.value=lut;
  }
  set(w,h,aa=0){
    if(w===this.width&&h===this.height&&aa===this.samples)return;
    this.width=w;this.height=h;
    if(this.samples!==aa){this.sceneRT.dispose();this.sceneRT.samples=this.samples=aa;}
    this.sceneRT.setSize(w,h);
    this.crisp.setSize(w,h);
    const k=1/(this.lite?5:3);
    this.inner.forEach(t=>t.setSize(Math.max(2,Math.ceil(w*k)),Math.max(2,Math.ceil(h*k))));
    this.outer.forEach(t=>t.setSize(Math.max(2,Math.ceil(w*k*.3125)),Math.max(2,Math.ceil(h*k*.3125))));
    this.resolve.uniforms.inv.value.set(1/w,1/h);
    this.finish.uniforms.uScreen.value.set(1/w,1/h,w,h);
  }
  pass(m,target){
    this.plane.material=m;
    this.gpu.setRenderTarget(target);
    this.gpu.render(this.scene,this.camera);
  }
  halate(src,target,x,knee){
    const a=this.blur.uniforms;
    a.uMap.value=src.texture;
    a.knee.value=knee;
    a.stride.value.set(x?1./target.width:0,x?0:1./target.height);
    this.pass(this.blur,target);
  }
  present(time,moving,steps=17){
    const u=this.finish.uniforms;
    u.uTime.value=time;u.uSteps.value=moving?steps:0;
    this.halate(this.sceneRT,this.inner[0],true,1);
    this.halate(this.inner[0],this.inner[1],false,0);
    this.halate(this.inner[1],this.outer[0],true,0);
    this.halate(this.outer[0],this.outer[1],false,0);
    const edge=this.samples<2;
    this.pass(this.finish,edge?this.crisp:null);
    if(edge)this.pass(this.resolve,null);
  }
  dispose(){
    this.rotors.dispose();this.finish.uniforms.uStock.value?.dispose();
    this.plane.geometry.dispose();
    for(const res of [this.sceneRT,this.crisp,...this.inner,...this.outer,this.blur,this.resolve,this.finish])res.dispose();
  }
}
