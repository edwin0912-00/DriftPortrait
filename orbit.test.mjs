import {basis,angles} from './orbit.js'
import {strict as assert} from 'node:assert'
const pose=(beta,gamma,alpha=0)=>basis({alpha,beta,gamma})
const degrees=(a,b,screen)=>angles(a,b,screen).map(r=>Math.round(r*180/Math.PI)||0)
for(const beta of [0,45,89,90,120]){
 const ref=pose(beta,0)
 assert.deepEqual(degrees(ref,ref),[0,0])
 assert.deepEqual(degrees(ref,pose(beta,50)),[25,0])
 assert.deepEqual(degrees(ref,pose(beta,-50)),[-25,0])
 assert.deepEqual(degrees(ref,pose(beta+30,0)),[0,-15])
 assert.deepEqual(degrees(ref,pose(beta-30,0)),[0,15])
 assert.deepEqual(degrees(ref,pose(beta,20),90),[0,15])
 assert.deepEqual(degrees(ref,pose(beta,20),270),[0,-15])
}
assert.deepEqual(degrees(pose(90,0,359),pose(90,0,1)),[2,0])
assert.equal(basis({beta:null,gamma:null}),null)
console.log('37 orientation checks passed')
