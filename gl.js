export function createGL(canvas,points,count){
 const g=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true})
 if(!g)throw Error('WebGL2 недоступний')
 const program=g.createProgram()
 function shader(type,src){
  const s=g.createShader(type);g.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);g.compileShader(s)
  if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s))
  g.attachShader(program,s)
 }
 shader(g.VERTEX_SHADER,`
 layout(location=0) in vec4 face;
 uniform vec4 clock,screen,mouse;
 out float light;
 float hash(float n){return fract(sin(n)*43758.5453);}
 void main(){
 float id=float(gl_VertexID),t=clock.x,p=clock.y,mode=clock.z;
 vec3 r=vec3(hash(id*.176),hash(id*.731+8.),hash(id*.313+3.))-.5;
 vec3 q=face.xyz; q.xy+=r.xy*.008;
 float dust=step(.949,r.z+.5);
 float delay=.19*(r.z+.5)+.12*(q.x+.75);
 if(mode==2.)delay=.32*(1.-q.y)+.05*sin(q.x*6.);
 if(mode==4.)delay=.42*(q.x+.75);
 float k=smoothstep(delay,1.,p),u=1.-k;
 float spin=.08*sin(t*.71)+mouse.x*.19-.32*u;
 q.x=cos(spin)*q.x+sin(spin)*(q.z+.18);
 q.y+=mouse.y*.12*(q.z+.2)+.012*sin(t*1.1);
 q.xy*=1.+.025*mouse.z+.006*sin(t*1.6);
 vec2 delta=q.xy-mouse.xy*screen.xy/screen.z;
 q.xy+=delta*exp(-dot(delta,delta)*16.)*.13*mouse.w;
 float phase=t*.9+q.y*5.+q.x*3.;
 if(mode==0.)q.xyz+=u*(r*3.+vec3(sin(phase),cos(phase),0.)*.6);
 if(mode==1.)q.xyz+=u*(r*vec3(3.2,1.8,2.)+vec3(.45*sin(phase+r.x),.4*cos(phase),0.));
 if(mode==2.)q.z+=u*.6*sin(phase+p*8.);
 if(mode==3.)q.xy*=1.+u*.34;
 q.xy+=.014*vec2(sin(phase+r.x*3.),cos(phase+r.y*3.));
 q.xy+=dust*(r.xy*vec2(3.,1.4)+vec2(.17*sin(t*.6+id),.15*cos(t*.5+id)));
 float defocus=clock.w*(smoothstep(.15,.7,abs(q.z-.12))*1.6+u*2.)+(mode==3.?u*9.:0.);
 float radius=screen.w;
 gl_PointSize=radius+defocus+dust*2.;
 gl_Position=vec4(q.xy*screen.z/screen.xy,0.,1.);
 float sweep=1.-smoothstep(.0,.32,abs(q.x-(p*2.4-1.1)));
 float shade=.68-.36*q.x+.22*q.z;
 light=(.025+pow(face.w,1.8))*shade*(1.+r.z*.86)*pow(radius/gl_PointSize,2.)*
 (smoothstep(.0,.18,p)*(.18+.82*k)+sweep*(mode==4.?1.4:.38)*smoothstep(0.,.2,p));
 light*=mix(1.,.52,dust)*1.08;
 }`)
 shader(g.FRAGMENT_SHADER,`
 in float light;out vec4 color;
 uniform float gain;
 void main(){vec2 d=gl_PointCoord*2.-1.;color=vec4(vec3(.79,.9,1.)*light*gain*max(0.,1.-dot(d,d)),1.);}`)
 g.linkProgram(program);if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program))
 g.useProgram(program)
 const b=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,b)
 const data=new Float32Array(count*4)
 for(let i=0;i<data.length;i+=points.length)data.set(points.subarray(0,data.length-i),i)
 g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);g.vertexAttribPointer(0,4,g.FLOAT,false,0,0);g.enableVertexAttribArray(0)
 g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE)
 const [clock,screen,mouse,gain]=['clock','screen','mouse','gain'].map(n=>g.getUniformLocation(program,n))
 return ({t,p,mode,optical,x,y,bass,active})=>{
  const w=canvas.width,h=canvas.height,s=Math.min(w*.86,h*.94),size=Math.max(1.7,Math.min(4.5,s*.57/Math.sqrt(count)))
  g.viewport(0,0,w,h);g.clear(g.COLOR_BUFFER_BIT)
  g.uniform4f(clock,t,p,mode,+optical);g.uniform4f(screen,w,h,s,size);g.uniform4f(mouse,x,y,bass,+active)
  g.uniform1f(gain,Math.min(3.9,1.55*s*s/count/size/size))
  g.drawArrays(g.POINTS,0,count)
 }
}
