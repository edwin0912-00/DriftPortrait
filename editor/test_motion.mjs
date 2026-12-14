import assert from 'node:assert/strict';
import {forms,keys,sampleKey,waveStep,audioTimeline} from './motion.mjs';
assert.equal(forms.length,128);assert.equal(keys.length,200);assert.equal(new Set(keys).size,128);
for(let k=0;k<200;k++){
  const t=k*3,h=.0001,a=sampleKey(t-h).parameters,b=sampleKey(t).parameters,c=sampleKey(t+h).parameters;
  let velocity=0;for(let i=0;i<8;i++){const left=(b[i]-a[i])/h,right=(c[i]-b[i])/h;assert(Math.abs(left-right)<.002,'key velocity discontinuity');velocity+=Math.abs(left);}
  assert(velocity>.01,'whole state stops at a key');
}
assert.deepEqual(sampleKey(0).parameters,sampleKey(600).parameters);
assert.deepEqual(audioTimeline(.05,23.9,48),{epoch:72,time:72.05});
const n=31,positions=Array.from({length:n},(_,i)=>i*.008),edges=positions.map((_,i)=>[i-1,i+1].filter(j=>j>=0&&j<n));
function run(disconnected){let s=positions.map(()=>[0,0]);s[0]=[1,0];const seen=Array(n).fill(Infinity),p=positions.map((v,i)=>v+(disconnected&&i>14?1:0));for(let step=0;step<100;step++){s.forEach((v,i)=>{if(Math.abs(v[0])>.015&&seen[i]===Infinity)seen[i]=step;});s=waveStep(s,p,edges);}return seen;}
const connected=run(false),broken=run(true);assert(connected.every(Number.isFinite));assert(connected[1]<connected[10]&&connected[10]<connected[25]);assert(broken.slice(15).every(v=>v===Infinity));
console.log(JSON.stringify({forms:128,keys:200,C1Boundaries:200,noKeyStops:true,finitePropagation:true,disconnectedPathBlocked:true,arrival:[connected[1],connected[10],connected[25]]}));
