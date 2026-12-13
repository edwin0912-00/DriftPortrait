import {resonance} from './resonance.js'
import {strict as assert} from 'node:assert'
const points=[]
for(let y=-10;y<=10;y++)for(let x=-10;x<=10;x++)points.push(x/40,y/40,0,.7)
points.push(.55,.55,0,.7)
const f=resonance(points)
f.seed(0,0,1)
const center=f.index[220],outer=f.index[226],isolated=f.index.at(-1)
f.step(1/120)
assert(f.light[center]>0 && f.light[outer]===0)
let peak=0
for(let i=0;i<320;i++){
 f.step(1/120)
 assert.equal(f.light[isolated],0)
 peak=Math.max(peak,f.light[outer])
}
assert(peak>0)
assert.equal(f.light[center],0)
console.log('Connected propagation, isolated sample and decay passed',peak)
