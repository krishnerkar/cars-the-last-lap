in vec3 second;
in vec3 third;
in vec3 fourth;
in vec4 tint;
in float size;
uniform float uCurrent;
uniform float uHeight;
uniform float uPrior;
uniform mat4 uPreviousVP;
out vec4 color;
out vec4 now;
out vec4 was;
float sat(float x){return clamp(x,0.,1.);}
vec3 location(float f){
 #ifdef SMOKE
   float k=.541*sat((f-2366.)/6.)+.42*sat((f-2372.)/12.)+.039*sat((f-2384.)/4.);
   float s=.757*sat((f-2366.)*.5)+.243*sat((f-2368.)/7.)+.533*sat((f-2375.)/12.);
   return mix(position,second,k)*s;
 #else
   vec3 ctr=mix(position,second,sat((f-2366.)/4.));
   ctr=mix(ctr,third,sat((f-2370.)/7.));
   ctr=mix(ctr,fourth,sat((f-2377.)/14.));
   float width=.381*sat((f-2365.)*.5)+.619*sat((f-2367.)*.5)+.35*sat((f-2382.)/7.);
   return ctr*width;
 #endif
}
void main(){
  float f=uCurrent*24.+1.;
  now=projectionMatrix*modelViewMatrix*vec4(location(f),1.);
  was=uPreviousVP*modelMatrix*vec4(location(uPrior),1.);
  gl_Position=now;
  color=tint;
  float rand=f+position.x*137.296+position.z*137.;
  #ifdef SMOKE
   color.a*=smoothstep(2366.,2372.,f);
   color.rgb*=mix(2.792,.433,smoothstep(2370.,2388.,f));
  #else
   color.rgb*=.31+.69*pow(.5+.5*sin(rand*1.72),3.);
   color.a*=smoothstep(2365.,2368.,f);
  #endif
  float desired=uHeight*projectionMatrix[1][1]*size/max(.8,now.w);
  color.rgb*=min(1.,desired*.581);
  gl_PointSize=clamp(desired,1.2,197.);
}
