varying vec2 vUv;
uniform float uTime,uAspect,uEnergy,uSpan,uTurn;
uniform sampler2D uNoise;
uniform vec3 uMode;
uniform vec2 uGravity;
float haze(vec2 p){
 float n=0., a=.50;
 mat2 m=mat2(1.69,-1.36,1.36,1.69);
 for(int i=0;i<5;i++){
   n+=a*texture2D(uNoise,p).r;
   p=m*p+.271;
   a*=.51;
 }
 return n;
}
void main(){
 vec2 p=(vUv-.5)*2.*vec2(uAspect,1.);
 float t=uTime*.013;
 vec2 v=p+vec2(0.,-.073)-uGravity*.05;
 vec2 q=v*.021+vec2(t*.4,.27);
 float cloud=haze(q+.012*haze(q*.65-.4*t));
 float veil=haze(q*1.88+.025*cloud-.32*t);
 float sky=pow(.57*cloud+.43*veil,3.85);
 float range=exp(-1.35*abs(p.y-.17*p.x+.5*cloud-.21))*exp(-.48*abs(p.x));
 vec3 river=vec3(.037,.28,.26)*uMode.x+vec3(.18,.17,.055)*uMode.y+vec3(.035,.125,.334)*uMode.z;
 vec3 light=river*(.82+.18*cos(p.x*3.+p.y*5.));
 vec3 color=vec3(.0013,.0036,.005)+light*(.083+sky*3.3)*range*(.64+.37*uEnergy);
 // Raking shafts seen through the smoke.
 float ray=(p.x*.8-.57*uTurn)/max(1.8,3.8-p.y);
 float stripe=haze(vec2(ray*.75,.02*t))+.42*haze(vec2(ray*2.61+t*.04,.11));
 float rays=pow(max(0.,stripe-.35),4.);
 color+=light*(rays*.39+.056)*(max(.0,1.+p.y))*.48;
 // A moving occultation. A spread chord exposes the photosphere.
 float radius=min(.473,uAspect*.346)*(1.+.133*uSpan+.034*uEnergy);
 float d=length(v);
 vec2 n=v/max(.0001,d);
 float theta=atan(v.y,v.x);
 vec2 a=n*.022+vec2(.43,.2)+v*.2;
 float wisps=haze(a+vec2(t*.4,t*1.1)+.028*cloud);
 float surface=haze(.081*v+.064*wisps+vec2(t,.13-t));
 float flow=haze(n*.087+t*.46+wisps*.016);
 float r=d-radius;
 float e=max(.00015,abs(r+.041*(wisps-.53)));
 float spark=pow(.5+.5*cos(theta-1.83+uTurn*1.74+.24*sin(t*6.)),27.);
 float fire=pow(.45*wisps+.33*flow+.22*surface,4.)*7.;
 float corona=(.1+fire)*(.23*exp(-5.*e)+.75*exp(-24.*e)+.9*exp(-64.*e));
 vec3 sun=vec3(1.,.088,.024)*uMode.x+vec3(1.,.333,.067)*uMode.y+vec3(.05,.42,.68)*uMode.z;
 float high=pow(.5+.5*cos(theta-1.83+uTurn*1.74+.24*sin(t*6.)),3.4);
 color+=sun*corona*(.63+.9*high+.4*uEnergy);
 color+=sun*.11*exp(-3.2*abs(r))*high;
 vec2 cover=v+vec2(.023+.126*uTurn,-.039-uSpan*.065-uEnergy*.018);
 float eclipse=length(cover)-radius;
 float inside=1.-smoothstep(-.002,.001,r);
 float moon=1.-smoothstep(-.001,.002,eclipse);
 color+=inside*sun*(.35+1.44*surface);
 color=mix(color,vec3(.002,.004,.006)+river*sky*.31+sun*.14*exp(9.*eclipse)*(.23+surface)*high,moon);
 color+=exp(-abs(eclipse)*275.)*mix(sun,vec3(1.,.75,.31),high)*(.15+1.64*high+spark*2.)*(.37+.87*flow);
 color+=sun*exp(-abs(r)*310.)*(1.-moon)*.63;
 color+=vec3(1.,.64,.33)*spark*exp(-abs(eclipse)*34.)*1.36;
 // Subtle engraved graduations follow the eclipse as its diameter changes.
 float tick=1.-smoothstep(.001,.003,abs(r-.071));
 float ticks=pow(.5+.5*cos(144.*theta+.6*uTime),18.)*(1.-smoothstep(.001,.006,abs(r-.082)));
 float arc=1.-smoothstep(.0001,.0014,abs(r-.096));
 color+=vec3(.36,.234,.11)*(.18*tick+.41*ticks+.24*arc)*smoothstep(.28,.68,abs(n.y));
 gl_FragColor=vec4(color,1.);
}
