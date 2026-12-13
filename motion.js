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
 let prev=-1,serial=0,pressed=false,lastPulse=-2,flash=-10,ox=0,oy=0,tx=0,ty=0
 const waves=[]
 return (t,touch={},bass=0,beat=false,aspectX=1,aspectY=1,view,p=1)=>{
  if(t<prev){data.fill(0);velocity.fill(0);waves.length=0;lastPulse=-2;prev=-1}
  const dt=prev<0?1/60:Math.min(.04,Math.max(0,t-prev))
  prev=t
  const down=touch.held,press=touch.serial&&serial!==touch.serial
  const x=(touch.x||0)*aspectX,y=(touch.y||0)*aspectY
  const yaw=view?.yaw||0,pitch=view?.pitch||0
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  const camera=2.65-.52*Math.exp(-(((p-.43)*4)**2))+.07*Math.sin(t*.52)
  // Back-project the touch ray to the plane through the orbit center.
  const rz=cy*(cp+sp*y/camera)+sy*x/camera
  const distance=camera*cy*cp/Math.max(.15,rz)
  const wx=camera*sy*cp+distance*(cy*x/camera-sy*(cp+sp*y/camera))
  const wy=camera*sp+distance*(cp*y/camera-sp)
  if(press){serial=touch.serial;tx=wx;ty=wy;flash=t}
  const follow=1-Math.exp(-dt*20)
  tx+=(wx-tx)*follow;ty+=(wy-ty)*follow
  const force=down?1:touch.hover?.32:0
  const release=pressed&&!down
  if(press||(release&&t-lastPulse>.38)||(down&&t-lastPulse>1.45)){
   waves.unshift({x:tx,y:ty,time:t,power:release?.64:1});lastPulse=t;touch.onWave?.(waves[0].power)
  }else if(!down&&t-lastPulse>2.9&&(beat||t-lastPulse>4.6)){
   waves.unshift({x:.26*Math.sin(t*.8),y:.27*Math.cos(t*.55),time:t,power:beat?.32:.21});lastPulse=t;touch.onWave?.(waves[0].power)
  }
  pressed=down
  waves.length=Math.min(4,waves.length)
  while(waves.length&&t-waves.at(-1).time>2.95)waves.pop()
  for(const w of waves){
   const age=(t-w.time)/3
   w.radius=.36*(1-(1-age)**1.55)
   w.strength=w.power*(1-age)**1.55
  }
  ox+=((force?touch.x:0)-ox)*(1-Math.exp(-dt*4))
  oy+=((force?touch.y:0)-oy)*(1-Math.exp(-dt*4))
  for(let i=0;i<points.length;i+=4){
   const px=points[i],py=points[i+1],dx=data[i],dy=data[i+1]
   const rx=tx-px-dx,ry=ty-py-dy,r2=rx*rx+ry*ry
   const pull=force*Math.max(0,1-r2/.075)**3
   const stiffness=9+(i%29)*.18
   const magnet=pull*(30+i%17)
   const orbit=.48+.31*Math.min(1,r2*35)
   const damping=4.25+pull*7
   const vx=velocity[i]+dt*(magnet*(rx-orbit*ry)-stiffness*dx-damping*velocity[i])
   const vy=velocity[i+1]+dt*(magnet*(ry+orbit*rx)-stiffness*dy-damping*velocity[i+1])
   velocity[i]=vx;velocity[i+1]=vy
   data[i]=dx+dt*vx;data[i+1]=dy+dt*vy
   let wave=0
   for(let j=0;j<waves.length;j++){
    const w=waves[j],a=px-w.x,b=py-w.y
    const rr=a*a+b*b
    if(rr>.18)continue
    const d=Math.sqrt(rr)-w.radius
    const band=Math.max(0,1-Math.abs(d)/.034)
    const wake=Math.max(0,1-Math.abs(d+.075)/.062)
    wave+=(band*band*(3-2*band)+.26*wake*wake)*w.strength
   }
   const vz=velocity[i+2]+dt*(3*pull+wave*3.4-14*data[i+2]-4.4*velocity[i+2])
   velocity[i+2]=vz;data[i+2]+=vz*dt
   const glow=Math.min(1,wave+.16*pull+.012*bass)
   const prior=Math.abs(data[i+3])
   const pulse=prior+(glow-prior)*Math.min(1,dt*(glow>prior?28:5.2))
   const star=t-flash<.12&&r2<.003
   data[i+3]=star?-Math.max(.5,pulse):pulse
  }
  return {data,x:ox,y:oy}
 }
}
