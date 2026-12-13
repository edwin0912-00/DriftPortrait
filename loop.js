// The four original buses plus three performance parts share a sample clock.
// No completed master is loaded in interactive mode.
const names=['bed','space','pulse','bowl','turn','touch','tail']
const clamp=x=>Math.min(1,Math.max(0,x))
export function loop(original=false){
 const urls=original?{original:'ambient.wav'}:Object.fromEntries(names.map(n=>[n,'parts/'+n+'.flac']))
 let ctx,analyser,epoch=0,avg=0,low=0,last=-1,highAvg=0,glint=0,bytes=0
 let prior,activity=0,downUntil=-1,tailAt=-10,tailPower=0,previousSerial=0
 const bins=new Uint8Array(512),parts={},voices=new Set()
 function start(){
  if(!ctx){
   ctx=new AudioContext()
   analyser=ctx.createAnalyser();analyser.fftSize=1024;analyser.smoothingTimeConstant=.48
   const limiter=ctx.createDynamicsCompressor()
   limiter.threshold.value=-6;limiter.knee.value=3;limiter.ratio.value=8
   limiter.attack.value=.003;limiter.release.value=.28
   analyser.connect(limiter).connect(ctx.destination)
   Promise.all(Object.entries(urls).map(async([name,url])=>{
    const response=await fetch(new URL(url,import.meta.url))
    if(!response.ok)throw Error('Missing audio: '+url)
    const raw=await response.arrayBuffer()
    bytes+=raw.byteLength
    const buffer=await ctx.decodeAudioData(raw)
    if(Math.abs(buffer.duration-24)>.0001)throw Error('Invalid loop length: '+name)
    const gain=ctx.createGain(),pan=ctx.createStereoPanner()
    gain.connect(pan).connect(analyser)
    parts[name]={buffer,gain,pan}
   })).then(play).catch(e=>{
    const el=document.querySelector('#error,output')
    if(el)el.textContent=e.message
    console.error(e)
   })
  }
  ctx.resume().catch(()=>{})
 }
 function play(){
  const when=ctx.currentTime+.035
  for(const node of voices)node.stop()
  voices.clear()
  const initial={original:1,bed:1,space:.64,pulse:.78,bowl:1,turn:0,touch:0,tail:0}
  for(const [name,bus] of Object.entries(parts)){
   bus.src?.stop(when)
   const s=ctx.createBufferSource()
   s.buffer=bus.buffer;s.loop=true;s.loopEnd=bus.buffer.duration
   bus.gain.gain.cancelScheduledValues(ctx.currentTime)
   bus.gain.gain.setValueAtTime(initial[name],when)
   s.connect(bus.gain);s.start(when);bus.src=s
  }
  epoch=when;last=-1;prior=null;activity=0;previousSerial=0;downUntil=-1;tailAt=-10
 }
 // The attack is a short excerpt from the tuned bowl part at its own onset.
 // It answers even a tap between two beats without shifting the running loop.
 function attack(x,y){
  const at=Math.max(epoch,ctx.currentTime)
  const s=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner()
  s.buffer=parts.touch.buffer
  s.playbackRate.value=2**([0,3,7,10,12][Math.round(clamp((y+1)/2)*4)]/12)
  pan.pan.value=Math.max(-.8,Math.min(.8,x))
  gain.gain.setValueAtTime(0,at)
  gain.gain.linearRampToValueAtTime(.72,at+.006)
  gain.gain.exponentialRampToValueAtTime(.0001,at+.67)
  s.connect(gain).connect(pan).connect(analyser)
  voices.add(s);s.onended=()=>voices.delete(s)
  s.start(at);s.stop(at+.69)
 }
 function wave(power){
  if(original||!epoch)return
  tailAt=ctx.currentTime
  tailPower=power
 }
 function move(view,touch){
  if(original||!epoch||ctx.state!=='running')return
  const now=ctx.currentTime,dt=Math.max(.001,Math.min(.1,now-(prior?.now??now)))
  const dx=view.yaw-(prior?.yaw??0),dy=view.pitch-(prior?.pitch??0)
  const cursor=touch.hover||touch.held?Math.hypot(touch.x-(prior?.x??touch.x),touch.y-(prior?.y??touch.y)):0
  const speed=clamp((Math.hypot(dx,dy)+cursor*.13)/dt*1.6)
  activity+=(speed-activity)*(1-Math.exp(-dt/(speed>activity?.055:.65)))
  prior={now,yaw:view.yaw,pitch:view.pitch,x:touch.x,y:touch.y}
  if(touch.serial!==previousSerial){
   previousSerial=touch.serial
   if(touch.serial){downUntil=now+1.1;attack(touch.x,touch.y);wave(1)}
  }
  const hold=touch.held||now<downUntil?1:0
  const turn=clamp(activity+.25*Math.hypot(view.yaw/.436,view.pitch/.262))
  const tail=tailPower*Math.exp(-Math.max(0,now-tailAt)/1.47)
  const gain=(name,value,tau)=>parts[name].gain.gain.setTargetAtTime(value,now,tau)
  gain('bed',1-.16*turn-.15*hold-.09*tail,.16)
  gain('space',.64+.39*turn+.31*tail,.24)
  gain('pulse',.78+.22*hold,.11)
  gain('bowl',1+.35*turn,.17)
  gain('turn',turn*.87,.10)
  gain('touch',hold*.91,hold?.025:.32)
  gain('tail',tail*.92,.082)
  parts.turn.pan.pan.setTargetAtTime(Math.max(-.85,Math.min(.85,view.yaw*1.8+touch.x*.16)),now,.08)
  parts.touch.pan.pan.setTargetAtTime(touch.x*.68,now,.04)
 }
 return {start,wave,move,
 suspend(){if(ctx&&ctx.state!=='closed')return ctx.suspend()},
 resume(){if(ctx&&ctx.state==='suspended')return ctx.resume()},
 close(){if(ctx)ctx.close()},get bytes(){return bytes},
 get time(){return epoch?Math.max(0,ctx.currentTime-epoch)%24:0},
 get paused(){return !epoch||ctx.state!=='running'},
 restart(){start();if(epoch)play()},
 sample(t){
  if(this.paused)return {level:0,bass:0,beat:false,glint:0}
  analyser.getByteFrequencyData(bins)
  const raw=(bins[1]+bins[2]+bins[3]+bins[4])/1020
  avg+=.028*(raw-avg);low+=(raw-low)*(raw>low?.42:.13)
  let high=0
  for(let i=18;i<112;i++)high=Math.max(high,bins[i]/255)
  highAvg+=.045*(high-highAvg)
  glint=Math.max(glint*.91,clamp((high-highAvg-.045)*5))
  const beat=low>avg+.054&&low>.15&&t-last>.54
  if(beat)last=t
  return {bass:Math.min(1,low*.38+Math.max(0,low-avg)*4),beat,glint,level:Math.max(...bins)}
 }}
}
