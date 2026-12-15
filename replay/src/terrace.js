import * as T from 'three';
import {unzlibSync} from 'fflate';
import {V,M,Q,take} from './race.js';
import {val} from './materials.js';
import film from './film.glsl';

const shell=[
'in vec3 seatColor;',
'uniform mat4 uPreviousVP;',
'out vec3 tone;out vec4 now;out vec4 old;',
'void main(){',
' vec4 p=instanceMatrix*vec4(position,1.);',
' now=projectionMatrix*(viewMatrix*p); old=uPreviousVP*p;',
' gl_Position=now;vec3 n=normalize(mat3(instanceMatrix)*normal);',
' vec3 view=normalize(cameraPosition-p.xyz);n=dot(n,view)<0.?-n:n;',
' float wave=fract(sin(dot(instanceMatrix[3].xy,vec2(.5984,.7541)))*742.25);',
' float k=mix(.47,1.183,.5+n.z*.5)*mix(.694,1.146,wave);',
' float base=clamp(position.z*.782,.49,1.);',
' vec3 fade=vec3(.885,.929,1.062);',
'#ifdef CROWD',
' k*=1.108*base;',
' fade=mix(vec3(.844,.88,1.084),vec3(1.,.953,.907),wave);',
' float f=mod(floor(p.z*.51),9.);k*=mix(.78,1.,smoothstep(0.,1.7,f));',
' float bright=pow(clamp(dot(n,normalize(view+vec3(.1,-.13,.93))),0.,1.),11.)*.086;',
' tone=seatColor*seatColor*k*fade+bright+vec3(.005,.006,.011);',
'#else',
' tone=seatColor*seatColor*k*fade+vec3(.007,.008,.011);',
'#endif',
'}'].join('\n');
const frag=film+'\nin vec3 tone;in vec4 now;in vec4 old;void main(){negative(throughAir(tone,now.w),speedOf(now,old),now.w,1.);}\n';
function shape(key,info,data,mat,count){
  let [off,n,sz,scale]=info[key];
  const g=new T.BufferGeometry();
  function read(type,l){
    const size=l*type.BYTES_PER_ELEMENT;
    const q=new type(data.buffer,data.byteOffset+off,l);
    off+=size;return q;
  }
  let ps=read(Int16Array,n*3);
  g.setAttribute('position',new T.BufferAttribute(Float32Array.from(ps,x=>x*scale/32767),3));
  g.setAttribute('normal',new T.BufferAttribute(read(Int8Array,3*n),3,true));
  g.setAttribute('seatColor',new T.BufferAttribute(read(Uint8Array,n*3),3,true));
  g.setIndex(new T.BufferAttribute(read(Uint16Array,sz),1));
  const mesh=new T.InstancedMesh(g,mat,count);
  mesh.count=0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled=false;
  mesh.name=key;
  return mesh;
}
class Areas{
  library=[];points=[];
  constructor(group,mat,info,data,high,low,instances,radius,lod){
    const p=new V(),s=new V(),q=new Q(),e=new T.Euler();
    const bins=new Map();
    this.radius=radius;
    for(let j=0;j<instances.count;j++){
      const row=instances.row(j),k=row[9];
      if(!bins.has(k))bins.set(k,[]);
      const loc=new M().compose(p.fromArray(row),q.setFromEuler(e.set(row[3],row[4],row[5],'ZYX')),s.fromArray(row,6));
      bins.get(k).push({xf:loc,center:p.clone()});
    }
    for(const [k,points] of bins){
      const near=shape(high+'/'+k,info,data,mat,points.length);
      group.add(near);this.library.push(near);
      let far=null;
      if(low){
        far=shape(low+'/'+k,info,data,mat,points.length);
        group.add(far);this.library.push(far);
      }
      for(const point of points){point.near=near;point.far=far;this.points.push(point);}
    }
    this.lod=lod;
  }
  clip(frustum,camera,sphere){
    for(let mesh of this.library)mesh.count=0;
    const near=this.lod*this.lod;
    sphere.radius=this.radius;
    for(let j=0;j<this.points.length;j++){
      let point=this.points[j];
      sphere.center=point.center;
      if(!frustum.intersectsSphere(sphere))continue;
      const item=point.far&&point.center.distanceToSquared(camera.position)>near?point.far:point.near;
      item.setMatrixAt(item.count++,point.xf);
    }
    for(let mesh of this.library){
      mesh.visible=mesh.count>0;
      if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  free(){
    for(const mesh of this.library){
      mesh.geometry.dispose();mesh.dispose();
    }
  }
}
export class Terrace{
  root=new T.Group();
  groups=[];
  mats=[];
  frustum=new T.Frustum();
  vp=new M();
  sphere=new T.Sphere();
  static async build(world,points){
    const {info,block}=await take('stands');
    return new Terrace(world,points,info,unzlibSync(block));
  }
  constructor(world,points,info,data){
    const lite=world.lite;
    const make=(isStand)=>{
      const m=new T.ShaderMaterial({
        vertexShader:shell,fragmentShader:frag,glslVersion:T.GLSL3,
        defines:{...world.materials.extra,...(isStand?{CROWD:1}:{})},
        uniforms:world.materials.frame,side:T.DoubleSide
      });
      this.mats.push(m);
      return m;
    };
    const camp=make(false);
    this.groups.push(
      new Areas(this.root,make(true),info,data,'fans','far',points.fans,6.73,lite?26:68),
      new Areas(this.root,camp,info,data,'rvs','coach',points.rvs,11.43,lite?41:98),
      new Areas(this.root,camp,info,data,'lights',null,points.outside,24.61,0)
    );
    world.scene.add(this.root);
  }
  at(time,f,camera){
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(let g of this.groups)g.clip(this.frustum,camera,this.sphere);
  }
  dispose(){
    for(let g of this.groups)g.free();
    for(let m of this.mats)m.dispose();
    this.root.clear();
  }
}
