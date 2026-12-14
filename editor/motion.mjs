export const TAU=Math.PI*2;
export const forms=Array.from({length:128},(_,id)=>({id,name:'Портрет '+(id+1),parameters:Array.from({length:8},(_,k)=>Math.sin(id*(.73+k*.191)+k*1.7))}));
export const keys=Array.from({length:200},(_,i)=>(i*49)%128);
export const manifest={forms,keys,keySeconds:3,duration:600,scope:'One reconstructed portrait only',interpolation:'Periodic Catmull–Rom, C1; no per-key easing/holds'};
export function sampleKey(seconds,override=-1){
  const t=((seconds%600)+600)%600/3,index=Math.floor(t),x=t-index;
  if(override>=0)return {index,id:override,parameters:forms[override].parameters.slice()};
  const at=n=>forms[keys[(index+n+200)%200]].parameters;
  const a=at(-1),b=at(0),c=at(1),d=at(2);
  return {index,id:keys[index],parameters:b.map((v,k)=>.5*((2*v)+(-a[k]+c[k])*x+(2*a[k]-5*v+4*c[k]-d[k])*x*x+(-a[k]+3*v-3*c[k]+d[k])*x*x*x))};
}
export function audioTimeline(current,previous,epoch,duration=24){if(current+duration/2<previous)epoch+=duration;return {epoch,time:epoch+current};}
export function waveStep(state,positions,edges){
  return state.map((s,i)=>{
    let lap=0;
    for(const j of edges[i]){const d=Math.abs(positions[j]-positions[i]);if(d>.025)continue;lap+=(state[j][0]-s[0])*Math.min(1,.008/Math.max(d,.004))**2;}
    const velocity=(s[1]+lap*.16)*.994;
    return [(s[0]+velocity)*.999,velocity];
  });
}
export const positionGLSL=`
uniform sampler2D frontGeometry,backGeometry;
uniform float clock,spread,flock,restOnly;
uniform vec4 motionStyle;
uniform vec3 motionClocks;
uniform vec4 controlsA,controlsB;
uniform float particleLayers,bassDepthDelay;
uniform vec4 motionAxes,bassState;
float rand(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return float(x)/4294967296.0;}
ivec2 address(int id){return ivec2(id%1024,id/1024);}
vec4 geometry(sampler2D t,vec2 uv){vec2 q=clamp(uv*255.0,vec2(0),vec2(254.999));ivec2 a=ivec2(q);vec2 f=fract(q);return mix(mix(texelFetch(t,a,0),texelFetch(t,a+ivec2(1,0),0),f.x),mix(texelFetch(t,a+ivec2(0,1),0),texelFetch(t,a+ivec2(1,1),0),f.x),f.y);}
vec4 restPosition(int id){
  int layer=id/65536;uint seed=uint(id);vec2 cell=vec2(id%256,(id/256)%256);
  vec2 uv=(cell+vec2(rand(seed*7u+19u)-.5,rand(seed*7u+37u)-.5))/255.0;
  vec4 a=geometry(frontGeometry,uv),b=geometry(backGeometry,uv);
  float thickness=max(0.0,a.z-b.z);
  float skinLayers=particleLayers*.5;
  float depth=float(layer)<skinLayers?min(float(layer)/max(1.0,skinLayers-1.0)*.028,thickness*.45):thickness*(float(layer)-skinLayers+1.0)/skinLayers;
  return vec4(a.xy,(a.z-depth+.2)*motionAxes.w-.2,step(.92,a.w));
}
vec4 position(int id){
  vec4 r=restPosition(id);if(restOnly>.5)return r;
  vec3 p=r.xyz;uint seed=uint(id);float phase=rand(seed*19u+73u)*6.28318530718;
  float t=motionClocks.y*6.28318530718/600.0,micro=motionClocks.x*6.28318530718/600.0,cycle=clock*6.28318530718/24.0;
  phase=mix(phase,r.y*8.0+r.x*4.0,motionStyle.w);
  float band=p.y*3.5+p.x*2.4+controlsA.x*.28;
  float wave=.5-.5*cos(cycle-band);
  float opened=spread*wave*wave;
  float family=floor(rand(seed*23u+41u)*5.0);
  float strand=p.x*(190.0+family*33.0)+sin(p.y*6.0+cycle*.04)*5.0+sin(p.y*37.0)*1.3;
  p+=vec3(sin(strand),cos(strand)*.36,sin(strand*1.13))*.0018*motionStyle.z;
  p+=vec3(sin(micro*float(59+id%31)+phase),sin(micro*float(71+id%37)+phase*1.7),cos(micro*float(41+id%43)+phase*.9))*.0038*motionStyle.x;
  vec3 current=vec3(sin(r.y*5.1+t*11.0+controlsA.y),cos(r.x*4.4+t*17.0+controlsB.x),sin(r.x*3.0-r.y*4.2+t*13.0));
  current+=.30*vec3(sin(r.y*19.0+t*23.0),sin(r.z*13.0+r.x*7.0+t*19.0),cos(r.y*16.0+t*29.0));
  vec3 normal=normalize(r.xyz+vec3(0,0,.7));
  p+=opened*(current*(.34+.10*controlsA.z)*motionStyle.y+normal*(.12+.05*controlsA.w));
  float twist=opened*(r.y*.62+controlsB.y*.16);
  p.xz=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*p.xz;
  p.xy+=vec2(sin(t*7.0+r.y*3.0),cos(t*9.0+r.x*2.0))*(.008+.005*controlsB.z);
  // Flock-like deformation still has this portrait as every point's home.
  float group=floor((r.y+1.3)*9.0)*.7+floor((r.x+.9)*7.0)*.53;
  p+=flock*(.12+.55*opened)*vec3(sin(group+t*19.0),cos(group*.7+t*23.0)*.5,sin(group*.8-t*17.0)*.7);
  p+=flock*.012*vec3(sin(phase+t*31.0),cos(phase+t*37.0),sin(phase*.4-t*41.0));
  p=r.xyz+(p-r.xyz)*motionAxes.xyz;
  float age=max(0.0,bassState.y-float(id/65536)/max(1.0,particleLayers-1.0)*bassDepthDelay);
  float breath=bassState.x*pow(1.0-exp(-age/max(.02,bassState.z)),2.0)*exp(-age/max(.15,bassState.w));
  p=(p+vec3(0,0,.2))*(1.0+breath)-vec3(0,0,.2);
  return vec4(p,r.w);
}
`;
