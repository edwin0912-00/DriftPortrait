import assert from 'node:assert/strict';
import {ContactField,pointOnContactPlane} from './contact.mjs';
for(const fps of [30,60,120]){
  const field=new ContactField();field.aim([0,0,-.5844],1);
  for(let n=0;n<fps;n++)field.step(1/fps);
  assert(field.amount>.999);
  const before=field.value();field.aim([.005,0,.3932],1);assert.deepEqual(field.value(),before,'aim must not teleport the center');
  field.step(1/fps);assert(Math.abs(field.point[2]-before[2])<.13,'bounded first-frame movement');
  field.release();for(let n=0;n<fps*3;n++)field.step(1/fps);
  assert(field.amount<.0001);assert(field.value().every(Number.isFinite));
}
const rect={left:0,top:0,width:1000,height:1100},camera={yaw:0,pitch:0,z:3.2};
const a=pointOnContactPlane(494,600,rect,camera,2.45,3.5844),b=pointOnContactPlane(496,600,rect,camera,2.45,3.5844);
assert.equal(a[2],b[2]);assert(Math.hypot(...b.map((v,i)=>v-a[i]))<.006);
assert.equal(pointOnContactPlane(0,0,{...rect,width:0},camera,2,3),null);
console.log('PASS: contact target continuity, damped release and fixed-depth 2px drag at 30/60/120Hz');
