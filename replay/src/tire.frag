in vec2 across;
in vec4 now;
in vec4 old;
flat in vec4 tint;
flat in vec3 point;
flat in vec3 lengths;
flat in vec3 slopes;
flat in float life;
uniform highp sampler3D uVapor;
uniform mat4 uClip;
uniform vec2 uPixels;
uniform vec4 uDepth;
uniform float uOpacity;
float fog(vec3 p){
  float a=texture(uVapor,p).r;
  a+=texture(uVapor,p*2.24).r*.448;
  #ifndef LOW_RANGE
    a+=texture(uVapor,p*4.9).r*.187;
    a+=texture(uVapor,p*9.234).r*.092;
  #else
    a+=.124;
  #endif
  return a;
}
mat3 pose(vec3 rot){
  vec3 c=cos(rot),s=sin(rot);
  return mat3(c.z*c.y,s.z*c.y,-s.y,
    -s.z*c.x+c.z*s.y*s.x,c.z*c.x+s.z*s.y*s.x,c.y*s.x,
    s.z*s.x+c.z*s.y*c.x,-c.z*s.x+s.z*s.y*c.x,c.y*c.x);
}
void main(){
  vec2 ndc=(gl_FragCoord.xy*uPixels-.5)*2.;
  vec3 ray=normalize(vec3(ndc.x/uClip[0].x,ndc.y/uClip[1].y,-1.));
  ray=transpose(mat3(viewMatrix))*ray;
  vec3 origin=cameraPosition-point;
  mat3 basis=transpose(pose(slopes));
  vec3 r=basis*ray/lengths;
  vec3 o=basis*origin/lengths;
  float z=dot(r,r);
  float dmid=-dot(o,r)/z;
  vec3 local=o+dmid*r;
  float margin=1.-dot(local,local);
  if(margin<=.0)discard;
  float radius=sqrt(margin/z);
  float front=max(.077,dmid-radius);
  float rear=dmid+radius;
  if(rear<front)discard;
  float center=max(front,dmid);
  vec3 p=cameraPosition+ray*center;
  vec3 g=o+center*r;
  // Integrate extinction along the visible chord with two scales of turbulence.
  vec3 a=g*.0236+vec3(point*.019)+vec3(0.,.0,-.028*life);
  float v=fog(a);
  float density=max(.0,(v-.275)*1.74);
  float cusp=margin*margin*(3.-2.*margin);
  // The hood and chase cameras can pass through a number of overlapping
  // volumes. Feather the first metres of their chord at the lens. Otherwise
  // a single long chord can cover the entire image with a uniform white.
  float range=mix(.012,1.,smoothstep(1.4,15.,mix(front,rear,.46)));
  float optical=range*cusp*density*tint.a*(rear-front)*max(.044,1.-life*.77);
  float opacity=(1.-exp(-optical))*uOpacity;
  if(opacity<.0036)discard;
  vec3 light=tint.rgb*(.58+.207*margin+.188*v+.093*(p.z-point.z));
  vec3 contact=cameraPosition+ray*mix(front,center,.428);
  vec4 screen=uClip*viewMatrix*vec4(contact,1.);
  gl_FragDepth=.5+.5*screen.z/max(.001,screen.w);
  // Motion diverges when a particle's centre passes behind the camera.
  // Use the depth at the visible surface and keep that velocity bounded.
  vec2 drift=speedOf(now,old)*smoothstep(.2,5.,min(now.w,old.w));
  negative(throughAir(light,max(.0,dmid)),clamp(drift,vec2(-.12),vec2(.12)),screen.w,opacity);
}
