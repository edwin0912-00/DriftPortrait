import {particles} from './particles.js'
import {createGL} from './gl.js'
import {createPost} from './post.js'
import {loop} from './loop.js'
import {orbit} from './orbit.js'
import {contact} from './motion.js'

// The host owns its layout, navigation and player. Supply a dedicated canvas.
export async function mountPortrait(canvas, {
  points, sound=false, player=document.querySelector('#player-dialog'),
  labels=[], onFrame, budget=matchMedia('(pointer:coarse)').matches?120000:220000
}={}){
  if(!(points instanceof Float32Array)||points.length<4||points.length%4||!points.every(Number.isFinite))
    throw new Error('Expected finite x, y, z, luminance samples')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const source=document.createElement('canvas')
  const post=createPost(canvas)
  const cloud=particles(points,budget,'medium')
  const draw=createGL(source,cloud,cloud.length/4)
  const controller=new AbortController(), {signal}=controller
  const camera=orbit(canvas,new URLSearchParams(location.search),signal)
  const music=sound?loop():null
  const previous=canvas.style.touchAction
  const touch=contact(canvas,()=>{if(running)music?.start()},signal)
  canvas.style.touchAction='pan-y pinch-zoom'
  touch.onWave=power=>music?.wave(power)
  let frame=0,elapsed=0,prev=0,running=false,visible=false,blocked=false
  function resize(){
    const d=Math.min(devicePixelRatio,1.5,1920/Math.max(1,canvas.clientWidth,canvas.clientHeight))
    source.width=canvas.width=Math.max(1,Math.round(canvas.clientWidth*d))
    source.height=canvas.height=Math.max(1,Math.round(canvas.clientHeight*d))
    if(running&&reduced.matches)paint(performance.now())
  }
  function paint(now){
    if(!running)return
    if(prev)elapsed+=Math.min(.08,(now-prev)/1000)
    prev=now
    const t=reduced.matches?6:elapsed,view=camera(now)
    music?.move(view,touch)
    const audio=music?.sample(t)??{bass:0}
    draw({t,p:Math.min(1,t/4.8),mode:1,optical:true,view,touch,...audio})
    const bounds=canvas.getBoundingClientRect()
    const rects=Array.from(labels,el=>{
      const r=el.getBoundingClientRect()
      return {left:(r.left-bounds.left)/bounds.width,right:(r.right-bounds.left)/bounds.width,
        top:(r.top-bounds.top)/bounds.height,bottom:(r.bottom-bounds.top)/bounds.height}
    })
    post(source,{t,blur:4,grain:0,strength:1,rects})
    onFrame?.(t)
    if(running&&!reduced.matches)frame=requestAnimationFrame(paint)
  }
  function sync(){
    const next=visible&&!blocked&&!document.hidden&&!player?.open&&!signal.aborted
    if(next===running)return
    running=next;prev=0
    cancelAnimationFrame(frame)
    if(running){
      music?.resume()?.catch(()=>{})
      frame=requestAnimationFrame(paint)
    }else{
      touch.held=touch.hover=false
      music?.suspend()?.catch(()=>{})
    }
  }
  const intersection=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting&&entry.intersectionRatio>=.12
    sync()
  },{threshold:[0,.12]})
  const sizes=new ResizeObserver(resize)
  const modal=new MutationObserver(sync)
  if(player)modal.observe(player,{attributes:true,attributeFilter:['open']})
  document.addEventListener('visibilitychange',sync,{signal})
  reduced.addEventListener('change',()=>{cancelAnimationFrame(frame);if(running)frame=requestAnimationFrame(paint)},{signal})
  resize();sizes.observe(canvas);intersection.observe(canvas)
  return {
    setPaused(value){blocked=!!value;sync()},
    destroy(){
      controller.abort();sync()
      intersection.disconnect();sizes.disconnect();modal.disconnect()
      music?.close();canvas.style.touchAction=previous
      for(const node of [source,canvas])node.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
