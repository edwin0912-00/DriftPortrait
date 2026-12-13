import {dynamics} from './motion.js'
export function createGL(canvas,points,count,rig){
 const g=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true})
 if(!g)throw Error('WebGL2 недоступний')
 const update=dynamics(points)
 const program=g.createProgram()
 function shader(type,src){
  const s=g.createShader(type);g.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);g.compileShader(s)
  if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s))
  g.attachShader(program,s)
 }
 shader(g.VERTEX_SHADER,`
 layout(location=0) in vec4 face;
 uniform vec4 clock,screen,mouse;
 uniform vec3 view;
 uniform int strideZ;
 layout(location=1) in vec4 flow;
 out vec3 tint;out float light;
 float hash(float n){return fract(sin(n)*43758.5453);}
 void main(){
 float id=float(gl_VertexID),t=clock.x,p=clock.y,mode=clock.z;
 vec3 r=vec3(hash(id*.176),hash(id*.731+8.),hash(id*.313+3.))-.5;
 vec3 q=face.xyz; q.xy+=r.xy*.008;
 float dust=gl_VertexID%strideZ==0?1.:0.;
 float delay=.19*(r.z+.5)+.12*(q.x+.75);
 if(mode==2.)delay=.32*(1.-q.y)+.05*sin(q.x*6.);
 if(mode==4.)delay=.42*(q.x+.75);
 float k=smoothstep(delay,1.,p),u=1.-k;
 float spin=(.13*sin(t*.71)+mouse.x*.11)*(1.-view.z)-.32*u;
 q.x=cos(spin)*q.x+sin(spin)*(q.z+.18);
 q.y+=(mouse.y*.12*(q.z+.2)+.012*sin(t*1.1))*(1.-view.z);
 q.xy*=1.+.025*mouse.z+.006*sin(t*1.6);
 float phase=t*.49+q.y*5.+q.x*3.;
 if(mode==0.)q.xyz+=u*(r*3.+vec3(sin(phase),cos(phase),0.)*.6);
 if(mode==1.)q.xyz+=u*(r*vec3(3.2,1.8,2.)+vec3(.45*sin(phase+r.x),.4*cos(phase),0.));
 if(mode==2.)q.z+=u*.6*sin(phase+p*8.);
 if(mode==3.)q.xy*=1.+u*.34;
 q.xy+=.006*vec2(sin(phase+r.x*3.),cos(phase+r.y*3.));
 q+=flow.xyz;
 bool eye=flow.w<=-2.;
 float lum=eye?(-2.-flow.w):face.w;
 float wave=eye?0.:abs(flow.w);
 bool flash=!eye&&flow.w<0.;
 if(eye)dust=0.;
 float travel=fract(hash(id*.413)+t*(.135+.09*hash(id*1.4)));
 float camera=2.65-.52*exp(-pow(abs(p-.43)*4.,2.))+.07*sin(t*.52);
 if(dust>.5){
   q.z=-2.9+travel*6.35;
   vec2 path=face.xy*.86+r.xy*.78+vec2(.085*sin(t+id),.085*cos(t+id));
   float lane=hash(id*.744);
   // A narrow corridor runs through the optical axis. Nearby paths fan out beyond the frame.
   float endScale=lane<.055?.035:(lane<.22?.28:1.28);
   q.xy=path*mix(1.,endScale,smoothstep(.15,2.50,q.z));
 }
 // Inverse camera orbit around the fixed world origin, before perspective.
 float cy=cos(view.x),sy=sin(view.x),cp=cos(view.y),sp=sin(view.y);
 q.xz=vec2(cy*q.x-sy*q.z,sy*q.x+cy*q.z);
 q.yz=vec2(cp*q.y-sp*q.z,sp*q.y+cp*q.z);
 float depth=camera-q.z;
 float lens=camera/max(.025,depth);
 float nearLight=smoothstep(.15,1.9,q.z);
 float show=dust>.5?smoothstep(0.,.09,travel)*smoothstep(.025,.30,depth):1.;
 q.xy*=lens;
 float shimmer=pow(max(0.,sin(id*131.19+t*5.2)),18.);
 float sparkle=step(.94,hash(id*.729))*shimmer*min(1.,wave*4.+mouse.w*.46);
 vec3 pulse=flash?vec3(.04,.69,1.8):vec3(1.7,.26,.025);
 tint=mix(vec3(.73,.88,1.),pulse,clamp(wave*2.7+sparkle,0.,1.));
 if(dust>.5)tint=vec3(.69,.85,1.);
 float defocus=clock.w*(smoothstep(.15,.7,abs(q.z-.12))*1.6+u*2.)+(mode==3.?u*9.:0.);
 float radius=screen.w*(.76+hash(id*.191)*.53)*(1.+.51*wave+.15*mouse.z)*clamp(lens,.52,15.);
 gl_PointSize=min(88.,radius+defocus+nearLight*radius*.58);
 gl_Position=vec4(q.xy*screen.z/screen.xy,0.,1.);
 if(depth<=.025)gl_Position=vec4(3.,3.,0.,1.);
 float sweep=1.-smoothstep(.0,.32,abs(q.x-(p*2.4-1.1)));
 float shade=.68-.36*q.x+.22*q.z;
 light=(.025+pow(max(0.,lum),1.8))*shade*(1.+r.z*.86)*pow(radius/gl_PointSize,2.)*
 (smoothstep(.0,.18,p)*(.18+.82*k)+sweep*(mode==4.?1.4:.38)*smoothstep(0.,.2,p));
 light*=(1.03+wave*1.65+sparkle*6.)/(1.+dot(flow.xy,flow.xy)*44.+flow.z*3.);
 if(eye)light=lum*lum*1.35;
 if(flash)light+=.72;
 if(sparkle>.28||flash)gl_PointSize*=1.+sparkle*3.+(flash?.52:0.);
 if(dust>.5)light=(.035+.16*face.w)*smoothstep(.0,.13,p)*show*(.65+.65*nearLight);
 }`)
 shader(g.FRAGMENT_SHADER,`
 in vec3 tint;in float light;out vec4 color;
 uniform float gain;
 void main(){vec2 d=gl_PointCoord*2.-1.;color=vec4(tint*light*gain*(.83*exp(-dot(d,d)*4.)+.17*max(0.,1.-dot(d,d))),1.);}`)
 g.linkProgram(program);if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program))
 g.useProgram(program)
 g.uniform1i(g.getUniformLocation(program,'strideZ'),Math.max(3,Math.round(count/360)))
 const b=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b)
 const data=new Float32Array(count*4)
 for(let i=0;i<data.length;i+=points.length)data.set(points.subarray(0,data.length-i),i)
 g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);g.vertexAttribPointer(0,4,g.FLOAT,false,0,0);g.enableVertexAttribArray(0)
 const motion=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,motion)
 g.bufferData(g.ARRAY_BUFFER,points.byteLength,g.DYNAMIC_DRAW)
 g.vertexAttribPointer(1,4,g.FLOAT,false,0,0);g.enableVertexAttribArray(1)
 g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE)
 const [clock,screen,mouse,gain]=['clock','screen','mouse','gain'].map(n=>g.getUniformLocation(program,n))
 const cameraUniform=g.getUniformLocation(program,'view')
 return ({t,p,mode,optical,touch,bass=0,beat,glint=0,view})=>{
  const w=canvas.width,h=canvas.height,s=Math.min(w*1.41,h*1.19),size=Math.max(1.65,Math.min(5.6,s*.70/Math.sqrt(count)))
  const {data,x,y}=update(t,touch,bass,beat,w/s,h/s,view,p)
  g.uniform3f(cameraUniform,view?.yaw||0,view?.pitch||0,view?.mix||0)
  g.bufferSubData(g.ARRAY_BUFFER,0,rig?rig(data,t,view):data)
  g.viewport(0,0,w,h);g.clear(g.COLOR_BUFFER_BIT)
  g.uniform4f(clock,t,p,mode,+optical);g.uniform4f(screen,w,h,s,size);g.uniform4f(mouse,x,y,bass,glint)
  g.uniform1f(gain,Math.min(4.3,2.3*s*s/count/size/size))
  g.drawArrays(g.POINTS,0,count)
 }
}
