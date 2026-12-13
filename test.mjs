import {particles} from './particles.js'
import {dynamics} from './motion.js'
import {strict as assert} from 'node:assert'
const grid=[]
for(let v=0;v<256;v++)for(let u=0;u<256;u++)grid.push((u/255-.5)*1.5,1-v/255*2,0,.7)
const counts=[],depth=[]
for(const edge of ['soft','medium','deep']){
 const a=particles(grid,30000,edge)
 assert.deepEqual(a,particles(grid,30000,edge))
 assert(a.every(Number.isFinite))
 assert(a.length>400&&a.length<120000)
 counts.push(a.length/4)
 let outer=0,inner=0,z=0
 for(let i=0;i<a.length;i+=4){
  const r=Math.hypot(a[i]/.75,a[i+1])
  z+=a[i+2]**2
  if(r>.95)outer+=a[i+3]
  if(r<.55)inner+=a[i+3]
 }
 depth.push(Math.sqrt(z/(a.length/4)))
 assert(outer<inner*.18)
}
assert(depth[0]<depth[1]&&depth[1]<depth[2])
assert(Math.min(...counts)/Math.max(...counts)>.90)
assert.throws(()=>particles([],100))
const move=dynamics(new Float32Array([0,0,0,.7,.5,0,0,.8]))
const touch={held:true,serial:1,x:.16,y:0}
let state
for(let i=0;i<36;i++)state=move(i/60,touch)
const held=state.data[0]
assert(held>.06)
touch.held=false
const first=move(.6,touch).data[0]
assert(Math.abs(held-first)<.02)
for(let i=37;i<180;i++)state=move(i/60,touch)
assert(Math.abs(state.data[0])<.003)
console.log({counts,depth,held,first,settled:state.data[0]})
