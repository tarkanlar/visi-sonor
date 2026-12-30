varying vec2 vUv;
uniform sampler2D uLight,uNear,uFar;
uniform float uAspect;
vec3 glow(sampler2D img,vec2 scale) {
  vec2 h = vec2(1./uAspect,1.)*scale;
  return (texture2D(img,vUv+h).rgb+texture2D(img,vUv-h).rgb+
    texture2D(img,vUv+vec2(-h.x,h.y)).rgb+texture2D(img,vUv+vec2(h.x,-h.y)).rgb)*.25;
}
void main(){
  vec2 p=2.*vUv-1.;
  vec3 v=texture2D(uLight,vUv).rgb;
  vec3 bloom=glow(uNear,vec2(.0023))*.28 + glow(uFar,vec2(.012))*.31+glow(uFar,vec2(.037))*.21;
  v+=bloom*smoothstep(.0,.22,max(max(bloom.x,bloom.y),bloom.z))*.52 + bloom*.48;
  v*=1.-.26*dot(p,p);
  vec3 color=pow(1.-exp(-v*1.22),vec3(.596));
  color+=.065*smoothstep(.8,2.4,max(v.r,max(v.g,v.b)));
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  gl_FragColor=vec4(color+(noise-.5)*.013,1.);
}
