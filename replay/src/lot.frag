in vec4 tint;
in vec3 n;
in vec2 st;
in vec4 now;
in vec4 was;
in vec3 local;
in vec3 world;
uniform sampler2D uWall;
uniform sampler2D uTruck;
uniform sampler2D uAsphalt;
uniform float uCurrent;
void main(){
  int type=int(tint.a+.5);
  vec3 dir=normalize(cameraPosition-world);
  vec3 normalV=normalize(n);
  if(dot(dir,normalV)<0.)normalV=-normalV;
  vec3 base=tint.rgb;
  float frame=uCurrent*24.+1.;
  float hand=abs(world.x-1200.)<35.?-1.:1.;
  float key=max(0.,dot(normalV,normalize(vec3(.511,.615*hand,.753))));
  vec3 color=base;
  vec3 r=reflect(-dir,normalV);
  if(type==4){
    float f=pow(clamp(1.-abs(dot(normalV,dir)),0.,1.),4.);
    float a=atan(r.y,r.x)*2.83+normalV.y*.58;
    float laser=abs(fract(a)-.5);
    float windowV=pow(max(0.,.5+.5*cos(r.z*15.9+.7*r.y)),6.);
    float cold=exp(-pow(abs(r.z-.413)/.113,2.));
    float arc=smoothstep(.091,.19,laser)*(1.-smoothstep(.266,.384,laser));
    float comb=(arc*2.318+.241+windowV*2.14)*(.697+.821*max(r.z,.0));
    float glory=exp(-21.*pow(length(r-vec3(-.596,-.589,.545)),2.))*9.;
    color=(base*(.16+comb+glory+2.57*cold)+vec3(.951,.784,.567)*(.1+glory)*f)*(.82+.443*smoothstep(.13,.71,local.z));
    color+=vec3(.811,.284,.043)*.768*smoothstep(2360.,2367.,frame);
  }else if(type==7){color=base;}else if(type>=5){
    color*=1.386*smoothstep(2350.,2358.,frame)*(1.-smoothstep(2364.,2368.,frame));
  }else{
    if(type==2)color=texture(uWall,st).rgb;
    if(type==3)color=texture(uTruck,st).rgb;
    if(type==1){
      vec3 road=texture(uAsphalt,local.xy*.163).rgb;
      color*=.59+.428*road.r+.544*road.g;
      vec2 foot=vec2(local.x-.133,local.y);
      float shade=1.-smoothstep(.72,1.12,length((foot+vec2(.371,.491*hand))*vec2(.311,.671)));
      float contact=length(max(abs(foot)-vec2(1.751,.756),0.));
      color*=(1.-.559*shade)*(.15+.85*smoothstep(.031,.571,contact));
    }
    color*=vec3(.6,.694,.844)+vec3(1.513,1.326,1.15)*key;
  }
  negative(color,speedOf(now,was),now.w,1.);
}
