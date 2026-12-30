// Folded beams of light emitted by the instrument, in screen-height units.
uniform float uTime,uPixel,uAspect,uEnergy,uSpan,uTurn;
uniform vec3 uMode;
uniform vec2 uGravity;
uniform vec4 uPull[10];
uniform int uCount;
varying vec3 vColor;
varying float vAlpha;
float hash(float p){
 p=fract(p*.1031);
 p*=p+33.33;
 return fract(p*(p+p));
}
void main(){
 float id=position.z;
 float seed=hash(id*2.313),h=hash(id*7.17),fine=hash(id*1.113);
 float u=position.x/6.28318530718;
 float t=uTime;
 float offset=position.y;
 float extent=min(uAspect*.72,1.3);
 #ifdef SAND
   u=fract(u+t*(.017+.026*h+.022*uEnergy));
 #endif
 float spread=.325+.185*uSpan+.116*uEnergy;
 float phase=.54*sin(.41*t)+.5*uTurn;
 float bright=0.;
 vec2 p;
 #ifdef LINK
   int i=int(floor((id-1.)/14.));
   if(i>=uCount){
      gl_Position=vec4(-3.,-3.,0.,1.);gl_PointSize=1.;vAlpha=0.;vColor=vec3(0.);return;
   }
   vec4 finger=uPull[i];
   vec2 b=finger.xy;
   float root=b.x/uAspect;
   vec2 a=vec2((root*.82+.075*sign(root))*extent,-.047+root*.143*extent);
   vec2 w=b-a;
   vec2 normal=vec2(-w.y,w.x)/max(.08,length(w));
   float bow=sin(u*3.14159265);
   float s=sin(.63*t+float(i)*4.15+uTurn*2.);
   p=mix(a,b,u)+normal*bow*(.21*s+.07*sin(5.*u-t+seed*.56)+.067*(fine-.5)) + .008*bow*vec2(sin(13.*u+t+h),cos(10.*u-t+seed));
   bright=(.057+pow(seed,5.)*.29)*finger.z*(.42+.69*pow(.5+.5*sin(u*11.-t*6.),3.));
   vColor=mix(vec3(.085,.94,.88),vec3(1.,.75,.39),smoothstep(.35,.95,fine));
 #else
   float side=step(.5,seed);
   float turn=6.2831853*u;
   float z=offset*(.86+.14*seed);
   float tilt=phase+z*.054;
   float j=sin(turn*3.-.63*t+z*.45);
   // Two loops slip over and under the cylinder in opposite phases.
   float roll=turn+.095*j;
   float pinch=.78+.22*cos(2.*roll+phase);
   float x=cos(roll)*(1.09+.035*z+.12*sin(2.*turn+.51*t+side*2.1))+.067*sin(3.*turn+phase);
   float v=sin(roll)*(.95+.18*cos(3.*roll-.33*t+side));
   float y=spread*(v*(.81+.23*side)+.38*sin(roll*3.+side*3.3+tilt+.46*t)+z*(.07+.11*sin(4.*roll-.33*t)));
   y+=.109*sin(roll*2.+t*.45+side*4.)+.143*x+.05*x*uTurn;
   p=vec2(x*extent,y-.05)+uGravity*.083;
   float mist=.002+pow(h,4.)*.015;
   #ifdef WISP
     mist+=.042;
   #endif
   #ifdef SAND
     mist+=.077;
   #endif
   p+=mist*vec2(sin(3.*roll+seed*50.+t*.3),cos(5.*roll+h*33.+t*.4));
   for(int i=0;i<10;i++){
     if(i>=uCount)break;
     vec2 delta=uPull[i].xy-p;
     float weight=exp(-dot(delta,delta)*6.)*uPull[i].z;
     p+=(delta*.67+vec2(-delta.y,delta.x)*.39)*weight;
   }
   vec3 mint=mix(vec3(.047,.78,.68),vec3(.25,.53,1.),uMode.z);
   vec3 topaz=mix(vec3(1.,.66,.21),vec3(1.,.26,.073),uMode.y);
   vColor=mix(mint,topaz,smoothstep(.57,.91,side*.27+.37*fine+.37*(z+.56)));
   float pulse=.52+.48*cos(roll*4.-2.64*t+z*.71+side*4.);
   bright=(.014+.051*pow(fine,9.))*(.92+1.45*uEnergy)*(.59+1.12*pulse*pulse);
   #ifdef WISP
     bright*=.51;
   #endif
   #ifdef SAND
     bright=(.07+.52*pow(fine,6.))*(.26+.94*pulse)*(.65+.91*uEnergy);
     gl_PointSize=(.8+1.18*h+.98*pow(fine,4.))*uPixel;
   #endif
   #ifdef FRONT
     bright*=.54*smoothstep(.1,.51,abs(x))*(.33+.74*pulse);
   #endif
 #endif
 vAlpha=bright;
 gl_Position=vec4(p.x/uAspect,p.y,0.,1.);
}
