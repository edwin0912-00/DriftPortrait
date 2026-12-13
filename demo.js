import {loop} from './loop.js'
import {orbit} from './orbit.js'
import {chooser} from './colors.js'
import {contact,soundtrack} from './motion.js'
import {particles} from './particles.js'
import {createGL} from './gl.js'
import {createPost} from './post.js'
import {createGPU} from './gpu.js'

const canvas=document.querySelector('canvas'), post=createPost(canvas)
const form=document.querySelector('form'), output=document.querySelector('output')
const params=new URLSearchParams(location.search)
const colors=chooser(params,!params.has('clean'))
const controls=[...form.querySelectorAll('select')]
const fields=Object.fromEntries(controls.map(el=>[el.id,el]))
for(const el of controls)if([...el.options].some(o=>o.value===params.get(el.id)))el.value=params.get(el.id)
document.body.classList.toggle('clean',params.has('clean'))
let generation=0,local,renderer,started,frame
const surface=document.createElement('canvas')
function resize(){
 const scale=Math.min(devicePixelRatio,1.75,2000/Math.max(canvas.clientWidth,canvas.clientHeight))
 surface.width=canvas.width=Math.round(canvas.clientWidth*scale)
 surface.height=canvas.height=Math.round(canvas.clientHeight*scale)
}
resize()
addEventListener('resize',resize)
const cameraView=orbit(canvas,params)
let live=params.get('parts')==='1'||!!document.querySelector('meta[name=ambient]')
let music=live?loop():soundtrack()
const touch=contact(canvas,()=>music.start())
touch.onWave=power=>music.wave?.(power)
document.querySelector('#track').onchange=e=>{
 const file=e.target.files[0]
 if(!file)return
 if(live){music.close();music=soundtrack();live=false}
 music.load(file)
}
if(live)music.start()
async function readPortrait(sample){
 const img=new Image()
 img.src=sample==='local'?local:sample==='1'?'samples/mother.jpg':'samples/pearl.jpg'
 await img.decode()
 const [cx,cy,f]=sample==='local'?[.5,.5,1]:sample==='1'?[.47,.29,.45]:[.46,.44,.53]
 const grid=document.createElement('canvas')
 grid.width=grid.height=256
 const ctx=grid.getContext('2d')
 const h=Math.min(img.height,img.width/.75)*f,w=h*.75
 ctx.drawImage(img,img.width*cx-w/2,img.height*cy-h/2,w,h,0,0,256,256)
 const data=ctx.getImageData(0,0,256,256).data, points=[]
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<8)continue
  const u=(i/4%256/255-.5)*1.5,v=1-Math.floor(i/1024)/255*2
  const l=(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])/255
  points.push(u,v,.28-.5*(u*u+v*v)+.08*l,l)
 }
 return new Float32Array(points)
}
async function build(){
 const token=++generation
 output.value=''
 const values=Object.fromEntries(controls.map(el=>[el.id,el.value]))
 for(const [key,value] of Object.entries(values))params.set(key,value==='local'?'0':value)
 history.replaceState(null,'','?'+params)
 try{
  const gpu=values.engine==='WebGPU'
  const portrait=await readPortrait(values.sample)
  if(token!==generation)return
  const points=particles(portrait,gpu?500000:220000,values.edge)
  const next=document.createElement('canvas')
  next.width=canvas.width;next.height=canvas.height
  const render=gpu?await createGPU(next,points,points.length/4):createGL(next,points,points.length/4)
  if(token!==generation){render.destroy?.();return}
  cancelAnimationFrame(frame)
  renderer?.destroy?.()
  renderer=render
  const draw=render.draw??render
  started=performance.now()
  function paint(now){
   if(next.width!==canvas.width||next.height!==canvas.height){next.width=canvas.width;next.height=canvas.height}
   const t=Math.max(0,(now-started)/1000)
   const view=cameraView(now)
   music.move?.(view,touch)
   draw({view,t,p:Math.min(1,t/4.8),mode:+values.mode,optical:true,touch,...music.sample(t)})
   post(next,{t,colors,blur:0,grain:0})
   frame=requestAnimationFrame(paint)
  }
  frame=requestAnimationFrame(paint)
 }catch(e){if(token===generation)output.value=e.message}
}
form.onchange=build
function replay(){
 if(live)music.restart()
 else if(music.audio.src){music.audio.currentTime=0;music.start()}
 build()
}
form.onsubmit=e=>{e.preventDefault();replay()}
document.querySelector('input[accept="image/*"]').onchange=e=>{
 const file=e.target.files[0]
 if(!file)return
 if(local)URL.revokeObjectURL(local)
 else fields.sample.add(new Option('Local','local'))
 local=URL.createObjectURL(file)
 fields.sample.value='local';build()
}
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='r')replay();if(e.key==='Escape'){document.body.classList.toggle('clean');document.querySelector('#swatches')?.toggleAttribute('hidden')}})
build()
