// All materials work in display RGB. Analytic light falloff avoids a full-screen blur.
export const common = `
uniform sampler2D tex;
uniform float clock,quality;
uniform vec3 tint;
varying vec2 st;
float noise(vec2 x){return texture2D(tex,(x+.5)/256.).r;}
float n3(vec3 p){
 vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 vec2 uv=i.xy+vec2(37.,17.)*i.z+f.xy;
 return mix(noise(uv),noise(uv+vec2(37.,17.)),f.z);
}
float fb(vec3 p){
 float val=0.,amp=.53;
 for(int i=0;i<7;i++){
 val+=amp*n3(p);p=p.yzx*2.09+vec3(34.2,83.1,173.2);amp*=.51;
 if(float(i)>quality+2.)break;
 }
 return val;
}
float sat(float x){return clamp(x,0.,1.);}
mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
`;
export const surfaceVertex = `
varying vec2 st;
varying vec3 coord,N;
void main(){st=uv;coord=position;N=normalMatrix*normal;
gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
export const star =
  common +
  `
varying vec3 coord,N;
void main(){
 vec3 p=normalize(coord);
 float t=clock*.05;
 float mu=max(normalize(N).z,0.);
 float conv=fb(p*5.+vec3(t,.0,-t));
 float spots=fb(p*15.+conv*3.-t);
 float cells=fb(p*47.+vec3(conv,spots,conv)*5.+t);
 float fine=n3(155.*p+t*2.);
 float dark=smoothstep(.68,.82,spots);
 float heat=clamp(.56+.58*(conv-.5)+.74*(cells-.5)+.28*(fine-.5)+.5*(spots-.5)-.68*dark,.0,1.);
 float limb=.55+.45*pow(mu,.56);
 vec3 low=pow(tint,vec3(2.42)), high=mix(tint,vec3(1.),.43);
 vec3 col=mix(low,high,smoothstep(.12,.85,heat))*limb;
 col+=tint*.15+vec3(.12)*smoothstep(.47,.76,heat);
 col+=.38*high*pow(1.-mu,4.);
 gl_FragColor=vec4(col,1.);
}`;
export const quad = `varying vec2 st;void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export const halo =
  common +
  `
uniform float bloom;
void main(){
 vec2 p=st*6.;float r=length(p);if(r>=6.||r<.94)discard;
 float a=atan(p.y,p.x),d=max(0.,r-1.);
 vec2 dir=p/r;
 float f=noise(dir*45.+clock*.15);
 float wisps=noise(dir*140.+vec2(r*1.9-clock*.5,1.));
 float activity=(f*.65+wisps*.35);
 float fog=.31*exp(-1.33*d)+.08*exp(-.57*d);
 float plumes=(.2+.72*activity)*exp(-d*(7.+9.*(1.-activity)))+.10*wisps*exp(-3.*d);
 float loop=0.;
 if(r<1.35&&quality>0.){
 float arc=fb(vec3(dir*19.,r*10.-clock*.22));
 loop=.48*smoothstep(.64,.79,arc)*exp(-d*6.);
 }
 float rays=.042*exp(-1.6*d)*pow(f,3.);
 vec3 c=pow(tint,vec3(1.55))*(fog*bloom+plumes+rays+loop)+.35*tint*exp(-d*52.);
 gl_FragColor=vec4(c*(1.-smoothstep(3.,6.,r))*smoothstep(.94,1.,r),1.);
}`;
export const planet =
  common +
  `
uniform vec3 sun;
uniform float kind,phase;
uniform sampler2D mapTex;
varying vec3 coord,N;
void main(){
 vec3 n=normalize(N),p=normalize(coord);
 float light=dot(n,normalize(sun));
 float rim=pow(1.-max(0.,n.z),3.);
 vec3 col=tint;
 float f=fb(6.*p);
 float detail=fb(38.*p+4.*f);
 float clouds=0.;
 if(kind==7.){
 float land=texture2D(mapTex,st).a;
 float desert=smoothstep(.07,.28,abs(p.y))*(1.-smoothstep(.42,.62,abs(p.y)));
 vec3 rock=mix(vec3(.12,.27,.13),vec3(.74,.55,.33),sat(desert+f*.72-.32));
 rock*=.58+detail*.8;
 col=mix(vec3(.018,.105,.26)+vec3(.02,.09,.15)*f,rock,land);
 col=mix(col,vec3(.86,.94,.99),smoothstep(.88,.98,abs(p.y)+.06*detail));
 vec3 q=p;q.xz=rot(phase)*q.xz;q.xz=rot(.6*f+.32*sin(q.y*8.))*q.xz;
 clouds=smoothstep(.46,.72,fb(q*7.+fb(q*4.)*2.5)+.18*(detail-.5));
 col=mix(col,vec3(.98),clouds*.94);
 col+=.36*pow(max(0.,dot(reflect(-normalize(sun),n),vec3(0,0,1))),35.)*(1.-land);
 }else if(kind>=10.&&kind<=13.||kind==6.){
 float y=p.y+.033*(detail-.5)+.045*(f-.5);
 float bands=sin(y*37.)*.19+noise(vec2(y*48.,3.))*.72+.19*sin(y*193.);
 if(kind==10.){
 col=mix(vec3(.56,.27,.13),vec3(.99,.89,.75),sat(.22+.84*bands+.45*f));
 float d=length((p.xy-vec2(.16,-.33))*vec2(5.7,12.));
 if(p.z>.0)col=mix(col,vec3(.81,.32,.14)+.19*sin(d*17.+f*9.),1.-smoothstep(.68,1.28,d));
 }else col*=.72+.24*bands+.24*f;
 if(kind==11.&&quality>0.)col*=1.-.32*smoothstep(.05,.06,abs(p.y))*(1.-smoothstep(.19,.23,abs(p.y)))*step(.0,p.y);
 }else{
 col*=.38+f*.71+detail*.55;
 if(kind==9.)col=mix(col,vec3(1.),smoothstep(.88,.96,abs(p.y)+.1*f));
 if(kind==5.||kind==8.)col*=.73+.44*noise(st*440.);
 }
 col*=.052+1.16*pow(max(light,0.),.69);
 vec3 air=kind==7.?vec3(.29,.65,1.):tint*.52;
 if(kind!=5.&&kind!=8.)col+=air*rim*(.08+.86*smoothstep(-.25,.55,light));
 gl_FragColor=vec4(col,1.);
}`;
export const ring =
  common +
  `
varying vec3 coord,N;
uniform vec3 sun;
void main(){
 float r=length(coord.xy),s=noise(vec2(r*210.,5.));
 float band=step(1.45,r)*.44+.18+.2*sin(r*55.);
 float gap=(1.-smoothstep(1.92,1.94,r)+smoothstep(1.99,2.,r));
 vec3 c=mix(vec3(.49,.38,.26),vec3(1.,.9,.71),s);
 gl_FragColor=vec4(c,clamp(band+.35*s,.0,.92)*gap*smoothstep(1.18,1.3,r)*(1.-smoothstep(2.26,2.33,r)));
}`;
export const black =
  common +
  `
uniform float slope;
float disc(vec2 p,float radius){
 float a=atan(p.y,p.x),r=length(p);
 float warp=a+4.*log(r+.001)-clock*1.2/(.15+r);
 vec3 q=vec3(cos(warp)*2.,sin(warp)*2.,r*31.);
 return (.22+1.12*fb(q)+.36*noise(vec2(77.*r,3.+clock*.08)))*(.9+.32*cos(a))*exp(-max(0.,radius-1.12)*.88);
}
void main(){
 vec2 p=rot(-.18)*st*5.5;
 float r=length(p),a=atan(p.y,p.x),b=abs(r-1.);
 float tilt=.09+.26*slope;
 float bent=exp(-p.x*p.x*.61);
 vec2 q=vec2(p.x,(p.y-bent*(p.y>0.?1.05:-.84))/tilt);
 float h=length(q);
 float far=disc(q,h)*smoothstep(1.,1.14,h)*(1.-smoothstep(3.4,4.45,h));
 far*=smoothstep(.985,1.025,r);
 float hot=far+(.23*exp(-b*5.)+1.12*exp(-b*88.))*smoothstep(.95,1.,r);
 vec2 front=vec2(p.x,(p.y+.15*bent)/tilt);
 float d=length(front);
 hot+=disc(front,d)*smoothstep(1.05,1.24,d)*(1.-smoothstep(3.2,4.3,d))*(1.-smoothstep(-.09,.19,front.y));
 hot+=.085*exp(-abs(p.y)*5.-abs(p.x)*.69)*smoothstep(.92,1.,r);
 vec3 col=vec3(1.,.46,.14)*hot+vec3(.65,.78,.65)*pow(hot,3.)*.34;
 gl_FragColor=vec4(col,max(1.-smoothstep(.98,1.025,r),sat(2.9*hot)));
}`;
export const dust =
  common +
  `
void main(){
 vec2 uv=st*vec2(3.14159,1.570795);
 vec3 p=vec3(cos(uv.x)*cos(uv.y),sin(uv.y),sin(uv.x)*cos(uv.y));
 p.xy=rot(.48)*p.xy;
 float f=fb(p*7.),h=fb(p*27.+vec3(2.*f)),fine=fb(p*135.+f*5.);
 float band=exp(-abs(p.y+.19+.28*(f-.5))*4.8);
 float clouds=smoothstep(.25,.8,.55*h+.28*f+.23*fine);
 float dark=smoothstep(.38,.68,fb(p*14.+h*3.));
 vec3 color=mix(vec3(.10,.26,.53),vec3(.46,.33,.29),smoothstep(.4,.64,f));
 color*=band*clouds*(.98-.90*dark)*.38;
 gl_FragColor=vec4(vec3(.008,.015,.037)+color+vec3(.015,.025,.048)*band,1.);
}`;
