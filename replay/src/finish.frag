uniform sampler2D uColor;
uniform highp sampler2D uRotors;
uniform vec4 uGate;
uniform sampler2D uVelocity;
uniform sampler2D uHalation;
uniform sampler2D uHalo;
uniform vec4 uScreen;
uniform float uExposure;
uniform highp sampler3D uStock;
uniform float uTime;
uniform float uBloom;
uniform float uSaturation;
uniform int uSteps;
in vec2 at;
out vec4 result;
float hash(vec2 p){
  vec3 h=fract(vec3(p.xyx)*.1031);
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
vec3 decode(vec3 x){
  #ifdef LOW_RANGE
    return x*x*(1./.163);
  #else
    return x;
  #endif
}
vec3 flowAt(vec2 uv){
  vec3 d=texture(uVelocity,uv).xyz;
  #ifdef LOW_RANGE
    d.xy=(d.xy-128./255.)*.4;
    d.z=exp2(min(11.,d.z/.091))-1.;
  #endif
  return d;
}
// An additive spark already integrates the movement of the hot metal.
// Flag those pixels in the unused alpha range of the HDR negative so that a
// rim spinning the other way cannot drag that energy around the whole tyre.
float filament(vec4 source){
  #ifdef LOW_RANGE
    return smoothstep(.27,.81,source.a)*smoothstep(.136,.348,source.r);
  #else
    return smoothstep(1.004,1.38,source.a)*smoothstep(.29,1.01,max(source.r,max(source.g,source.b)));
  #endif
}
float hubAt(vec2 uv){
  float a=texture(uVelocity,uv).w;
  #ifdef LOW_RANGE
    return 255.*a;
  #else
    return -a;
  #endif
}
// Rotate a point about the actual 3D axle. View-space depth keeps the
// white sidewall, spokes and nuts separate even at near-grazing angles.
vec3 rotorAt(vec2 uv,vec3 now,vec3 motion,float noise,float hub){
  int id=int(hub+.5)-1;
  vec4 center=texelFetch(uRotors,ivec2(0,id),0);
  vec3 u=texelFetch(uRotors,ivec2(1,id),0).xyz;
  vec3 v=texelFetch(uRotors,ivec2(2,id),0).xyz;
  vec3 p=vec3((2.*uv-1.+uGate.zw)/uGate.xy,-1.)*motion.z;
  vec3 rel=p-center.xyz;
  float x=dot(rel,u),y=dot(rel,v);
  float radius=length(vec2(x,y));
  float px=radius*uGate.x*uScreen.z/max(.003,2.*motion.z);
  if(radius>.895||center.z>=.02||abs(dot(rel,cross(u,v)))>.63)return now;
  float speed=length(motion.xy*uScreen.zw)+abs(center.w)*px;
  if(speed<.65)return now;
  int count=min(uSteps>10?31:13,int(speed*1.19)+4);
  vec3 across=u*x+v*y,along=u*y-v*x;
  vec3 color=now*.5;
  float total=.5;
  float stepAngle=center.w/float(count);
  vec2 turn=vec2(cos(stepAngle),sin(stepAngle));
  float phase=(noise/float(count)-.5)*center.w;
  vec2 cs=vec2(cos(phase),sin(phase));
  for(int i=0;i<31;++i){
    if(i>=count)break;
    float t=(float(i)+noise)/float(count)-.5;
    vec3 pt=p+(cs.x-1.)*across+cs.y*along;
    cs=mat2(turn.x,turn.y,-turn.y,turn.x)*cs;
    if(pt.z>-.01)continue;
    vec2 q=.5*(1.-uGate.zw+uGate.xy*pt.xy/-pt.z)+motion.xy*t;
    float w=1.-smoothstep(.1,.88,abs(hubAt(q)-hub));
    if(w<.001)continue;
    w*=1.-.24*t*t;
    vec4 sampleShade=texture(uColor,q);
    w*=1.-filament(sampleShade);
    color+=decode(sampleShade.rgb)*w;
    total+=w;
  }
  return color/total;
}
vec3 filmSample(vec2 uv,float sampleNoise){
  vec4 shade=texture(uColor,uv);
  vec3 cur=decode(shade.rgb);
  float hot=filament(shade);
  if(hot>.99)return cur;
  vec3 data=flowAt(uv);
  if(uSteps>1){
    float hub=hubAt(uv);
    if(hub>.75&&hub<192.25&&abs(hub-floor(hub+.5))<.17)
      return mix(rotorAt(uv,cur,data,sampleNoise,hub),cur,hot);
  }
  vec2 blur=data.xy;
  float radius=length(blur*uScreen.zw);
  if(uSteps<2||radius<.6)return cur;
  // Symmetric shutter window. Depth rejection at the silhouette prevents
  // bright lettering on the wall streaking across the body of a racer.
  int count=min(uSteps,int(radius*.81)+3);
  float lengthScale=.128/max(.128,length(blur));
  vec2 path=lengthScale*blur;
  float weight=1.0;
  vec3 col=cur;
  for(int i=0;i<23;i++){
    if(i>=count)break;
    float w=(float(i)+sampleNoise)/float(count)-.5;
    vec2 p=uv-path*w;
    vec3 neighbour=flowAt(p);
    vec4 exposure=texture(uColor,p);
    vec3 sampleColor=decode(exposure.rgb);
    float farDifference=abs(neighbour.z-data.z)/max(.32,abs(data.z));
    float velDiff=length((neighbour.xy-data.xy)*uScreen.zw)/max(1.,radius);
    float w0=1.-max(smoothstep(.037,.221,farDifference),smoothstep(.09,.67,velDiff)) * smoothstep(.061,.41,velDiff);
    w0*=1.-.586*pow(abs(w*2.),4.);
    w0*=1.-filament(exposure);
    col+=sampleColor*w0;weight+=w0;
  }
  // Metal grains have their own shutter stretch. Preserve the hot
  // filament when it crosses a much faster moving road or wall.
  return mix(col/weight,cur,hot);
}
vec3 filmic(vec3 x){
  // Fitted ACES color response in scene-linear light.
  const mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
  const mat3 b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  vec3 v=a*(x*(uExposure/.6));
  vec3 toe=v*(v+.0245786)-.000090537;
  vec3 shoulder=v*(v*.983729+.432951)+.238081;
  vec3 c=b*(toe/shoulder);
  float y=dot(c,vec3(.2126,.7152,.0722));
  return max(vec3(0.),mix(vec3(y),c,uSaturation));
}
vec3 srgb(vec3 x){
  return mix(1.055*pow(max(x,vec3(0.)),vec3(1./2.4))-.055,12.92*x,lessThan(x,vec3(.0031308)));
}
void main(){
  float grain=hash(at*uScreen.zw+fract(uTime*.137)*1349.);
  vec3 color=filmSample(at,mix(.5,grain,.738));
  vec3 glow=decode(texture(uHalation,at).rgb)*.732+decode(texture(uHalo,at).rgb)*.48;
  color+=uBloom*glow;
  vec2 lens=at-.5;
  color*=1.022-.49*dot(lens,lens);
  // Match the response of the Blender project, sampled there in a log lattice.
  vec3 index=log2(1.+80.*max(color,vec3(0.))*uExposure)/12.;
  vec3 scan=texture(uStock,(47.*index+.5)/48.).rgb;
  float y=dot(scan,vec3(.2126,.7152,.0722));
  vec3 sr=mix(vec3(y),scan,uSaturation)+(grain-.5)*.0048;
  // Preserve headroom for the lamps while deepening the toe in the shade.
  sr+=.129*(sr-.543)*smoothstep(.005,.1,sr)*(1.-smoothstep(.86,1.06,sr));
  result=vec4(clamp(sr,0.,1.),1.);
}
