import {particles} from './particles.js'
import {strict as assert} from 'node:assert'
const grid=[]
for(let v=0;v<256;v++)for(let u=0;u<256;u++)grid.push((u/255-.5)*1.5,1-v/255*2,0,.7)
const counts=[]
for(const edge of ['mist','feather','thin','gaussian']){
 const a=particles(grid,30000,edge)
 assert.deepEqual(a,particles(grid,30000,edge))
 assert(a.every(Number.isFinite))
 assert(a.length>400&&a.length<120000)
 counts.push(a.length/4)
 let outer=0,inner=0
 for(let i=0;i<a.length;i+=4){
  const r=Math.hypot(a[i]/.75,a[i+1])
  if(r>.95)outer++
  if(r<.55)inner++
 }
 assert(outer<inner*.12)
}
assert(counts[0]<counts[1]&&counts[2]<counts[1])
assert.throws(()=>particles([],100))
console.log('Four deterministic masks, sparse edges and empty input passed', counts)
