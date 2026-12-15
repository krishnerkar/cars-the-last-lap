in float packedMat;
uniform sampler2D uMaterials;
uniform mat4 uPreviousVP;
uniform mat4 uLastModel;
#ifdef FLEX
  in vec3 prior;
  uniform float uShutter;
  out float coverage;
#endif
out vec3 world;
out vec3 norm;
out vec2 texcoord;
out vec4 now;
out vec4 old;
out float occ;
flat out vec4 pigment;
flat out vec4 pbr;
flat out vec4 decal;
flat out vec4 controls;
#ifdef CAR
flat out vec3 driverLeft;
flat out vec4 studio;
flat out vec3 origin;
#endif
void main(){
  int slot=int(packedMat+.5);
  occ=float(slot>>10)/63.;
  int id=slot&1023;
  pigment=texelFetch(uMaterials,ivec2(0,id),0);
  pbr=texelFetch(uMaterials,ivec2(1,id),0);
  decal=texelFetch(uMaterials,ivec2(2,id),0);
  controls=texelFetch(uMaterials,ivec2(3,id),0);
  vec4 pt=modelMatrix*vec4(position,1.);
  world=pt.xyz;
  norm=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
  texcoord=uv;
  now=projectionMatrix*(viewMatrix*pt);
  #ifdef DYNAMIC
    #ifdef FLEX
      old=uPreviousVP*(uLastModel*vec4(prior,1.));
      coverage=1.;
      if(uShutter>0.){
        // Integrate visibility over the shutter. Each sample still uses
        // the main depth buffer, including the car body and track.
        vec2 velocity=(now.xy/max(.05,now.w)-old.xy/max(.05,old.w))*uShutter;
        coverage=mix(.44,.121,smoothstep(.003,.065,length(velocity)));
        float moment=(float(gl_InstanceID)-5.)/11.;
        now=mix(now,old,clamp(moment*uShutter,-1.23,1.23));
      }
    #else
      old=uPreviousVP*(uLastModel*vec4(position,1.));
    #endif
  #else
    old=uPreviousVP*pt;
  #endif
  #ifdef CAR
    driverLeft=normalize(modelMatrix[1].xyz);
    origin=modelMatrix[3].xyz;
    vec2 outward=origin.xy-vec2(clamp(origin.x,-154.,154.),0.);
    float bank=smoothstep(75.,211.,abs(origin.x));
    float station=abs(origin.x)<154.?origin.x:154.*sign(origin.x)+atan(outward.x,-outward.y)*119.;
    vec2 tangent=normalize(vec2(-outward.y,outward.x));
    studio=vec4(tangent,bank,station);
  #endif
  gl_Position=now;
}
