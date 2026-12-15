in vec3 world;
in vec3 norm;
in vec2 texcoord;
in vec4 now;
in vec4 old;
in float occ;
flat in vec4 pigment;
flat in vec4 pbr;
flat in vec4 decal;
flat in vec4 controls;
uniform sampler2D uAtlas;
uniform vec2 uPupil;
uniform float uWheelTag;
#ifdef FLEX
  in float coverage;
#endif
uniform vec4 uBoard;
uniform vec2 uFlash;
uniform vec4 uDoor;
uniform float uSize;
uniform float uCurrent;
uniform vec4 uHeatL;
uniform vec4 uHeatR;
float pickup(vec4 lamp,vec3 p,vec3 normal){
  vec3 r=lamp.xyz-p;
  float dist=dot(r,r);
  float side=clamp(.28+dot(normal,r)*inversesqrt(max(.0001,dist)),.075,1.);
  return lamp.w*side*(1.-smoothstep(.5,3.2,dist))/(.134+dist);
}
#ifdef CAR
  flat in vec3 driverLeft;
  flat in vec4 studio;
  flat in vec3 origin;
  uniform sampler2D uStraight;
  uniform sampler2D uApex;
  uniform sampler2D uInside;
#else
  uniform sampler2D uRubber;
  uniform sampler2D uAsphalt;
  uniform sampler2D uFeed;
  uniform sampler2D uTrackAO;
  uniform vec4 uRect;
#endif
const float TAU=6.28318531;
float sat(float f){return clamp(f,0.,1.);}
float sq(float v){return v*v;}
float fifth(float v){return sq(sq(v))*v;}
vec4 printInk(vec2 uv,vec2 dx,vec2 dy){
  vec2 ax=dx*decal.zw,ay=dy*decal.zw;
  // Guard the UV island at the footprint of a mip texel, even at low angles.
  float thick=max(length(ax),length(ay));
  float safe=4.7/uSize;
  float stretch=min(1.,safe/max(1.e-6,thick));
  return textureGrad(uAtlas,decal.xy+uv*decal.zw,ax*stretch,ay*stretch);
}
float squareGate(vec2 uv){
  return step(0.,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
}
#ifdef CAR
// SOUNDSTAGE
vec3 probe(vec3 r,float m,float rough,float dark){
  vec3 ro=vec3(dot(r.xy,studio.xy),dot(r.xy,vec2(-studio.y,studio.x)),r.z);
  vec2 uv=vec2(.5-atan(ro.y,ro.x)/TAU,.5+asin(clamp(ro.z,-1.,1.))/3.14159265);
  float lod=clamp(rough*rough*15.-.28,.0,6.71);
  float shift=sin(studio.w*.047+ro.x*.31);
  uv.y+=.0027*shift;
  // The individual photosites along the rail move as a function of distance.
  uv.x+=shift*.0023+studio.z*.011;
  vec3 a=textureLod(uStraight,uv,lod).rgb;
  vec3 b=textureLod(uApex,uv,lod).rgb;
  vec3 sky=mix(a,b,studio.z);
  if(dark>.001)sky=mix(sky,textureLod(uInside,uv,lod*.89).rgb,dark);
  vec3 radiance=.5*(exp2(pow(sky,vec3(1.55))*10.5)-1.);
  return min(radiance,vec3(10.8));
}
float stripes(vec3 r,float az,float softness,float raised){
  float h=r.z-(raised+.034*sin(az*1.49));
  float edge=abs(fract(az)-.5);
  float gate=1.-smoothstep(.28,.493+softness*.4,edge);
  float d=h/(.012+softness);
  return gate*exp(-d*d);
}
vec3 garageLight(vec3 p,vec3 n,vec3 ray,vec3 eye,vec3 base,float metal,float coat,float rough,float spec,float distance,float enclosed,int mat){
  float ndv=sat(dot(n,eye));
  float wallSide=dot(n.xy,vec2(studio.y,-studio.x));
  float top=sat(.39+.61*n.z);
  float lx=dot(world.xy-origin.xy,studio.xy);
  float band=sin(studio.w*.235+lx*.238);
  vec3 tinted=vec3(.855,.913,1.)*(.478+.755*top+.058*wallSide);
  tinted+=vec3(.063,.043,.036)*(1.-top);
  vec3 f0=mix(vec3(.08*spec),base,metal);
  float fr=fifth(1.-ndv);
  vec3 fresnel=f0+(max(vec3(1.-rough),f0)-f0)*fr;
  vec3 zenith=vec3(.88,.94,1.);
  float hit=clamp((uFlash.x+uFlash.y)*.85,0.,1.);
  // Broad skylight, plus local fill through Mack's open end.
  float rack=.193+.134*max(0.,n.z)+.174*sat(n.x)*uDoor.y;
  vec3 inside=vec3(.886,.894,1.039)*rack+.075*vec3(1.3,.271,.268);
  inside+=vec3(.737,.843,1.)*.42*max(0.,n.x)*uDoor.y;
  vec3 key=mix(tinted*(1.+.037*band),inside,enclosed);
  key+=hit*zenith*max(0.,dot(n,normalize(vec3(.77,.48*(uFlash.y-uFlash.x),.6))));
  vec3 diffuse=base*key*(1.-metal*.91);
  vec3 radiance=probe(ray,metal,mix(rough,.198,coat*.68),enclosed);
  vec3 gloss=radiance*fresnel*(.45+.641*coat);
  gloss+=radiance*coat*(.013+.411*fr);
  // Softboxes extend around the exterior and interior light rails, each having
  // finite angular height. Peaks stretch over sharp edges instead of aliasing.
  float az=atan(dot(ray.xy,studio.xy),-dot(ray.xy,vec2(-studio.y,studio.x)));
  float roughSq=rough*rough;
  float width=.67*roughSq;
  float tfl=studio.w*.03821+az*9.867;
  float side=smoothstep(-.1,.414,dot(ray.xy,vec2(studio.y,-studio.x)));
  float soft=width+min(.131,.00065*distance);
  float tube=stripes(ray,tfl,soft,.564+studio.z*.057)*side*1.225;
  tube+=.64*stripes(ray,studio.w*.0263-az*8.233,soft,.239)*(1.-side);
  vec3 panelColor=mix(vec3(.793,.884,1.),vec3(1.,.943,.863),.5+.5*sin(floor(tfl)*2.63));
  float comb=.78+.22*sin(tfl*53.41);
  float contour=exp(-sq((ray.z-.099)/(.024+width)))*(.34+.4*abs(ray.x));
  float show=pow(max(0.,1.-rough),3.3);
  float outer=(tube*comb*26.91+contour*1.86)*show*(1.-enclosed);
  // Soft strips in the enclosed trailer survive the transition into track light.
  float lamp=exp(-sq((abs(ray.y)-.868)/(.011+width)))*sat(ray.z*3.)*enclosed;
  float rim=3.37*lamp+outer;
  vec3 specular=gloss+panelColor*(fresnel+.040*coat)*rim;
  float enamel=mat==2||mat==3?.21:1.;
  float relativeHeight=(p.z-origin.z)*.805+dot(p.xy-origin.xy,vec2(-studio.y,studio.x))*(.077+studio.z*.258)+.123;
  float seal=smoothstep(.094,.76,relativeHeight);
  float ao=max(.055,mix(1.,occ,.993));
  // The bank reflects a substantial amount of light under an airborne car.
  float lift=1.-smoothstep(.13,.92,top);
  ao*=mix(.432,1.,seal);
  ao=mix(ao,max(ao,.62),(.51-.44*rough)*lift);
  if(mat==2||mat==3)ao=1.;
  if(rough>.525)ao=mix(ao,.751,.26);
  if(metal>.42&&relativeHeight<.461)ao*=.8;
  if(metal>.4)ao=mix(ao,1.,.246);
  return diffuse*ao+specular*enamel*mix(.14,1.,ao)*mix(.65,1.,sat(n.z+.9));
}
#else
vec3 aggregate(vec3 n,vec2 uv,vec2 ax,vec2 ay){
  vec3 dx=dFdx(world),dy=dFdy(world);
  vec3 B=cross(dy,n),A=cross(n,dx);
  vec3 t=B*ax.x+A*ay.x,b=B*ax.y+A*ay.y;
  float scale=inversesqrt(max(1.e-20,max(dot(t,t),dot(b,b))));
  vec3 dents=textureGrad(uAsphalt,uv*1.74,ax*1.74,ay*1.74).rgb*2.-1.;
  vec3 err=(t*dents.x+b*dents.y)*scale;
  return normalize(n+err*.352);
}
float imprint(){
  vec2 pos=(world.xy-uRect.xy)*uRect.zw+.5;
  return 1.-squareGate(pos)*texture(uTrackAO,pos).r;
}
#endif
void main(){
  vec2 uv=texcoord;
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  int mat=int(pbr.w+.5);
  vec3 base=pigment.rgb;
  vec3 inc=cameraPosition-world;
  float distance=max(.0001,length(inc));
  vec3 eye=inc/distance;
  vec3 n=normalize(norm);
  if(dot(n,eye)<0.)n=-n;
  float rough=pigment.a,metal=pbr.x,coat=pbr.y,emit=pbr.z;
  float spec=controls.x,detail=controls.y;
  float alpha=1.;
  #ifdef CAR
    if(mat==2){
      uv+=uPupil;
      uv.x+=(uv.y*.158-.079)*dot(driverLeft,eye);
    }
    if(mat!=0&&mat!=17){
      vec4 ink=printInk(clamp(uv,0.,1.),dx,dy);
      if(mat==4)base=mix(base,ink.rgb,squareGate(uv)*ink.a);
      else base=ink.rgb;
    }
    vec3 refl=reflect(-eye,n);
    float interior=(1.-smoothstep(-.86,1.51,world.x+140.058))*(1.-smoothstep(1.82,2.12,abs(world.y+94.506)))*uDoor.x;
    #ifdef STUDIO
      vec3 c=soundStage(world,n,refl,eye,base,metal,coat,rough,spec,mat);
    #else
      vec3 c=garageLight(world,n,refl,eye,base,metal,coat,rough,spec,distance,interior,mat);
    #endif
    c+=base*emit*(1.-.92*interior);
    c*=vec3(1.05,.99,.99);
  #else
    if(mat==9){
      uv.x=(mod(floor(uBoard.y/pow(10.,detail)),10.)+.007+uv.x*.986)*.1;
      dx.x*=.1;dy.x*=.1;
    }
    if(mat==10){uv.x=(uBoard.z+.001+uv.x*.998)*.2;dx.x*=.2;dy.x*=.2;}
    if(mat==11){
      vec2 tile=vec2(mod(uBoard.x,40.),36.-floor(uBoard.x/40.));
      base=textureLod(uFeed,(tile+.014+.972*uv)/vec2(40.,37.),0.).rgb;
    }else if(mat==13)emit=abs(uBoard.w-detail)<.1?14.11:.054;
    else if(mat==14)emit=.289+(detail>.5?uFlash.y:uFlash.x)*384.;
    else if(mat!=0&&mat!=12&&mat!=17){
      bool isTile=mat==6||mat==7||mat==8;
      vec4 ink=printInk(isTile?fract(uv):clamp(uv,0.,1.),dx,dy);
      if(mat==5||mat==16){
        if(ink.a<.415)discard;
        base=ink.rgb;
      }else if(mat==6)base=mix(base,ink.rgb,detail);
      else if(mat==7){
        vec2 oldLane=uv*vec2(.028798,5.618/24.31);
        vec2 abrasion=texture(uRubber,oldLane).rg;
        base=(ink.rgb*vec3(1.599,1.753,1.897)+vec3(.041,.04,.051))*max(.1,abrasion.r*3.86-1.);
        rough=abrasion.g*.871+.055;
        base=base*vec3(1.316,1.429,1.458)+vec3(.019,.025,.031);
        n=aggregate(n,uv,dx,dy);
      }else if(mat==8){
        alpha=sqrt(ink.r)*.67*(1.-smoothstep(39.,138.,distance));
        if(alpha<.029)discard;
      }else base=ink.rgb;
    }
    vec3 c;
    if(controls.z>.91){
      c=base*emit;
      if(emit>5.)c*=.72;
    }else{
      vec3 ray=reflect(-eye,n);
      float ndv=max(0.,dot(eye,n));
      float top=.5+.5*n.z;
      float lit=(.324+.887*top);
      float onRoad=0.;
      #ifdef ROAD
        onRoad=1.;
        lit*=1.423;
      #endif
      float fres=fifth(1.-ndv);
      vec3 gloss=mix(vec3(.08*spec),base,metal)+fres*(1.-rough)*.394;
      float distant=1.-smoothstep(290.,950.,distance);
      float gate=clamp(.5-abs(ray.z-.519)*1.06,0.,1.);
      vec3 bounce=mix(vec3(.163,.169,.198),vec3(.80,.87,1.),max(ray.z,0.))*(1.-rough);
      float rail=(1.-smoothstep(.044,.154+rough*.63,abs(ray.z-.522)));
      float frequency=sin((world.x+world.y)*.27+ray.x*21.+ray.y*34.);
      float arc=(.49+.22*frequency);
      vec3 highlights=gloss*(bounce*.37+.51*rail*(1.-.749*rough)*arc*distant);
      if(onRoad>.5){
        vec2 tangent=normalize(world.xy-vec2(clamp(world.x,-154.,154.),0.));
        float roll=abs(dot(ray.xy,tangent));
        float rim=(.053+.034*frequency)*smoothstep(.15,.503,max(0.,ray.z+.117));
        highlights+=vec3(.911,.952,1.356)*rim*(.531+.72*roll);
        highlights+=vec3(.049,.058,.08)*fres*max(0.,ray.z+.31)*(1.-rough);
        #ifdef BLACKTOP
          float edge=1.-smoothstep(.01,.126,abs(texcoord.y));
          lit*=1.-edge*.262;
        #endif
      }
      c=occ*(base*lit*vec3(.948,.948,1.054)*(1.-.535*metal)+highlights)+base*emit;
      #ifdef ROAD
        c*=imprint();
      #endif
      #ifdef TRAILER
        float dark=(1.-smoothstep(-.01,2.01,world.x+140.058))*(1.-smoothstep(1.713,2.37,abs(world.y+94.506)))*uDoor.x;
        c*=mix(vec3(1.),vec3(.366,.284,.361)+.316*uDoor.y,dark);
      #endif
    }
  #endif
  #if defined(CAR) || defined(ROAD)
    if(uHeatL.w+uHeatR.w>.001){
      float hot=pickup(uHeatL,world,n)+pickup(uHeatR,world,n);
      c+=vec3(1.0,.424,.141)*hot*(vec3(.13)+.56*base);
    }
  #endif
  #ifdef FLEX
    negative(throughAir(c+vec3(.029,.033,.044),distance),.14*speedOf(now,old),now.w,coverage);
  #else
    negative(throughAir(c,distance),speedOf(now,old),now.w,alpha);
  #endif
  #if defined(CAR) && !defined(STUDIO)
    if(uWheelTag>.5&&uShutter>0.){
      #ifdef LOW_RANGE
        flow.a=uWheelTag/255.;
      #else
        flow.a=-uWheelTag;
      #endif
    }
  #endif
}
