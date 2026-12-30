uniform vec3 lightColor;
uniform float clock,charge;
uniform sampler2D finishMap;
varying vec3 vNormal,eye,local;
varying vec4 metal;
varying vec3 lamp;

float sq(float a){return a*a;}
float line(float d,float w){return 1./(1.+sq(d/w));}

// Panoramic reflection of a dark room lit by long strips and an open oculus.
// The wider pools make the softer lacquer visibly different from the gilt.
vec3 studio(vec3 r,float rough){
 float bw=.021+.159*rough*rough;
 vec3 c=vec3(.023,.025,.031)+vec3(.035,.030,.019)*max(r.y,0.);
 float side=smoothstep(-.7,.93,r.x);
 vec3 key=mix(vec3(.54,.93,.88),vec3(1.,.81,.55),side);
 float u=r.y+.17*r.x;
 float up=smoothstep(.12,.44,r.y);
 c+=key*(line(u-.63,.08+bw)*1.33+.45*line(u-.12,.14+bw))*smoothstep(-.33,.5,r.z);
 c+=vec3(.95,.46,.24)*line(r.y-.95,.13+bw)*.85;
 c+=vec3(.96,.21,.087)*up*smoothstep(.03,.85,-r.z)*1.55;
 c+=vec3(.071,.62,.62)*line(u+.67,.099+bw)*1.22;
 c+=vec3(.78,.34,.11)*line(u+.31,.09+bw)*.44;
 float edge=1.-rough*.86;
 c+=key*(3.85*line(u-.35,bw)+2.53*line(u-.8,bw)+2.16*line(u+.14,bw*.62))*smoothstep(-.11,.53,r.z)*edge;
 c+=vec3(.49,.96,1.)*(line(r.x+.78,.05+bw)+1.7*line(r.x+.953,bw))*edge;
 c+=vec3(1.,.62,.29)*(line(r.x-.55,.071+bw)+2.4*line(r.x-.91,.05+bw))*edge;
 return c;
}
void main(){
 vec3 v=normalize(eye);
 vec3 p=local;
 vec3 N=normalize(vNormal);
 float radius=length(p.yz);
 float x=abs(p.x);
 float a=atan(p.y,p.z);
 vec2 uv=vec2(p.x,a);
 vec3 speck=texture2D(finishMap,uv*.97).rgb;
 vec3 brush=texture2D(finishMap,uv*vec2(1.74,.052)).rgb;
 vec3 stain=texture2D(finishMap,uv*.070).rgb;
 float rough=abs(metal.a);
 float painted=1.-step(0.,metal.a);
 float worn=.032+.09*rough;
 N=normalize(N+((speck-.5)+(brush-.5)*.64)*worn);
 vec3 R=reflect(-v,N);
 float nv=max(.0,dot(v,N));
 float edge=pow(1.-nv,3.8);
 vec3 metalColor=metal.rgb*(.81+.28*stain.r+.105*speck.r+.143*(brush.b-.5));
 float age=(1.-smoothstep(.11,.51,stain.b))*.62;
 metalColor=mix(metalColor,metalColor*vec3(.45,.63,.55),age);
 vec3 spec=mix(mix(metalColor,vec3(.71,.69,.61),edge*.8),vec3(.038+edge*.44),painted);
 vec3 warm=vec3(1.,.84,.67);
 vec3 diff=.053+warm*(max(0.,dot(N,normalize(vec3(-.44,.68,.74))))*.73);
 diff+=vec3(.17,.72,.76)*max(0.,dot(N,normalize(vec3(.5,-.56,.51))))*.38;
 float ao=lamp.z;
 if(x>1. && x<5.09)ao*=.48+.52*smoothstep(.72,.874,radius);
 float down=clamp(.72+.29*N.y+.09*N.z,.23,1.);
 vec3 c=studio(R,rough)*spec+diff*metalColor*(.062+.84*painted);
 c*=ao*down*mix(.20,.59,painted);
 // Inner pool of light from the gimballed emitter.
 float ring=0.55+0.45*cos(eye.x*1.07+.77*clock);
 float facing=clamp(dot(v,N),0.,1.);
 float coat=1.-rough*.75;
 float bar=R.y+.27*R.x-.10*cos(eye.x*.71+clock*.49);
 float top=smoothstep(.45,.9,N.y);
 vec3 satin=mix(metalColor,vec3(1.),.39);
 float band=1./(1.+sq((bar-.59)/(.031+.032*rough)));
 float band2=1./(1.+sq((bar-.29)/(.017+.045*rough)));
 float band3=1./(1.+sq((bar+.69)/(.059+.019*rough)));
 vec3 box=vec3(.94,.92,.76)*(band*1.23+band2*.34)*smoothstep(.04,.44,R.z);
 box+=vec3(.035,.74,.91)*band3*smoothstep(.12,.34,R.z)*(.24+.7*ring);
 box+=vec3(.21,.84,.97)*(line(R.z+.54,.086)+.42*line(R.z+.29,.14))*(.21+.97*ring)*top;
 c+=box*satin*coat*ao;
 c+=vec3(.051,.41,.46)*coat*pow(max(0.,N.y),3.)*(.22+.98*ring);
 c+=vec3(1.,.24,.075)*pow(1.-facing,3.)*ao*smoothstep(.12,.41,N.y)*.89;
 c+=vec3(.95,.71,.49)*line(R.x+.44,.064)*sq(max(0.,R.z))*satin*coat*.83;
 vec3 bath=lightColor*(.155+charge*.187)*exp(-x*2.17);
 c+=bath*(.32+1.35*abs(N.x))*(.33+.7*metalColor);
 float key=lamp.y;
 c+=lightColor*key*(.097+.174*metalColor)*(.64+.36*cos(a*9.));
 if(lamp.x>0.){
   vec3 tint=mix(metal.rgb,lightColor,step(metal.r,metal.g)*.82);
   c+=tint*(lamp.x*(.80+.12*sin(clock*1.7+3.*x)+.36*charge)+key*3.6);
 }
 if(lamp.x<0.){
   float e=length(N.xy);
   float q=atan(N.y,N.x);
   float roll=.13*sin(3.*q+clock)*cos(e*11.+clock);
   float pulse=.5+.5*sin(clock*2.4);
   float plasma=.55+.45*cos(q*9.+e*8.-clock*3.);
   float grain=texture2D(finishMap,N.xy*.019+vec2(.003*clock,0.)).r;
   vec3 liquid=lightColor*vec3(.15,.49,.49)*(.75+.65*grain);
   liquid+=lightColor*(plasma*.73*line(e+roll-.77,.065)+line(e-.935,.022));
   liquid+=mix(lightColor,vec3(1.),.32)*line(e,.22+charge*.08)*(2.72+1.53*pulse+3.*charge);
   c=liquid*.52+.15*c+2.8*edge*lightColor;
 }
 if(lamp.x==0.)c*=.60+.49*smoothstep(.08,.48,max(max(c.r,c.g),c.b));
 gl_FragColor=vec4(c,1.);
}
