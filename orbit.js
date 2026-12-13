const rad=Math.PI/180
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]

// DeviceOrientation uses intrinsic Z-X'-Y'' rotations. Work with the screen
// normal so heading wrap and a vertical handset don't jump between Euler angles.
export function basis({alpha,beta,gamma}){
 if(!Number.isFinite(beta)||!Number.isFinite(gamma))return null
 const a=(alpha??0)*rad,b=beta*rad,g=gamma*rad
 const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g)
 return [
  [ca*cg-sa*sb*sg,sa*cg+ca*sb*sg,-cb*sg],
  [-sa*cb,ca*cb,sb],
  [ca*sg+sa*sb*cg,sa*sg-ca*sb*cg,cb*cg]
 ]
}
export function angles(ref,pose,screenAngle=0){
 const n=pose[2],x=dot(ref[0],n),y=dot(ref[1],n),z=Math.max(.001,dot(ref[2],n))
 const s=Math.sin(screenAngle*rad),c=Math.cos(screenAngle*rad)
 const limit=(v,max)=>Math.max(-max*rad,Math.min(max*rad,Math.atan2(v,z)))
 return [limit(c*x-s*y,25),limit(s*x+c*y,15)]
}
export function orbit(canvas,params,signal){
 const view={yaw:0,pitch:0,mix:0}
 let ref,pose,last=0,requesting=false,enabled=false,previousTap=-Infinity,timer
 let target=[0,0]
 const angle=()=>screen.orientation?.angle??window.orientation??0
 const reset=()=>{ref=pose;target=[0,0]}
 const status=s=>{canvas.dataset.motion=s}
 const receive=e=>{
  const sample=basis(e)
  if(!sample)return
  clearTimeout(timer)
  pose=sample
  if(!ref)reset()
  target=angles(ref,pose,angle())
  enabled=true;status('active')
 }
 async function start(){
  if(requesting||enabled||params.get('gyro')==='off')return
  const sensor=window.DeviceOrientationEvent
  if(!sensor||!window.isSecureContext){status('unavailable');return}
  requesting=true
  try{
   if(typeof sensor.requestPermission==='function'&&await sensor.requestPermission()!=='granted'){
    status('denied');return
   }
   status('waiting')
   if(signal?.aborted)return
   window.addEventListener('deviceorientation',receive,{signal})
   timer=setTimeout(()=>{if(!enabled)status('unavailable')},3000)
  }catch{status('denied')}
 }
 const activate=()=>{
  const now=performance.now()
  if(enabled&&now-previousTap<330)reset()
  previousTap=now
  start()
 }
 // Click is a trusted activation on iOS, including touch taps.
 canvas.addEventListener('click',activate,{signal})
 canvas.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch'&&!window.DeviceOrientationEvent?.requestPermission)start()
 },{signal})
 signal?.addEventListener('abort',()=>clearTimeout(timer))
 const rebase=()=>{pose=ref=null;reset()}
 screen.orientation?.addEventListener('change',rebase,{signal})
 window.addEventListener('orientationchange',rebase,{signal})
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)rebase()},{signal})
 return now=>{
  const dt=Math.max(0,Math.min(.08,(now-last)/1000))
  last=now
  const k=1-Math.exp(-dt*8)
  view.yaw+=(target[0]-view.yaw)*k
  view.pitch+=(target[1]-view.pitch)*k
  view.mix+=((enabled?1:0)-view.mix)*k
  return view
 }
}
