// Reflection of a rectangular light with a continuous transition at the edge.
// The same banks surround the black floor in the Blender soundstage.
float panel(vec3 ray,vec3 bulb,vec2 size,float softness){
  vec3 z=normalize(bulb);
  vec3 x=normalize(vec3(-z.y,z.x,.00001));
  vec3 y=cross(z,x);
  float range=dot(ray,z);
  vec2 plane=abs(vec2(dot(ray,x),dot(ray,y)))/max(.001,range);
  vec2 prob=1.-smoothstep(size-vec2(softness),size+vec2(softness),plane);
  return prob.x*prob.y*smoothstep(.01,.22,range);
}
vec3 soundStage(vec3 p,vec3 n,vec3 ray,vec3 eye,vec3 base,float metal,float coat,float rough,float spec,int mat){
  vec3 a=vec3(p.xy-vec2(round((p.x-1120.)/80.)*80.+1120.,p.y>1160.?1210.:1090.),p.z-352.);
  float hand=abs(p.x-1200.)<14.?-1.:1.;
  bool outside=p.y>1160.;
  bool floorPass=a.z<-.005;
  if(floorPass){
    a.z=abs(a.z); n.z=-n.z; ray.z=-ray.z; eye.z=-eye.z;
  }
  vec3 toLight=normalize(vec3(.58,-.57*hand,.59));
  float facing=sat(dot(n,eye));
  float angular=fifth(1.-facing);
  vec3 f0=mix(vec3(spec*.08),base,metal);
  vec3 reflectivity=f0+(max(vec3(1.-rough),f0)-f0)*angular;
  float k=rough*rough;
  float gloss=.025+k*.53;
  vec3 env,fill;
  if(!outside){
    vec3 r=ray;r.y*=hand;
    vec3 off=a;off.y*=hand;
    float key=panel(r,vec3(5.21,-4.65,6.84)-off,vec2(.336,.188),gloss);
    float edge=panel(r,vec3(-.79,3.63,5.79)-off,vec2(.542,.061),gloss);
    float face=panel(r,vec3(5.92,.32,2.12)-off,vec2(.429,.227),gloss);
    float rim=panel(r,vec3(-4.83,-1.74,5.84)-off,vec2(.083,.394),gloss);
    float soft=panel(r,vec3(.54,-5.83,3.32)-off,vec2(.507,.19),gloss);
    float top=panel(r,vec3(-1.49,.22,6.53)-off,vec2(.618,.345),gloss);
    env=(vec3(1.,.984,.936)*(key*4.53+face*2.111+top*2.271)
       +vec3(.764,.839,1.)*(edge*18.73+rim*8.2+soft*2.839))*(1.-k*.841)+.032;
    fill=vec3(.309,.329,.393)+.35*max(0.,n.z)+vec3(1.,.974,.913)*sat(dot(n,toLight))*.649;
    fill+=vec3(.383,.461,.65)*max(0.,dot(n,normalize(vec3(-.62,.613*hand,.642))));
  }else{
    vec3 sun=normalize(vec3(.511,.615*hand,.753));
    float glint=pow(max(0.,dot(ray,sun)),mix(431.,14.,k));
    float h=smoothstep(-.007-gloss,.006+gloss,ray.z);
    float bounce=1.-sat(abs(ray.z-.18)*7.)*sat(-ray.x);
    env=vec3(1.,.885,.613)*glint*40.+mix(vec3(.236,.211,.208),vec3(1.52,2.08,3.22),h)*bounce;
    float line=panel(ray,vec3(-4.,8.*hand,4.)-a,vec2(.162,.32),gloss);
    env+=vec3(.839,.863,1.)*line*8.293;
    fill=vec3(.523,.664,.921)*(.69+.914*sat(n.z))+.195;
    fill+=vec3(1.,.912,.71)*sat(dot(n,sun))*1.869;
    fill+=vec3(.752,.816,1.)*.732*sat(n.x);
  }
  vec3 lacquer=env*(reflectivity*(.81-.316*rough)+.031*coat);
  float top=smoothstep(.01,.644,a.z);
  float face=(mat==2||mat==3)?1.:0.;
  float ao=mix(mix(.13,1.,top)*max(.09,occ),1.,face);
  vec3 c=base*fill*(1.-metal*.926)*ao+lacquer*mix(.228,1.,ao)*(1.-.867*face);
  if(floorPass)c*=.278*(1.-smoothstep(.08,1.42,a.z));
  return c;
}
