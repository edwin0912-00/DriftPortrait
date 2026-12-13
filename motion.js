// One gesture model for both renderers. Position is in canvas NDC with Y up.
export function contact(canvas,unlock){
 const state={x:0,y:0,held:false,hover:false,serial:0}
 let pointer=null
 canvas.style.touchAction='none'
 function locate(e){
  const box=canvas.getBoundingClientRect()
  state.x=2*(e.clientX-box.left)/box.width-1
  state.y=1-2*(e.clientY-box.top)/box.height
 }
 canvas.onpointerdown=e=>{
  if(pointer!==null)return
  pointer=e.pointerId
  canvas.setPointerCapture(pointer)
  locate(e);state.held=true;state.serial++;unlock?.()
 }
 canvas.onpointermove=e=>{
  if(pointer!==null&&e.pointerId!==pointer)return
  locate(e);state.hover=e.pointerType==='mouse'&&!state.held
 }
 function release(e){
  if(e.pointerId!=null&&pointer!==e.pointerId)return
  pointer=null;state.held=state.hover=false
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=release
 canvas.onpointerleave=()=>{state.hover=false}
 window.addEventListener('blur',release)
 return state
}

export function soundtrack(url){
 const audio=new Audio()
 audio.loop=true
 if(url)audio.src=url
 let ctx,meter,low=0,avg=0,last=-1,blob
 const bins=new Uint8Array(512)
 function start(){
  if(!audio.src)return
  if(!ctx){
   ctx=new AudioContext()
   meter=ctx.createAnalyser();meter.fftSize=1024;meter.smoothingTimeConstant=.48
   ctx.createMediaElementSource(audio).connect(meter).connect(ctx.destination)
  }
  ctx.resume().catch(()=>{});audio.play().catch(()=>{})
 }
 return {audio,start,load(file){
  if(blob)URL.revokeObjectURL(blob)
  audio.src=blob=URL.createObjectURL(file);start()
 },sample(t){
  if(!meter||audio.paused||ctx.state!=='running')return {bass:0,beat:false,level:0}
  meter.getByteFrequencyData(bins)
  const raw=(bins[1]+bins[2]+bins[3]+bins[4])/1020
  avg+=.028*(raw-avg)
  low+=(raw-low)*(raw>low?.42:.13)
  const beat=low>avg+.054&&low>.15&&t-last>.54
  if(beat)last=t
  return {bass:Math.min(1,low*.38+Math.max(0,low-avg)*4),beat,level:Math.max(...bins)}
 }}
}

// Persistent per-particle offsets, velocity and light pulse. The portrait stays immutable.
export function dynamics(points){
 const data=new Float32Array(points.length),velocity=new Float32Array(points.length)
 let prev=-1,serial=0,pressed=false,lastPulse=-2,ox=0,oy=0,tx=0,ty=0
 const waves=[]
 return (t,touch={},bass=0,beat=false,aspectX=1,aspectY=1)=>{
  if(t<prev){data.fill(0);velocity.fill(0);waves.length=0;lastPulse=-2;prev=-1}
  const dt=prev<0?1/60:Math.min(.04,Math.max(0,t-prev))
  prev=t
  const down=touch.held,press=touch.serial&&serial!==touch.serial
  const x=(touch.x||0)*aspectX,y=(touch.y||0)*aspectY
  if(press){serial=touch.serial;tx=x;ty=y}
  const follow=1-Math.exp(-dt*20)
  tx+=(x-tx)*follow;ty+=(y-ty)*follow
  const force=down?1:touch.hover?.32:0
  const release=pressed&&!down
  if(press||release||(down&&t-lastPulse>.54)){
   waves.unshift({x:tx,y:ty,time:t,power:release?.85:1});lastPulse=t
  }else if(beat||t-lastPulse>2.65){
   waves.unshift({x:.26*Math.sin(t*1.6),y:.33*Math.cos(t),time:t,power:beat?.5:.32});lastPulse=t
  }
  pressed=down
  waves.length=Math.min(3,waves.length)
  while(waves.length&&t-waves.at(-1).time>1.06)waves.pop()
  for(const w of waves){w.radius=(t-w.time)*.55;w.strength=w.power*(1-w.radius/.59)}
  ox+=((force?touch.x:0)-ox)*(1-Math.exp(-dt*4))
  oy+=((force?touch.y:0)-oy)*(1-Math.exp(-dt*4))
  for(let i=0;i<points.length;i+=4){
   const px=points[i],py=points[i+1],dx=data[i],dy=data[i+1]
   const rx=tx-px-dx,ry=ty-py-dy,r2=rx*rx+ry*ry
   const pull=force*Math.max(0,1-r2/.105)**3
   const stiffness=13+(i%29)*.24
   const magnet=pull*(30+i%17)
   const orbit=.48+.31*Math.min(1,r2*35)
   const damping=5.1+pull*7
   const vx=velocity[i]+dt*(magnet*(rx-orbit*ry)-stiffness*dx-damping*velocity[i])
   const vy=velocity[i+1]+dt*(magnet*(ry+orbit*rx)-stiffness*dy-damping*velocity[i+1])
   velocity[i]=vx;velocity[i+1]=vy
   data[i]=dx+dt*vx;data[i+1]=dy+dt*vy
   let wave=0
   for(let j=0;j<waves.length;j++){
    const w=waves[j],a=px-w.x,b=py-w.y
    const band=Math.max(0,1-Math.abs(Math.sqrt(a*a+b*b)-w.radius)/.061)
    wave+=band*band*(3-2*band)*w.strength
   }
   const vz=velocity[i+2]+dt*(5*pull+wave*8-22*data[i+2]-6*velocity[i+2])
   velocity[i+2]=vz;data[i+2]+=vz*dt
   const glow=Math.min(1,wave+.19*pull+.024*bass)
   data[i+3]+=(glow-data[i+3])*Math.min(1,dt*(glow>data[i+3]?44:16))
  }
  return {data,x:ox,y:oy}
 }
}
