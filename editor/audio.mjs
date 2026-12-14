export class FrequencyFeatures{
  constructor(){this.time=0;this.mean=Array(7).fill(0);this.fast=Array(7).fill(0);this.envelope=Array(7).fill(0);this.last=Array(7).fill(-10);this.groupLast=[-10,-10];this.pulse=[0,0];this.armed=Array(7).fill(true);}
  update(db,sampleRate,dt,settings,bands,rms=0){
    dt=Math.max(0,Math.min(dt,.1));this.time+=dt;const sources={},events=[],raw=[],available=[];const binHz=sampleRate/(db.length*2);
    for(let i=0;i<7;i++){
      const b=bands[i],low=Math.ceil(b.lo/binHz),high=Math.min(db.length,Math.ceil(b.hi/binHz));available[i]=low<high;let power=0;
      for(let j=low;j<high;j++)if(Number.isFinite(db[j]))power+=10**(Math.min(db[j],12)/10);
      let level=1-Math.exp(-Math.sqrt(power)*5*settings.audioGain*b.gain);if(level<settings.audioGate)level=0;raw[i]=level;
      const baseline=this.mean[i],previous=this.fast[i];
      const novelty=(level-baseline)/Math.max(.04,baseline);
      if(level<baseline*1.12||level<settings.audioGate)this.armed[i]=true;
      if(this.armed[i]&&level>settings.audioGate&&level-previous>.006&&novelty>settings.audioThreshold&&this.time-this.last[i]>=settings.audioCooldown){this.last[i]=this.time;this.armed[i]=false;events.push({source:b.id+'Hit',value:Math.min(1,Math.max(.2,novelty*.35)),band:i});}
      this.mean[i]+=(level-baseline)*(1-Math.exp(-dt/.6));this.fast[i]+=(level-previous)*(1-Math.exp(-dt/.035));
      const tau=level>this.envelope[i]?settings.audioAttack:settings.audioRelease;this.envelope[i]+=(level-this.envelope[i])*(1-Math.exp(-dt/tau));sources[b.id]=this.envelope[i];
    }
    for(let group=0;group<2;group++){
      const hit=events.filter(e=>group===0?e.band<2:e.band>=4).reduce((m,e)=>Math.max(m,e.value),0);
      this.pulse[group]*=Math.exp(-dt/settings.audioRelease);
      if(hit&&this.time-this.groupLast[group]>=settings.audioCooldown){this.groupLast[group]=this.time;this.pulse[group]=Math.max(this.pulse[group],hit);events.push({source:group===0?'lowHit':'highHit',value:hit});}
    }
    sources.lowHit=this.pulse[0];sources.highHit=this.pulse[1];sources.rms=Math.min(1,Math.max(0,rms*settings.audioGain*3));
    return {sources,events,raw,available,rms,time:this.time,sampleRate};
  }
}
export class AudioInput{
  constructor(media){this.media=media;this.features=new FrequencyFeatures();this.context=null;this.lastSignal={sources:{},events:[],raw:Array(7).fill(0),available:Array(7).fill(true),rms:0,sampleRate:0};this.muted=false;}
  async unlock(volume){
    if(!this.context){const C=globalThis.AudioContext||globalThis.webkitAudioContext;if(!C)throw Error('Web Audio недоступний');this.context=new C();this.source=this.context.createMediaElementSource(this.media);this.analyser=this.context.createAnalyser();this.master=this.context.createGain();this.output=this.context.createAnalyser();this.output.fftSize=1024;this.source.connect(this.analyser);this.source.connect(this.master);this.master.connect(this.output);this.output.connect(this.context.destination);this.master.gain.value=volume;this.media.volume=1;this.outputSamples=new Float32Array(1024);}
    await this.context.resume();this.volume(volume);
  }
  volume(value){this.requestedVolume=value;if(this.master)this.master.gain.setTargetAtTime(this.muted?0:value,this.context.currentTime,.025);else this.media.volume=value;}
  mute(value){this.muted=Boolean(value);this.volume(this.requestedVolume??.55);}
  reset(){this.features=new FrequencyFeatures();}
  resetSource(){this.reset();this.warmupUntil=(this.context?.currentTime||0)+(this.analyser?.fftSize||4096)/(this.context?.sampleRate||48000)+.04;}
  sample(dt,settings,bands){
    const size=settings.fftSize;
    if(!this.db||this.db.length!==size/2){this.db=new Float32Array(size/2);this.samples=new Float32Array(size);if(this.analyser)this.analyser.fftSize=size;this.resetSource();}
    let rms=0;this.db.fill(-Infinity);
    if(this.analyser&&!this.media.paused){if(this.analyser.fftSize!==size)this.analyser.fftSize=size;const warming=this.context.currentTime<(this.warmupUntil||0);this.analyser.smoothingTimeConstant=warming?0:settings.audioSmoothing;this.analyser.getFloatFrequencyData(this.db);if(warming)this.db.fill(-Infinity);else{this.analyser.getFloatTimeDomainData(this.samples);rms=Math.sqrt(this.samples.reduce((sum,v)=>sum+v*v,0)/size);}}
    this.lastSignal=this.features.update(this.db,this.context?.sampleRate||48000,dt,settings,bands,rms);this.lastSignal.hasInput=Boolean(this.analyser);return this.lastSignal;
  }
  outputRms(){if(!this.output)return 0;this.output.getFloatTimeDomainData(this.outputSamples);return Math.sqrt(this.outputSamples.reduce((s,v)=>s+v*v,0)/this.outputSamples.length);}
}
