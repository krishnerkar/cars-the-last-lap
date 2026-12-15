in vec4 color;
in vec4 now;
in vec4 was;
void main(){
  vec2 diff=gl_PointCoord*2.-vec2(1.);
  float r=dot(diff,diff);
  if(r>1.)discard;
  #ifdef SMOKE
    float alpha=exp(-3.19*r)*(1.-r)*color.a;
  #else
    float alpha=exp(-3.83*r)*color.a;
  #endif
  negative(color.rgb,speedOf(now,was),now.w,alpha);
}
