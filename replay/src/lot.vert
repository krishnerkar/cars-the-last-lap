in vec4 surface;
uniform mat4 uPreviousVP;
uniform mat4 uLastModel;
out vec4 tint;
out vec3 n;
out vec2 st;
out vec4 now;
out vec4 was;
out vec3 local;
out vec3 world;
void main(){
  tint=surface;
  n=normalize(vec3(vec4(normalMatrix*normal,0.)*viewMatrix));
  st=uv;
  local=position;
  world=(modelMatrix*vec4(position,1.)).xyz;
  now=projectionMatrix*(viewMatrix*vec4(world,1.));
  was=uPreviousVP*uLastModel*vec4(position,1.);
  gl_Position=now;
}
