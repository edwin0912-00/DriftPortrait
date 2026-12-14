import assert from 'node:assert/strict';
import {controlSchema,makeConfig,validateConfig,parseConfig,presetNames,presetConfig,resolveRoutes,drawParticleId,validGpuMs,adaptiveRenderScale} from './controls.mjs';
import {FrequencyFeatures} from './audio.mjs';
for(const name of presetNames)assert.deepEqual(parseConfig(JSON.stringify(presetConfig(name))),presetConfig(name));
const base=makeConfig();assert.throws(()=>validateConfig({...base,version:2}));assert.throws(()=>validateConfig({...base,settings:{spread:Infinity}}));assert.throws(()=>validateConfig({...base,settings:{spread:'1'}}));assert.throws(()=>parseConfig('{"app":"PartyCLIs","version":1,"name":"x","settings":{"__proto__":{}},"bands":[],"routes":[]}'));assert.throws(()=>parseConfig('x'.repeat(131073)));
assert.throws(()=>validateConfig({...base,settings:{constructor:1}}));assert.throws(()=>validateConfig({...base,settings:{toString:1}}));
const ids=new Uint8Array(1048576),quadrants=Array(4).fill(0);for(let i=0;i<ids.length;i++){const id=drawParticleId(i);assert.equal(ids[id],0);ids[id]=1;if(i<262144)quadrants[(id%256>=128?1:0)+((id/256%256)>=128?2:0)]++;}assert(quadrants.every(n=>n>62000&&n<69000));
const fft=new Float32Array(2048).fill(-Infinity),rate=48000,bin=f=>Math.round(f/rate*4096);let bank=new FrequencyFeatures(),signal;
for(let i=0;i<60;i++){signal=bank.update(fft,rate,1/60,base.settings,base.bands);assert.equal(signal.events.length,0);}
fft[bin(50)]=-20;let lowEvents=0;for(let i=0;i<120;i++){signal=bank.update(fft,rate,1/60,base.settings,base.bands);lowEvents+=signal.events.filter(e=>e.source==='lowHit').length;}assert.equal(lowEvents,1,'held bass repeatedly triggers');assert(signal.sources.sub>.2&&signal.sources.treble===0);
bank=new FrequencyFeatures();fft.fill(-Infinity);fft[bin(8000)]=-20;let highEvents=0;for(let i=0;i<60;i++){signal=bank.update(fft,rate,1/60,base.settings,base.bands);highEvents+=signal.events.filter(e=>e.source==='highHit').length;}assert.equal(highEvents,1);assert(signal.sources.treble>.2&&signal.sources.sub===0);
const routed=resolveRoutes(base,{sources:{sub:1,mid:1,treble:1},events:[{source:'lowHit',value:1}]});assert(routed.values.spread>base.settings.spread);assert.equal(routed.events.length,1);assert.equal(routed.events[0].region,'forehead');
assert.equal(validGpuMs(2500000),2.5);for(const v of [NaN,Infinity,-1,0,1e13])assert.equal(validGpuMs(v),null);assert.equal(validGpuMs(2500000,true),null);
assert(Math.abs(adaptiveRenderScale(.8,20,60)-.7)<1e-8);assert(Math.abs(adaptiveRenderScale(.8,4,60)-.85)<1e-8);assert.equal(adaptiveRenderScale(.5,40,60),.5);assert.equal(adaptiveRenderScale(1,2,60),1);assert.equal(adaptiveRenderScale(.8,null,60),.8);
console.log(JSON.stringify({settings:controlSchema.length,presets:6,bands:7,permutation:1048576,quadrants,silence:true,heldToneSingleTrigger:true,lowHighSeparated:true,validatedImport:true,routing:true,gpuInvalidRejected:true}));
