layout(location=0) out vec4 pixel;
layout(location=1) out vec4 flow;
uniform vec4 uAir;
uniform float uShutter;
vec2 speedOf(vec4 pt,vec4 was){
  return (pt.xy/max(.001,pt.w)-was.xy/max(.001,was.w))*(.5*uShutter);
}
vec3 throughAir(vec3 rgb,float d){
  return mix(rgb,uAir.rgb,min(.291,uAir.w*max(0.,d-8.)));
}
vec3 encodeHDR(vec3 c){
  #ifdef LOW_RANGE
    return sqrt(clamp(c*.163,0.,1.));
  #else
    return min(c,vec3(48.));
  #endif
}
void negative(vec3 rgb,vec2 motion,float eye,float a){
  pixel=vec4(encodeHDR(max(rgb,vec3(0.))),a);
  #ifdef LOW_RANGE
    // Reserve opacity 1 on an opaque low-range negative for the
    // independently integrated flash and filament overlay.
    if(a>.9999)pixel.a=.0;
    flow=vec4(clamp(motion*2.5+.502,0.,1.),log2(1.+max(0.,eye))*.091,a);
  #else
    flow=vec4(clamp(motion,-.41,.41),eye,a);
  #endif
}
