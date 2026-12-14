import {validGpuMs} from './controls.mjs';
export class FrameTelemetry{
  constructor(gl,forceUnavailable=false){this.gl=gl;this.ext=forceUnavailable?null:gl.getExtension('EXT_disjoint_timer_query_webgl2');this.pending=[];this.samples=[];this.frames=[];this.active=null;this.lastSample=-1;this.disjoint=false;}
  poll(now){
    if(!this.ext)return;const gl=this.gl,disjoint=gl.getParameter(this.ext.GPU_DISJOINT_EXT);this.disjoint=disjoint;
    if(disjoint){for(const p of this.pending)gl.deleteQuery(p.query);this.pending=[];this.samples=[];return;}
    while(this.pending.length){const p=this.pending[0];if(!gl.getQueryParameter(p.query,gl.QUERY_RESULT_AVAILABLE)){if(now-p.time>2500){gl.deleteQuery(p.query);this.pending.shift();continue;}break;}
      const value=validGpuMs(gl.getQueryParameter(p.query,gl.QUERY_RESULT));gl.deleteQuery(p.query);this.pending.shift();if(value!==null){this.samples.push({time:now,value});this.lastSample=now;}}
    this.samples=this.samples.filter(s=>now-s.time<2000).slice(-40);
  }
  begin(now){this.poll(now);if(!this.ext||this.disjoint||this.active||this.pending.length>=4)return;const query=this.gl.createQuery();this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT,query);this.active={query,time:now};}
  end(now,cpuMs,drew){if(this.active){this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);this.pending.push(this.active);this.active=null;}if(drew)this.frames.push({time:now,cpu:cpuMs});this.frames=this.frames.filter(s=>now-s.time<2000);}
  metrics(now){this.poll(now);const recent=this.frames.filter(s=>now-s.time<=1000),intervals=recent.slice(1).map((s,i)=>s.time-recent[i].time).sort((a,b)=>a-b);const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;const fps=recent.length>1?(recent.length-1)*1000/(recent.at(-1).time-recent[0].time):0;const gpu=this.samples.length&&now-this.lastSample<2000?mean(this.samples.map(s=>s.value)):null;return {fps,frameMs:mean(intervals),p95:intervals.length?intervals[Math.min(intervals.length-1,Math.floor(intervals.length*.95))]:null,cpuMs:mean(recent.map(s=>s.cpu)),gpuMs:gpu,gpuSupported:Boolean(this.ext),gpuDisjoint:this.disjoint,samples:this.samples.length};}
}
