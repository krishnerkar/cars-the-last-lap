in vec3 center;
in vec3 earlier;
in vec3 scaleP;
in vec3 spin;
in vec4 radiance;
in float age;
uniform mat4 uPreviousVP;
uniform vec2 uPixels;
uniform float uShutter;
#if defined(DEBRIS) || defined(TREAD)
out vec3 skin;
vec3 place(vec3 p,vec3 e){
  vec3 c=cos(e),s=sin(e);
  p.yz=mat2(c.x,s.x,-s.x,c.x)*p.yz;
  p.xz=mat2(c.y,-s.y,s.y,c.y)*p.xz;
  p.xy=mat2(c.z,s.z,-s.z,c.z)*p.xy;
  return p;
}
#endif
out vec4 now;
out vec4 old;
out vec2 across;
flat out vec4 tint;
flat out vec3 point;
flat out vec3 lengths;
flat out vec3 slopes;
flat out float life;
void main(){
  life=age;tint=radiance;
  point=center;
  lengths=max(scaleP,vec3(.0001));
  slopes=spin;
  now=projectionMatrix*(viewMatrix*vec4(center,1.));
  old=uPreviousVP*vec4(earlier,1.);
  across=position.xy;
  vec4 view=viewMatrix*vec4(center,1.);
  float distance=-view.z;
  #if defined(DEBRIS) || defined(TREAD)
    vec3 offset=place(position*lengths,spin);
    skin=center+offset;
    now=projectionMatrix*(viewMatrix*vec4(skin,1.));
    old=uPreviousVP*vec4(earlier+offset,1.);
    gl_Position=now;
  #elif defined(VAPOR)
    float sphere=max(max(lengths.x,lengths.y),lengths.z);
    float ratio=distance/(max(.001,distance-sphere));
    gl_Position=projectionMatrix*(view+vec4(across*(sphere*ratio),0.,0.));
    if(distance<sphere*1.14){
      gl_Position=vec4(across,.0,1.);
    }
  #else
    vec3 axis=mat3(viewMatrix)*normalize(spin);
    vec2 v=axis.xy;
    #ifdef GLOW
    if(tint.w<.99 && distance>.001){
      // Perspective derivative, including movement along the optical axis.
      v+=axis.z*view.xy/distance;
      if(uShutter>.0&&old.w>.01){
        vec2 track=(now.xy/now.w-old.xy/old.w)*distance*uShutter/
              vec2(projectionMatrix[0].x,projectionMatrix[1].y);
        float trail=length(track);
        vec2 path=v*scaleP.x;
        float blur=min(.117,trail);
        if(trail>1e-5){
          vec2 screen=track/trail;
          path+=screen*(dot(screen,v)<0.?-blur:blur);
          float energy=max(length(v)*scaleP.x,scaleP.y*2.);
          tint.rgb*=clamp(energy/max(.0001,length(path)),.265,1.);
          v=path/max(.00001,scaleP.x);
        }
      }
    }
    #endif
    float mag=length(v);
    vec2 tangent=mag<.00001?vec2(1.,0.):v/mag;
    vec2 normal=vec2(-tangent.y,tangent.x);
    float minDot=max(.000191,uPixels.y*max(.001,distance)/projectionMatrix[1].y);
    float a=max(.5*scaleP.x*mag,scaleP.y);
    float b=max(.583*minDot,scaleP.y);
    float halo=1.;
    #ifdef FLASH
      b=max(1.3*minDot,scaleP.y);
      a=b;
      halo=4.52;
    #elif defined(GLOW)
      halo=1.73;
      if(tint.w<.99){
        b=max(1.669*minDot,scaleP.y);
        tint.rgb*=clamp(scaleP.y/b,.15,1.);
        normal*=2.27;
      }else tint.rgb*=clamp(scaleP.y/b,.024,1.);
    #endif
    vec2 d=tangent*across.x*max(a,b)+normal*across.y*b;
    gl_Position=projectionMatrix*(view+vec4(d*halo,0.,0.));
  #endif
}
