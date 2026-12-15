in vec2 across;
in vec4 now;
in vec4 old;
flat in vec4 tint;
flat in float life;
#if defined(DEBRIS) || defined(TREAD)
in vec3 skin;
#endif
void main(){
  #if defined(DEBRIS) || defined(TREAD)
    vec3 N=normalize(cross(dFdx(skin),dFdy(skin)));
    vec3 V=normalize(cameraPosition-skin);
    vec3 R=reflect(-V,N);
    float sky=.5+.5*R.z;
    float fresnel=pow(1.-abs(dot(N,V)),4.);
    float slope=.5+.5*N.z;
    float metal=tint.w;
    vec3 ambient=mix(vec3(.18,.183,.201),vec3(1.12,1.16,1.29),slope);
    float bar=exp(-50.*pow(abs(R.z-.326),2.));
    float d=pow(max(.0,dot(N,normalize(vec3(.28,-.3,.84)))),7.);
    vec3 foil=mix(tint.rgb,vec3(.211,.23,.239),gl_FrontFacing?.0:metal*.895);
    vec3 c=foil*(ambient+.313*d);
    c+=vec3(.809,.907,1.)*((.011+.147*metal)*(.113+.717*bar+.18*sky)+fresnel*(.024+.146*metal));
    // Rubber flecks sweep through the image during the exposure. A fleck
    // touching just a few photosites has less coverage than a full tread.
    vec2 velocity=speedOf(now,old);
    #ifdef TREAD
      float speed=length(velocity);
      float opacity=mix(.86,.148,smoothstep(.004,.071,speed));
      negative(throughAir(c+vec3(.023,.025,.037),now.w),velocity,now.w,opacity);
    #else
      negative(throughAir(c,now.w),velocity,now.w,1.);
    #endif
    return;
  #endif
  vec2 uv=across;
  float rr=dot(uv,uv);
  if(rr>1.)discard;
  #ifdef FLASH
    float core=tint.w*(exp(-rr*98.)+.021*exp(-rr*6.41));
    if(core<.0005)discard;
    pixel=vec4(encodeHDR(tint.rgb*core),1.);
    flow=vec4(0.);
  #elif defined(GLOW)
    float core=exp(-rr*5.332)+.054*exp(-rr*2.3);
    if(tint.w<.99){
      // The grain leads its wake. A small incandescent core cools along
      // an oriented filament, with a much wider but fainter amber halo.
      float tail=smoothstep(-.63,.23,uv.x);
      float point=exp(-143.*(uv.x-.371)*(uv.x-.371));
      float fall=(1.-smoothstep(.37,.623,uv.x))*smoothstep(-.68,-.39,uv.x);
      float v=uv.y/(.123+.169*tail);
      core=fall*((.065+.39*tail+.62*point)*exp(-v*v*3.61)+.029*exp(-7.3*uv.y*uv.y));
      vec3 heat=mix(vec3(1.,.47,.08),vec3(1.),.859*tail+.141*point);
      if(core*max(tint.r,tint.g)<.022)discard;
      pixel=vec4(encodeHDR(tint.rgb*heat*core),1.);
      flow=vec4(0.);
      return;
    }
    pixel=vec4(encodeHDR(tint.rgb*core),1.);
    flow=vec4(0.);
  #endif
}
