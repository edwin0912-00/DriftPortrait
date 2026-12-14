import {TAU,sampleKey,positionGLSL} from './motion.mjs'
import {ContactField,pointOnContactPlane} from './contact.mjs'
import {CameraRig} from './camera.mjs'
import {physicsGLSL} from './physics.mjs'
import {controlSchema,controlsByKey,quickKeys,routeSources,routeTargets,waveRegions,validateSetting,makeConfig,validateConfig,parseConfig,resolveRoutes,presetNames,presetConfig,drawParticleId,adaptiveRenderScale} from './controls.mjs'
import {AudioInput} from './audio.mjs'
import {FrameTelemetry} from './telemetry.mjs'
import {mountPanel} from './panel.mjs'
import {readPortrait} from './portrait.js'
const canvas=document.getElementById('scene'),button=document.getElementById('play'),soundButton=document.getElementById('sound');
const TRACK_LABEL='Вибери локальний аудіофайл';
const music=new Audio();music.loop=false;music.preload='auto';music.volume=.55;
const capture=new URLSearchParams(location.search).has('capture');if(capture)document.body.classList.add('capture');
const query=new URLSearchParams(location.search);let config=makeConfig(),storageWarning='';
if(!capture&&!query.has('fresh'))try{const saved=localStorage.getItem('PartyCLIs.current.v8');if(saved)config=parseConfig(saved);}catch{storageWarning='Не вдалося відновити локальні налаштування; завантажено базові.';}
function fail(e){window.particleError=e.message;const box=document.getElementById('error');box.textContent=e.message;box.style.display='grid';console.error(e);}
(async()=>{
const {image,geometryFloats}=await readPortrait();
const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true});
if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw Error('Потрібен WebGL2 із підтримкою float render targets.');
const floatLinear=Boolean(gl.getExtension('OES_texture_float_linear'));
const SIZE=1024,FIXED=1/120,reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
let layerCount=config.settings.simulationLayers,COUNT=layerCount*65536,physicsAccumulator=0,physicsIndex=0,physicsSteps=0;
const audioInput=new AudioInput(music),profiler=new FrameTelemetry(gl,query.has('nogpu'));
let signal={sources:{},events:[],raw:Array(7).fill(0),available:Array(7).fill(true),rms:0};
let live={...resolveRoutes(config,signal).values},clocks={morph:0,micro:0,flow:0,camera:0};
let orbitMix=config.settings.orbit?1:0,flightMix=config.settings.flight?1:0,adaptiveScale=1,lastAdapt=0,lastHud=0,resizeTimer=null,needsRender=true,saveTimer=null;
let drawCount=COUNT,activePrefix=null,waveExpiry=-100,droppedImpulses=0,sourceKind='none',sourceName=TRACK_LABEL,sourceUrl=null,sourceChanging=false;
let bassStarted=-100,bassStrength=0,bassHits=0,audioEnded=false,modeFrom=config.settings.physicsMode,modeTo=modeFrom,modeMix=1,seedFrom=config.settings.ruleSeed,seedTo=seedFrom,seedMix=1;
let eventLog=[],routeEventCount=0;
const colors={base:hexColor(live.baseColor),glow:hexColor(live.glowColor)};
const ui=mountPanel({schema:controlSchema,quickKeys,presetNames,routeSources,routeTargets,waveRegions,config,onSetting:setSetting,onConfig:applyConfig,onPreset:applyPreset,onFile:loadAudioFile,onLayout:()=>resize(),onManualWave:()=>launchRegion('contact',live.touchEnergy,'manual')});
document.getElementById('audioSource').textContent=TRACK_LABEL+' · без повтору';
document.querySelector('.panel-heading small').textContent='PartyCLIs · V8.1';
if(storageWarning)ui.notice(storageWarning,true);
let paused=capture||reducedMotion,time=0,frames=0,simTime=0,accumulator=0,lastExcitation=-100;
let spread=live.spread,flock=live.flockStrength,mode=config.settings.mode,background=live.background,aperture=live.aperture,focus=live.focus,focusTarget=live.focus,autoFocus=config.settings.focusAuto,focusId=-1,lastFocusSample=-1;
let shapeOverride=-1,cameraOverride=null,hideParticles=false,disableAudioImpulses=false,freezeSimulation=false;
let musicEnabled=false,musicEpoch=0;
let pointerDown=false,pendingPointer=null,lastPointerPick=-1,lastPointerPulse=-1,pointerType='mouse',lockedDepth=null,pointerInside=false,lastPointerXY=null,lastFlightSample=-1;
const contact=new ContactField();let lastContactAt=-100,lastContactPickMs=0;
const force=[0,0,0,0];let focusWorld=null,flightAnchor=[0,0,-.5],pickCount=0,lastHit=null,impulseCount=0,lastFrameMs=0;
const pulses=[];
const cameraRig=new CameraRig();
const cameraSettingKeys=['orbit','orbitAngle','flight','flightDepth'];let cameraEditActive=false;
function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\nprecision highp float;\nprecision highp int;\n'+source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
function program(vertex,fragment,feedback=false){const p=gl.createProgram();for(const [type,s] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){const sh=shader(type,s);gl.attachShader(p,sh);gl.deleteShader(sh);}if(feedback)gl.transformFeedbackVaryings(p,['worldPoint','optics'],gl.INTERLEAVED_ATTRIBS);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
function loc(p,names){return Object.fromEntries(names.split(' ').map(n=>[n,gl.getUniformLocation(p,n)]));}
const full=`out vec2 uv;void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.0-1.0,0,1);}`;
const positionsProgram=program(full,positionGLSL+`out vec4 result;void main(){int id=int(gl_FragCoord.x)+int(gl_FragCoord.y)*1024;result=position(id);}`);
const positionU=loc(positionsProgram,'frontGeometry backGeometry clock spread flock restOnly controlsA controlsB motionStyle motionClocks particleLayers motionAxes bassState bassDepthDelay');
const physicsProgram=program(full,physicsGLSL),physicsU=loc(physicsProgram,'currentPositions currentVelocities homePositions particleCount layerCount deltaSeconds worldClock dynamics ruleControls ruleExtras axisControls modeState seedState contactForce interactionStyle');
const transferProgram=program(full,`uniform sampler2D oldImage;uniform vec2 layers;out vec4 result;void main(){int id=int(gl_FragCoord.x)+int(gl_FragCoord.y)*1024,cell=id%65536;float layer=float(id/65536),halfNew=layers.y*.5,halfOld=layers.x*.5;float q=layer<halfNew?layer/max(1.0,halfNew-1.0)*(halfOld-1.0):halfOld+(layer-halfNew)/max(1.0,halfNew-1.0)*(halfOld-1.0);int lo=cell+int(floor(q))*65536,hi=cell+int(ceil(q))*65536;result=mix(texelFetch(oldImage,ivec2(lo%1024,lo/1024),0),texelFetch(oldImage,ivec2(hi%1024,hi/1024),0),fract(q));}`),transferU=loc(transferProgram,'oldImage layers');
const waveProgram=program(full,`
uniform sampler2D state,positions,rest;uniform vec4 seeds[8];uniform int seedCount;uniform float pulseScale;
uniform vec4 wavePhysics;uniform int particleCount,layerCount;
out vec4 result;ivec2 address(int id){return ivec2(id%1024,id/1024);}
float neighbor(int other,int id,vec4 p,vec4 r,float value){
  if(other<0||other>=particleCount)return 0.0;
  vec4 q=texelFetch(positions,address(other),0);if(q.w<.5)return 0.0;
  float original=distance(r.xyz,texelFetch(rest,address(other),0).xyz),d=distance(p.xyz,q.xyz);
  float allowed=max(.025,original*2.25);if(d>allowed)return 0.0;
  float weight=pow(min(1.0,.008/max(d,.004)),2.0);
  return (texelFetch(state,address(other),0).x-value)*weight;
}
void main(){
  ivec2 a=ivec2(gl_FragCoord.xy);int id=a.x+a.y*1024,x=id%256,y=(id/256)%256,layer=id/65536;
  vec4 p=texelFetch(positions,a,0),r=texelFetch(rest,a,0),s=texelFetch(state,a,0);
  if(p.w<.5){result=vec4(0);return;}
  float lap=0.0;
  if(x>0)lap+=neighbor(id-1,id,p,r,s.x);if(x<255)lap+=neighbor(id+1,id,p,r,s.x);
  if(y>0)lap+=neighbor(id-256,id,p,r,s.x);if(y<255)lap+=neighbor(id+256,id,p,r,s.x);
  if(layer>0)lap+=neighbor(id-65536,id,p,r,s.x);if(layer<layerCount-1)lap+=neighbor(id+65536,id,p,r,s.x);
  float velocity=(s.y+lap*wavePhysics.x)*wavePhysics.y,displacement=(s.x+velocity)*.999;
  for(int i=0;i<8;i++){if(i>=seedCount)break;float d=distance(p.xyz,seeds[i].xyz);if(d<wavePhysics.w)velocity+=seeds[i].w*pow(1.0-d/wavePhysics.w,2.0)*pulseScale;}
  float energy=max(abs(velocity)*18.0,s.z*wavePhysics.z);
  result=vec4(clamp(displacement,-12.0,12.0),clamp(velocity,-6.0,6.0),min(energy,16.0),0);
}`);
const waveU=loc(waveProgram,'state positions rest seeds[0] seedCount pulseScale wavePhysics particleCount layerCount');
const draw=program(`
uniform sampler2D positions,state,photo;uniform vec4 camera;uniform vec2 cameraShift;uniform vec4 lens;uniform int picking;uniform float bass;
uniform vec3 pointStyle,baseTint,glowTint;uniform int rawIds,particleCount,layerCount;
out vec3 tint;flat out uint particleId;out vec4 worldPoint;out vec4 optics;out float softness;
float rand(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return float(x)/4294967296.0;}
vec3 turn(vec3 p){p=vec3(cos(camera.x)*p.x+sin(camera.x)*p.z,p.y,-sin(camera.x)*p.x+cos(camera.x)*p.z);return vec3(p.x,cos(camera.y)*p.y-sin(camera.y)*p.z,sin(camera.y)*p.y+cos(camera.y)*p.z);}
void main(){
  uint mixed=uint(gl_VertexID);mixed^=mixed>>10u;mixed=(mixed*741103u)&uint(particleCount-1);mixed^=mixed>>7u;
  int id=rawIds==1?gl_VertexID:int(mixed);ivec2 a=ivec2(id%1024,id/1024);vec4 world=texelFetch(positions,a,0);worldPoint=world;
  vec3 view=turn(world.xyz+vec3(0,0,.20));float depth=camera.z-view.z;
  vec2 screen=(view.xy-cameraShift)*lens.x/max(depth,.035);
  gl_Position=vec4(screen.x/camera.w*depth,screen.y*depth,(18.0+.035)/(18.0-.035)*depth-2.0*18.0*.035/(18.0-.035),depth);
  if(world.w<.5||depth<=.035)gl_Position=vec4(100,100,100,1);
  float natural=.0019*lens.x*lens.y*pointStyle.x/(2.0*max(depth,.035));
  float coc=clamp(lens.w*abs(depth-lens.z)/max(depth,.08),0.0,24.0);
  float size=sqrt(natural*natural+coc*coc);
  gl_PointSize=picking==1?max(2.0,min(4.0,natural)):clamp(size,1.0,25.0);
  optics=vec4(depth,coc,screen.x/camera.w,screen.y);softness=coc;
  vec2 texUV=(vec2(id%256,(id/256)%256)+vec2(rand(uint(id)*7u+19u)-.5,rand(uint(id)*7u+37u)-.5))/255.0;
  vec3 rgb=texture(photo,texUV).rgb;float luma=dot(rgb,vec3(.2126,.7152,.0722));
  int layer=id/65536;float halfLayers=float(layerCount)*.5;float skin=float(layer)<halfLayers?1.0:mix(.18,.22,(float(layer)-halfLayers)/max(1.0,halfLayers-1.0));skin*=16.0/float(layerCount);
  float energy=pow(luma+.025,1.8)*skin*.52;
  float fiber=.73+.27*pow(.5+.5*sin(texUV.x*1730.0+sin(texUV.y*23.0)*9.0+float(layer)*1.7),6.0);
  float activation=pow(max(texelFetch(state,a,0).z-.0007,0.0),.65)*pointStyle.z;
  float coverage=natural*natural/max(1.0,size*size);
  float nearFade=smoothstep(.045,.16,depth);
  float rank=float(gl_VertexID)/float(particleCount),width=max(.000001,.025*pointStyle.y*(1.0-pointStyle.y));
  float appear=rawIds==1?1.0:1.0-smoothstep(max(0.0,pointStyle.y-width),pointStyle.y,rank);
  if(appear<.03&&rawIds==0)gl_Position=vec4(100,100,100,1);
  tint=(baseTint*energy*fiber*(1.0+bass*.08)+mix(glowTint,vec3(1.0),smoothstep(2.0,8.0,activation))*activation*.95)*coverage*nearFade*appear/max(.15,pointStyle.y);
  particleId=uint(id+1);
}`,`
uniform int picking;in vec3 tint;flat in uint particleId;in float softness;out vec4 color;
void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;
if(picking==1){color=vec4(float(particleId&255u),float((particleId>>8u)&255u),float((particleId>>16u)&255u),255.0)/255.0;return;}
float core=1.0-smoothstep(.06,.5,r);float bokeh=exp(-r*r*11.0)*(1.0-smoothstep(.44,.5,r));float shape=mix(core,bokeh,smoothstep(.5,3.0,softness));color=vec4(tint*shape,1);}
`,true);
const drawU=loc(draw,'positions state photo camera cameraShift lens picking bass pointStyle baseTint glowTint rawIds particleCount layerCount');
const blurProgram=program(full,`uniform sampler2D image;uniform vec2 direction;in vec2 uv;out vec4 color;void main(){vec3 p=texture(image,uv).rgb*.227027;for(int i=1;i<=4;i++){float w=i==1?.194595:i==2?.121622:i==3?.054054:.016216;p+=(texture(image,uv+direction*float(i)).rgb+texture(image,uv-direction*float(i)).rgb)*w;}color=vec4(p,1);}`),blurU=loc(blurProgram,'image direction');
const finish=program(full,`uniform sampler2D image,bloom;uniform float background,exposure,bloomAmount;in vec2 uv;out vec4 color;void main(){vec3 p=texture(image,uv).rgb+texture(bloom,uv).rgb*bloomAmount;vec3 tone=pow(max(1.0-exp(-p*exposure),vec3(0)),vec3(.78));color=vec4(vec3(.80,.91,1.0)*background+tone,1);}`),finishU=loc(finish,'image bloom background exposure bloomAmount');
function texture(w,h,internal=gl.RGBA32F,data=null,type=gl.FLOAT,linear=false){const t=gl.createTexture();if(!t)throw Error('GPU texture allocation failed');gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,linear?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,linear?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,internal,w,h,0,gl.RGBA,type,data);return t;}
function target(w,h,internal=gl.RGBA32F,type=gl.FLOAT,linear=false){const t=texture(w,h,internal,null,type,linear),f=gl.createFramebuffer();if(!f){gl.deleteTexture(t);throw Error('GPU framebuffer allocation failed');}gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){gl.deleteTexture(t);gl.deleteFramebuffer(f);throw Error('GPU framebuffer unavailable');}return {t,f,w,h};}
function bind(t,unit,uniform){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(uniform,unit);}
function destination(t){gl.bindFramebuffer(gl.FRAMEBUFFER,t?.f||null);gl.viewport(0,0,t?.w||canvas.width,t?.h||canvas.height);}
const front=texture(256,256,gl.RGBA32F,geometryFloats.subarray(0,256*256*4)),back=texture(256,256,gl.RGBA32F,geometryFloats.subarray(256*256*4));
const photo=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,photo);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
let homeTarget=target(SIZE,COUNT/SIZE),restTarget=target(SIZE,COUNT/SIZE),states=[target(SIZE,COUNT/SIZE),target(SIZE,COUNT/SIZE)],stateIndex=0;
function physicalTarget(){let p,v,f;try{p=target(SIZE,COUNT/SIZE);v=target(SIZE,COUNT/SIZE);f=gl.createFramebuffer();if(!f)throw Error('GPU physics framebuffer allocation failed');gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,p.t,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,gl.TEXTURE_2D,v.t,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('GPU physics framebuffer unavailable');return {p,v,f,w:SIZE,h:COUNT/SIZE};}catch(error){disposeTarget(p);disposeTarget(v);if(f)gl.deleteFramebuffer(f);throw error;}}
let physicsTargets=[physicalTarget(),physicalTarget()],positionTarget=physicsTargets[0].p;
let accumulation,bloomA,bloomB,pickTarget,pickDepth;
const feedback=gl.createTransformFeedback(),probeBuffer=gl.createBuffer();gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,probeBuffer);gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,2048*32,gl.DYNAMIC_READ);gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,null);
function hexColor(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);}
function persist(){if(capture)return;clearTimeout(saveTimer);saveTimer=setTimeout(()=>{try{localStorage.setItem('PartyCLIs.current.v8',JSON.stringify(config));}catch{ui.notice('Автозбереження недоступне; можна експортувати JSON.',true);}},180);}
function setSetting(key,value){
  validateSetting(key,value);config={...config,name:'Custom',settings:{...config.settings,[key]:value}};
  if(key==='focus')config.settings.focusAuto=false;
  if(paused&&cameraSettingKeys.includes(key))cameraEditActive=true;
  if(key==='volume')audioInput.volume(value);
  if(['renderScale','adaptive'].includes(key)){if(key==='adaptive'&&!value)adaptiveScale=1;scheduleResize();}
  ui.sync(config);needsRender=true;persist();
}
function applyConfig(input){const next=typeof input==='string'?parseConfig(input):validateConfig(input);const bandsChanged=JSON.stringify(next.bands)!==JSON.stringify(config.bands)||next.settings.fftSize!==config.settings.fftSize;if(paused&&cameraSettingKeys.some(key=>next.settings[key]!==config.settings[key]))cameraEditActive=true;config=next;if(bandsChanged)audioInput.reset();audioInput.volume(config.settings.volume);if(!config.settings.adaptive)adaptiveScale=1;ui.sync(config);scheduleResize();needsRender=true;persist();}
function applyPreset(name){const next=presetConfig(name);next.settings.volume=config.settings.volume;applyConfig(next);}
function scheduleResize(){clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{resize();needsRender=true;},120);}
function updateSettings(dt){
  const routed=resolveRoutes(config,signal),alpha=1-Math.exp(-dt/.16);let changed=false;
  for(const s of controlSchema){if(s.type==='number'&&!['volume','renderScale'].includes(s.key)){const old=live[s.key],target=routed.values[s.key];live[s.key]=old+(target-old)*alpha;if(Math.abs(target-old)>.00002)changed=true;}else live[s.key]=routed.values[s.key];}
  for(const [key,name] of [['baseColor','base'],['glowColor','glow']]){const target=hexColor(config.settings[key]);for(let i=0;i<3;i++){if(Math.abs(colors[name][i]-target[i])>.0001)changed=true;colors[name][i]+=(target[i]-colors[name][i])*alpha;}}
  const nextOrbit=config.settings.orbit?1:0,nextFlight=config.settings.flight?1:0;
  if(!paused||cameraEditActive){if(Math.abs(orbitMix-nextOrbit)>.0001||Math.abs(flightMix-nextFlight)>.0001)changed=true;orbitMix+=(nextOrbit-orbitMix)*(1-Math.exp(-dt/.3));flightMix+=(nextFlight-flightMix)*(1-Math.exp(-dt/.45));}
  spread=live.spread;flock=live.flockStrength;mode=config.settings.mode;background=live.background;aperture=live.aperture;autoFocus=config.settings.focusAuto;
  if(!autoFocus)focusTarget=live.focus;
  if(config.settings.simulationLayers!==layerCount){try{rebuildBudget(config.settings.simulationLayers);}catch(error){config.settings.simulationLayers=layerCount;live.simulationLayers=layerCount;ui.sync(config);ui.notice(error.message,true);}changed=true;}
  drawCount=Math.max(1,Math.min(COUNT,Math.ceil(live.density*COUNT)));
  return {changed,events:routed.events};
}
function audioMetadata(media,url){return new Promise((resolve,reject)=>{let timer;const cleanup=()=>{clearTimeout(timer);media.removeEventListener('loadedmetadata',loaded);media.removeEventListener('error',failed);};const loaded=()=>{cleanup();Number.isFinite(media.duration)&&media.duration>0?resolve():reject(Error('Не вдалося визначити тривалість аудіо'));};const failed=()=>{cleanup();reject(Error('Браузер не може прочитати цей аудіофайл'));};timer=setTimeout(()=>{cleanup();reject(Error('Час завантаження аудіо вичерпано'));},10000);media.addEventListener('loadedmetadata',loaded);media.addEventListener('error',failed);media.src=url;media.load();});}
async function inspectAudio(url){const probe=new Audio();probe.preload='metadata';try{await audioMetadata(probe,url);}finally{probe.removeAttribute('src');probe.load();}}
async function switchAudio(url,kind,name){
  if(sourceChanging)throw Error('Попереднє джерело ще завантажується');

  const wasPlaying=musicEnabled&&!paused&&!audioEnded;sourceChanging=true;let replacing=false;document.getElementById('chooseAudio').disabled=true;
  try{await inspectAudio(url);replacing=true;music.pause();const oldUrl=sourceUrl;await audioMetadata(music,url);sourceKind=kind;sourceName=name;sourceUrl=kind==='file'?url:null;music.currentTime=0;music.loop=false;audioEnded=false;bassStarted=-100;bassStrength=0;musicEpoch=time;audioInput.resetSource();ui.setSource(kind);document.getElementById('audioSource').textContent=name+' · без повтору';if(oldUrl&&oldUrl!==url)URL.revokeObjectURL(oldUrl);if(wasPlaying&&!paused){await audioInput.unlock(config.settings.volume);await music.play();}else{musicEnabled=false;soundButton.textContent='Увімкнути музику';}}
  catch(e){if(replacing){paused=true;updatePlayLabel();}throw e;}finally{sourceChanging=false;document.getElementById('chooseAudio').disabled=false;}
}
async function loadAudioFile(file){if(file.size>200*1024*1024)throw Error('Аудіофайл має бути меншим за 200 MiB');const url=URL.createObjectURL(file);try{await switchAudio(url,'file',file.name);}catch(e){URL.revokeObjectURL(url);throw e;}}
function launchRegion(region,strength,source){
  const locations={forehead:128+71*256,left:71+120*256,right:184+120*256,beard:128+210*256,contact:128+145*256};const id=region==='contact'&&lastHit?lastHit.id:locations[region];
  if(launch(id,strength)){routeEventCount++;eventLog.push({source,region,strength,time,simTime,id,audioTime:music.currentTime,audioSource:sourceName});if(eventLog.length>64)eventLog.shift();const label=routeSources.find(([s])=>s===source)?.[1]||'Ручний імпульс';document.getElementById('lastTrigger').textContent=label+' → хвиля · '+(waveRegions.find(([r])=>r===region)?.[1]||region);}
}
function updateHud(now){
  if(now-lastHud<250)return;lastHud=now;const m=profiler.metrics(now),fmt=v=>v===null?'—':v.toFixed(1),count=activePrefix?activePrefix[drawCount]:null;
  document.getElementById('hud').hidden=!config.settings.hud;
  document.getElementById('hudFPS').textContent=Math.round(m.fps)+' FPS';document.getElementById('hudFrame').textContent=fmt(m.frameMs)+' ms';
  document.getElementById('hudCPU').textContent='CPU/JS '+fmt(m.cpuMs)+' ms';document.getElementById('hudGPU').textContent='GPU '+fmt(m.gpuMs)+' ms';
  document.getElementById('hudPoints').textContent='Точки '+(count===null?'—':Math.round(count/1000)+'k')+' · sim '+Math.round(COUNT/1000)+'k / '+config.settings.simHz+' Hz';
  document.getElementById('hudQuality').textContent=canvas.width+'×'+canvas.height+' · '+(config.settings.renderScale*adaptiveScale).toFixed(2)+'×';
  document.getElementById('hudStatus').textContent=!m.gpuSupported?'GPU-таймер недоступний':m.gpuDisjoint?'GPU: замір недійсний':m.gpuMs===null?'GPU: очікування / пауза':'p95 '+fmt(m.p95)+' ms · імпульси '+pulses.length+'/8'+(droppedImpulses?' · скинуто '+droppedImpulses:'');
  ui.meters(signal,live);
  if(config.settings.adaptive&&m.gpuMs!==null&&now-lastAdapt>2500){const next=adaptiveRenderScale(adaptiveScale,m.gpuMs,config.settings.targetFPS);lastAdapt=now;if(next!==adaptiveScale){adaptiveScale=next;scheduleResize();}}
}
function targetCamera(){
  const a=clocks.camera*TAU/600,yaw=orbitMix*live.orbitAngle*Math.sin(a*12),pitch=orbitMix*.035*Math.sin(a*19);
  const turnX=Math.cos(yaw)*flightAnchor[0]+Math.sin(yaw)*(flightAnchor[2]+.2),turnZ=-Math.sin(yaw)*flightAnchor[0]+Math.cos(yaw)*(flightAnchor[2]+.2);
  const targetY=Math.cos(pitch)*flightAnchor[1]-Math.sin(pitch)*turnZ,targetZ=Math.sin(pitch)*flightAnchor[1]+Math.cos(pitch)*turnZ;
  const travel=flightMix*live.flightDepth*(.5-.5*Math.cos(a*25)),z=3.2*(1-travel)+(targetZ+.30)*travel;
  return {yaw,pitch,z,x:turnX*travel,y:targetY*travel,focusDistance:flightMix>.5?Math.max(.15,z-targetZ):3.02};
}
function cameraAt(){return cameraOverride?{...cameraOverride}:cameraRig.current();}
function viewDepth(p){const c=cameraAt(),x=Math.cos(c.yaw)*p[0]+Math.sin(c.yaw)*(p[2]+.2),z=-Math.sin(c.yaw)*p[0]+Math.cos(c.yaw)*(p[2]+.2);return c.z-(Math.sin(c.pitch)*p[1]+Math.cos(c.pitch)*z);}
function updatePositions(rest=false){
  destination(rest?restTarget:homeTarget);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(positionsProgram);bind(front,0,positionU.frontGeometry);bind(back,1,positionU.backGeometry);
  const state=sampleKey(clocks.morph,shapeOverride);gl.uniform1f(positionU.clock,clocks.morph%600);gl.uniform1f(positionU.spread,spread);gl.uniform1f(positionU.flock,flock);gl.uniform1f(positionU.restOnly,rest?1:0);gl.uniform4fv(positionU.controlsA,state.parameters.slice(0,4));gl.uniform4fv(positionU.controlsB,state.parameters.slice(4));
  gl.uniform4f(positionU.motionStyle,live.sineAmp,live.flowStrength,live.foldStrength,live.coherence);gl.uniform3f(positionU.motionClocks,clocks.micro%600,clocks.flow%600,0);gl.uniform1f(positionU.particleLayers,layerCount);gl.uniform4f(positionU.motionAxes,live.motionX,live.motionY,live.motionZ,live.depthScale);
  gl.uniform4f(positionU.bassState,live.bassSwell*bassStrength,time-bassStarted,live.bassAttack,live.bassRelease);gl.uniform1f(positionU.bassDepthDelay,live.bassDepthDelay);gl.drawArrays(gl.TRIANGLES,0,3);
}
function transfer(source,dest,oldLayers=layerCount){destination(dest);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.useProgram(transferProgram);bind(source.t,0,transferU.oldImage);gl.uniform2f(transferU.layers,oldLayers,layerCount);gl.drawArrays(gl.TRIANGLES,0,3);}
function resetPhysics(){for(const state of physicsTargets){transfer(homeTarget,state.p);destination(state.v);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}physicsIndex=0;positionTarget=physicsTargets[0].p;physicsAccumulator=0;}
function countActive(){destination(restTarget);const values=new Float32Array(COUNT*4);gl.readPixels(0,0,SIZE,COUNT/SIZE,gl.RGBA,gl.FLOAT,values);const prefix=new Uint32Array(COUNT+1);for(let i=0;i<COUNT;i++)prefix[i+1]=prefix[i]+(values[drawParticleId(i,COUNT)*4+3]>.5?1:0);return prefix;}
function disposeTarget(t){if(t){gl.deleteTexture(t.t);gl.deleteFramebuffer(t.f);}}
function disposePhysical(t){if(t){disposeTarget(t.p);disposeTarget(t.v);gl.deleteFramebuffer(t.f);}}
function rebuildBudget(nextLayers){
  if(nextLayers===layerCount)return;validateSetting('simulationLayers',nextLayers);
  if(nextLayers*65536/SIZE>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('Цей GPU не підтримує обраний розмір симуляції');
  const old={layerCount,COUNT,homeTarget,restTarget,states,physicsTargets,positionTarget,physicsIndex,stateIndex,activePrefix};const made=[],madePhysical=[];
  try{
    layerCount=nextLayers;COUNT=layerCount*65536;
    const make=()=>{const t=target(SIZE,COUNT/SIZE);made.push(t);return t;};
    homeTarget=make();restTarget=make();states=[make(),make()];physicsTargets=[0,1].map(()=>{const t=physicalTarget();madePhysical.push(t);return t;});
    updatePositions(true);updatePositions();
    for(const state of physicsTargets){transfer(old.positionTarget,state.p,old.layerCount);transfer(old.physicsTargets[old.physicsIndex].v,state.v,old.layerCount);}
    for(const state of states)transfer(old.states[old.stateIndex],state,old.layerCount);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Не вдалося виділити GPU-буфери; залишено попередню якість');
    activePrefix=countActive();physicsIndex=0;stateIndex=0;positionTarget=physicsTargets[0].p;physicsAccumulator=0;
  }catch(error){for(const t of made)disposeTarget(t);for(const t of madePhysical)disposePhysical(t);({layerCount,COUNT,homeTarget,restTarget,states,physicsTargets,positionTarget,physicsIndex,stateIndex,activePrefix}=old);throw error;}
  for(const t of [old.homeTarget,old.restTarget,...old.states])disposeTarget(t);for(const t of old.physicsTargets)disposePhysical(t);
  contact.release();lastHit=null;focusId=-1;focusWorld=null;lockedDepth=null;pointerDown=false;drawCount=Math.ceil(live.density*COUNT);ui.notice('Симуляція: '+COUNT.toLocaleString('uk-UA')+' слотів · стан перенесено');
}
function advanceRules(dt){
  if(modeMix>=1&&modeTo!==config.settings.physicsMode){modeFrom=modeTo;modeTo=config.settings.physicsMode;modeMix=0;}
  if(seedMix>=1&&seedTo!==config.settings.ruleSeed){seedFrom=seedTo;seedTo=config.settings.ruleSeed;seedMix=0;}
  modeMix=Math.min(1,modeMix+dt/live.ruleTransition);seedMix=Math.min(1,seedMix+dt/live.ruleTransition);
}
function integratePhysics(dt){
  physicsAccumulator=Math.min(.05,physicsAccumulator+dt);const step=1/config.settings.simHz;
  while(physicsAccumulator+1e-8>=step){
    const previous=physicsTargets[physicsIndex],next=physicsTargets[1-physicsIndex];destination(next);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.useProgram(physicsProgram);
    bind(previous.p.t,0,physicsU.currentPositions);bind(previous.v.t,1,physicsU.currentVelocities);bind(homeTarget.t,2,physicsU.homePositions);gl.uniform1i(physicsU.particleCount,COUNT);gl.uniform1i(physicsU.layerCount,layerCount);gl.uniform1f(physicsU.deltaSeconds,step);gl.uniform1f(physicsU.worldClock,time);
    gl.uniform4f(physicsU.dynamics,live.homeStiffness,live.drag,live.maxAcceleration,live.maxSpeed);gl.uniform4f(physicsU.ruleControls,live.ruleStrength,live.neighborRadius,live.alignment,live.cohesion);gl.uniform4f(physicsU.ruleExtras,live.separation,live.fieldScale,live.fieldRate,live.randomness);
    gl.uniform3fv(physicsU.axisControls,[0,1,2].map(i=>i===config.settings.vortexAxis?1:0));gl.uniform3f(physicsU.modeState,modeFrom,modeTo,modeMix*modeMix*(3-2*modeMix));gl.uniform3f(physicsU.seedState,seedFrom,seedTo,seedMix*seedMix*(3-2*seedMix));gl.uniform4fv(physicsU.contactForce,force);gl.uniform2f(physicsU.interactionStyle,live.forceStrength,live.forceRadius);
    gl.drawArrays(gl.TRIANGLES,0,3);physicsIndex=1-physicsIndex;positionTarget=physicsTargets[physicsIndex].p;physicsAccumulator-=step;physicsSteps++;
  }
}
function readPoints(ids,which='positions'){const targets={positions:positionTarget,state:states[stateIndex],rest:restTarget,home:homeTarget,velocity:physicsTargets[physicsIndex].v};if(!Object.hasOwn(targets,which))throw Error('Invalid particle buffer');destination(targets[which]);return ids.map(id=>{if(!Number.isInteger(id)||id<0||id>=COUNT)throw Error('Invalid particle ID');const value=new Float32Array(4);gl.readPixels(id%1024,Math.floor(id/1024),1,1,gl.RGBA,gl.FLOAT,value);return Array.from(value);});}
function launch(id,strength=1){const p=readPoints([id])[0];if(p[3]<.5)return false;pulses.push({p:p.slice(0,3),strength,born:simTime});if(pulses.length>8){pulses.shift();droppedImpulses++;}lastExcitation=simTime;waveExpiry=Math.max(waveExpiry,simTime+Math.max(14,live.waveLife*12+live.afterglow*5+2));impulseCount++;return true;}
function simulate(steps=1){
  for(let n=0;n<steps;n++){
    const active=pulses.filter(p=>simTime-p.born<.15),seedData=new Float32Array(32);active.forEach((p,i)=>{const a=(simTime-p.born-.075)/.024,wavelet=(1-2*a*a)*Math.exp(-a*a);seedData.set([...p.p,p.strength*wavelet],i*4);});
    const next=1-stateIndex;destination(states[next]);gl.useProgram(waveProgram);bind(states[stateIndex].t,0,waveU.state);bind(positionTarget.t,1,waveU.positions);bind(restTarget.t,2,waveU.rest);gl.uniform4fv(waveU['seeds[0]'],seedData);gl.uniform1i(waveU.seedCount,active.length);gl.uniform1f(waveU.pulseScale,.32);gl.uniform4f(waveU.wavePhysics,.16*live.waveSpeed*live.waveSpeed,Math.exp(-FIXED/live.waveLife),Math.exp(-FIXED/live.afterglow),live.sourceRadius);gl.uniform1i(waveU.particleCount,COUNT);gl.uniform1i(waveU.layerCount,layerCount);gl.drawArrays(gl.TRIANGLES,0,3);stateIndex=next;simTime+=FIXED;
  }
  while(pulses.length&&simTime-pulses[0].born>=.15)pulses.shift();
}
function clearWaves(){pulses.length=0;lastExcitation=-100;waveExpiry=-100;for(const state of states){destination(state);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}render();}
function configureDraw(picking=0,raw=false){gl.useProgram(draw);bind(positionTarget.t,0,drawU.positions);bind(states[stateIndex].t,1,drawU.state);bind(photo,2,drawU.photo);const c=cameraAt(),aspect=canvas.width/canvas.height;gl.uniform4f(drawU.camera,c.yaw,c.pitch,c.z,aspect);gl.uniform2f(drawU.cameraShift,c.x||0,c.y||0);gl.uniform4f(drawU.lens,Math.min(2.45,aspect*3.5),canvas.height,focus,aperture);gl.uniform1i(drawU.picking,picking);gl.uniform1i(drawU.rawIds,raw?1:0);gl.uniform1i(drawU.particleCount,COUNT);gl.uniform1i(drawU.layerCount,layerCount);gl.uniform1f(drawU.bass,signal.sources.sub||0);gl.uniform3f(drawU.pointStyle,live.pointSize,live.density,live.waveGain);gl.uniform3fv(drawU.baseTint,colors.base);gl.uniform3fv(drawU.glowTint,colors.glow);}
function render(){
  if(!accumulation)return;
  destination(accumulation);gl.disable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);configureDraw();gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);if(!hideParticles)gl.drawArrays(gl.POINTS,0,drawCount);gl.disable(gl.BLEND);
  destination(bloomA);gl.useProgram(blurProgram);bind(accumulation.t,0,blurU.image);gl.uniform2f(blurU.direction,2*live.bloomRadius/canvas.width,0);gl.drawArrays(gl.TRIANGLES,0,3);
  destination(bloomB);bind(bloomA.t,0,blurU.image);gl.uniform2f(blurU.direction,0,live.bloomRadius/bloomA.h);gl.drawArrays(gl.TRIANGLES,0,3);
  destination(null);gl.useProgram(finish);bind(accumulation.t,0,finishU.image);bind(bloomB.t,1,finishU.bloom);gl.uniform1f(finishU.background,background);gl.uniform1f(finishU.exposure,live.exposure);gl.uniform1f(finishU.bloomAmount,live.bloomAmount);gl.drawArrays(gl.TRIANGLES,0,3);frames++;
  const state=sampleKey(clocks.morph);document.getElementById('formLabel').textContent=`128 станів · ключ ${state.index+1}/200`;
}
function pick(clientX,clientY){
  const r=canvas.getBoundingClientRect();if(clientX<r.left||clientY<r.top||clientX>=r.right||clientY>=r.bottom)return null;
  destination(pickTarget);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);configureDraw(1);gl.drawArrays(gl.POINTS,0,drawCount);
  const pixel=new Uint8Array(4),x=Math.floor((clientX-r.left)/r.width*canvas.width),y=Math.min(canvas.height-1,Math.floor((r.bottom-clientY)/r.height*canvas.height));gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);gl.disable(gl.DEPTH_TEST);pickCount++;
  const id=pixel[0]+pixel[1]*256+pixel[2]*65536-1;if(id<0||id>=COUNT)return null;const world=readPoints([id])[0];return world[3]>.5?{id,world:world.slice(0,3),depth:viewDepth(world)}:null;
}
function handlePointer(){
  if(!pendingPointer)return;const event=pendingPointer;pendingPointer=null;const rect=canvas.getBoundingClientRect(),now=performance.now();
  pointerInside=event.x>=rect.left&&event.x<rect.right&&event.y>=rect.top&&event.y<rect.bottom;
  if(!pointerInside){contact.release();return;}
  if(pointerDown&&lockedDepth!==null){
    const world=pointOnContactPlane(event.x,event.y,rect,cameraAt(),Math.min(2.45,rect.width/rect.height*3.5),lockedDepth);
    if(world)contact.aim(world,.8+.4*event.pressure);lastContactAt=now;return;
  }
  const started=performance.now(),hit=pick(event.x,event.y);lastContactPickMs=performance.now()-started;
  if(!hit){lastHit=null;if(pointerDown||now-lastContactAt>100)contact.release();document.getElementById('contactLabel').textContent='Торкнися портрета';return;}
  lastHit=hit;lastContactAt=now;contact.aim(hit.world,pointerDown?.8+.4*event.pressure:live.hoverStrength);
  if(pointerDown){lockedDepth=hit.depth;launch(hit.id,(.8+event.pressure)*live.touchEnergy);lastPointerPulse=simTime;if(autoFocus){focusId=hit.id;focusWorld=hit.world;}document.getElementById('contactLabel').textContent='Контакт · глибину зафіксовано';}
}
function setPaused(value){paused=Boolean(value);cameraEditActive=false;if(musicEnabled){if(paused)music.pause();else if(!sourceChanging&&!audioEnded&&!music.ended){audioInput.unlock(config.settings.volume).then(()=>music.play()).catch(e=>ui.notice(e.message,true));}}updatePlayLabel();}
function updatePlayLabel(){button.textContent=paused?'Запустити':'Пауза';button.setAttribute('aria-label',paused?'Запустити анімацію':'Поставити анімацію на паузу');}
function resize(){const scale=Math.min(devicePixelRatio,1.35)*config.settings.renderScale*adaptiveScale,r=canvas.getBoundingClientRect();canvas.width=Math.max(1,Math.round(r.width*scale));canvas.height=Math.max(1,Math.round(r.height*scale));for(const t of [accumulation,bloomA,bloomB,pickTarget])if(t){gl.deleteTexture(t.t);gl.deleteFramebuffer(t.f);}if(pickDepth)gl.deleteRenderbuffer(pickDepth);accumulation=target(canvas.width,canvas.height,gl.RGBA16F,gl.HALF_FLOAT,floatLinear);bloomA=target(Math.ceil(canvas.width/3),Math.ceil(canvas.height/3),gl.RGBA16F,gl.HALF_FLOAT,floatLinear);bloomB=target(bloomA.w,bloomA.h,gl.RGBA16F,gl.HALF_FLOAT,floatLinear);pickTarget=target(canvas.width,canvas.height,gl.RGBA8,gl.UNSIGNED_BYTE);pickDepth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,pickDepth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,canvas.width,canvas.height);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,pickDepth);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Picking depth buffer unavailable');render();}
button.onclick=()=>setPaused(!paused);
soundButton.onclick=async()=>{if(!music.src){document.getElementById('audioFile').click();return;}if(musicEnabled&&!audioEnded&&!music.ended){audioInput.mute(!audioInput.muted);soundButton.textContent=audioInput.muted?'Звук вимкнено':'Звук увімкнено';return;}soundButton.disabled=true;try{await audioInput.unlock(config.settings.volume);audioInput.mute(false);musicEpoch=time;music.currentTime=0;audioEnded=false;audioInput.resetSource();await music.play();musicEnabled=true;paused=false;updatePlayLabel();soundButton.textContent='Звук увімкнено';}catch(e){soundButton.textContent='Запустити звук';ui.notice(e.message,true);}finally{soundButton.disabled=false;}};
music.addEventListener('pause',()=>{if(musicEnabled&&!sourceChanging&&!music.ended&&!audioEnded){paused=true;cameraEditActive=false;updatePlayLabel();}});
music.addEventListener('play',()=>{if(musicEnabled&&!sourceChanging){paused=false;updatePlayLabel();}});
music.addEventListener('ended',()=>{audioEnded=true;soundButton.textContent='Повторити трек';ui.notice('Трек завершився. Портрет продовжує рухатися.');});
music.addEventListener('error',()=>{if(!sourceChanging){ui.notice('Не вдалося відтворити аудіо. Обери підтримуваний файл.',true);musicEnabled=false;soundButton.textContent='Запустити звук';}});
document.getElementById('autoFocus').onclick=()=>{setSetting('focusAuto',true);autoFocus=true;focusId=-1;focusWorld=null;};
document.getElementById('clearLight').onclick=clearWaves;
function pointerMove(e){if(!e.isPrimary)return;pointerType=e.pointerType||'mouse';lastPointerXY={x:e.clientX,y:e.clientY,pressure:pointerType==='mouse'?.5:Math.max(.1,e.pressure||.5)};pendingPointer=lastPointerXY;}
function release(e){pointerDown=false;lockedDepth=null;pendingPointer=null;const hover=e?.type==='pointerup'&&pointerType==='mouse'&&pointerInside;contact.release(hover?live.hoverStrength:0);if(hover&&lastPointerXY)pendingPointer=lastPointerXY;}
canvas.addEventListener('pointermove',pointerMove);canvas.addEventListener('pointerdown',e=>{if(!e.isPrimary)return;pointerDown=true;lockedDepth=null;canvas.setPointerCapture(e.pointerId);pointerMove(e);lastPointerPulse=-1;handlePointer();});
canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);canvas.addEventListener('pointerleave',()=>{if(!pointerDown)release();});addEventListener('blur',release);
addEventListener('keydown',e=>{if(e.code==='Space'&&!['BUTTON','INPUT','SELECT','TEXTAREA','SUMMARY','A'].includes(e.target.tagName)){e.preventDefault();setPaused(!paused);}});
addEventListener('resize',scheduleResize);canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();setPaused(true);fail(Error('Графічний контекст втрачено. Перезавантаж сторінку.'));});
function sampleGpu(first=32000,count=256){if(!Number.isInteger(first)||!Number.isInteger(count)||first<0||count<1||count>2048||first+count>COUNT)throw Error('Invalid GPU probe');configureDraw(0,true);gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,feedback);gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,probeBuffer);gl.enable(gl.RASTERIZER_DISCARD);gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,first,count);gl.endTransformFeedback();gl.disable(gl.RASTERIZER_DISCARD);gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);const out=new Float32Array(count*8);gl.bindBuffer(gl.COPY_READ_BUFFER,probeBuffer);gl.getBufferSubData(gl.COPY_READ_BUFFER,0,out);gl.bindBuffer(gl.COPY_READ_BUFFER,null);return Array.from(out);}
window.particleStudy={
  stats(){return {version:8.1,time,frames,simTime,clocks:{...clocks},paused,reducedMotion,count:COUNT,layerCount,physicsSteps,physicsMode:modeTo,modeMix,seedMix,active:activePrefix?.[drawCount]??0,drawCount,width:canvas.width,height:canvas.height,spread,flock,mode,background,aperture,focus,focusTarget,focusId,autoFocus,camera:cameraAt(),musicEnabled,audioTime:music.currentTime,audioDuration:music.duration,audioEpoch:musicEpoch,audioPaused:music.paused,audioMuted:audioInput.muted,audioReady:music.readyState,audioEnded,audioLoop:music.loop,volume:config.settings.volume,sourceKind,sourceName,bassHits,bassStarted,bassStrength,impulseCount,droppedImpulses,pickCount,lastHit,lockedDepth,lastContactPickMs,force:force.slice(),lastFrameMs,formCount:128,keyCount:200,settingsCount:controlSchema.length,adaptiveScale,glError:gl.getError()};},
  getConfig(){return structuredClone(config);},setSetting,applyConfig,applyPreset,
  telemetry(){return profiler.metrics(performance.now());},
  audioMetrics(){return {signal:structuredClone(signal),outputRms:audioInput.outputRms(),routeEventCount,eventLog:structuredClone(eventLog),sourceKind,sourceName,muted:audioInput.muted};},
  panel:ui,
  setPaused,pick,readPoints,sampleGpu,clearWaves,launch,
  renderAt(seconds){if(!Number.isFinite(seconds)||seconds<0)throw Error('Invalid time');time=seconds;clocks={morph:seconds*config.settings.morphRate,micro:seconds*config.settings.motionRate,flow:seconds*config.settings.flowRate,camera:seconds*config.settings.cameraRate};cameraRig.snap(targetCamera());updatePositions();resetPhysics();render();},
  stepPhysics(n=1){if(!Number.isInteger(n)||n<1||n>600)throw Error('Invalid step count');for(let i=0;i<n;i++){advanceRules(1/config.settings.simHz);integratePhysics(1/config.settings.simHz);}render();},
  triggerBass(value=1){if(!Number.isFinite(value)||value<0||value>1)throw Error('Invalid bass probe');bassStarted=time;bassStrength=value;bassHits++;},
  seekAudio(seconds){if(!Number.isFinite(seconds)||seconds<0||seconds>music.duration)throw Error('Invalid audio time');music.currentTime=seconds;audioInput.resetSource();},
  stepWave(n=1){if(!Number.isInteger(n)||n<1||n>600)throw Error('Invalid step count');simulate(n);render();},
  setCamera(value){cameraOverride=value;if(!value)cameraRig.snap(targetCamera());render();},
  setShape(id){if(!Number.isInteger(id)||id< -1||id>127)throw Error('Shape -1 or 0–127');shapeOverride=id;updatePositions();resetPhysics();render();},
  displaceHalf(column,delta){if(!Number.isInteger(column)||column<1||column>255||!Number.isFinite(delta))throw Error('Invalid gap probe');destination(positionTarget);const values=new Float32Array(COUNT*4);gl.readPixels(0,0,SIZE,COUNT/SIZE,gl.RGBA,gl.FLOAT,values);for(let id=0;id<COUNT;id++)if(id%256>=column)values[id*4]+=delta;gl.bindTexture(gl.TEXTURE_2D,positionTarget.t);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,SIZE,COUNT/SIZE,gl.RGBA,gl.FLOAT,values);render();},
  pixelEnergy(){render();destination(null);const pixels=new Uint8Array(canvas.width*canvas.height*4);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);let sum=0,max=0;for(let i=0;i<pixels.length;i+=4){sum+=pixels[i]+pixels[i+1]+pixels[i+2];max=Math.max(max,pixels[i],pixels[i+1],pixels[i+2]);}return {mean:sum/(canvas.width*canvas.height*3),max};},
  configure(values){const changes={};for(const [key,value] of Object.entries(values))if(controlsByKey[key])changes[key]=validateSetting(key,value);const next={...config.settings,...changes};if('simulationLayers'in values)rebuildBudget(values.simulationLayers);config.settings=next;live={...live,...changes};if('physicsMode'in values){modeFrom=modeTo=values.physicsMode;modeMix=1;}if('spread'in values)spread=values.spread;if('aperture'in values)aperture=values.aperture;if('focus'in values){autoFocus=false;config.settings.focusAuto=false;focus=focusTarget=values.focus;}if('hideParticles'in values)hideParticles=values.hideParticles;if('background'in values)background=values.background;if('disableAudioImpulses'in values)disableAudioImpulses=values.disableAudioImpulses;if('freezeSimulation'in values)freezeSimulation=values.freezeSimulation;drawCount=Math.ceil(live.density*COUNT);updatePositions();resetPhysics();render();}
};
updatePositions(true);
activePrefix=countActive();
drawCount=Math.ceil(live.density*COUNT);updatePositions();resetPhysics();resize();clearWaves();updatePlayLabel();
if(query.get('panel')!=='closed'&&!capture)ui.open(true);
let mother=false, generation=0
async function replacePortrait(file){
  const ticket=++generation
  try {
    const next=await readPortrait(file,mother)
    if(ticket!==generation)return
    for(const [index,tex] of [front,back].entries()){
      gl.bindTexture(gl.TEXTURE_2D,tex)
      const offset=index*256*256*4
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,256,256,gl.RGBA,gl.FLOAT,next.geometryFloats.subarray(offset,offset+256*256*4))
    }
    gl.bindTexture(gl.TEXTURE_2D,photo)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,next.image)
    contact.release();lastHit=null;focusWorld=null;focusId=-1
    updatePositions(true);activePrefix=countActive();updatePositions();resetPhysics();clearWaves()
    ui.notice(file?'Портрет відкрито локально.':mother?'Mother':'Pearl')
  } catch { ui.notice('Не вдалося відкрити зображення.',true) }
}
const picker=document.getElementById('photoFile')
document.getElementById('openPhoto').onclick=()=>picker.click()
picker.onchange=()=>{if(picker.files[0])replacePortrait(picker.files[0]);picker.value=''}
document.getElementById('samplePhoto').onclick=()=>{mother=!mother;replacePortrait()}

let previous=performance.now();
function animate(now){
  const start=performance.now(),dt=Math.max(0,Math.min((now-previous)/1000,.10));previous=now;lastFrameMs=dt*1000;const beforeFrames=frames;
  if(document.hidden){requestAnimationFrame(animate);return;}
  signal=audioInput.sample(dt,config.settings,config.bands);
  const changedSettings=updateSettings(dt);advanceRules(dt);
  if(pendingPointer&&now-lastPointerPick>45){handlePointer();lastPointerPick=now;}
  if(!pointerDown&&!lastHit&&now-lastContactAt>120)contact.release();
  const nextForce=contact.step(dt,live.contactLag,live.releaseTime);for(let i=0;i<4;i++)force[i]=nextForce[i];
  const oldTime=time;if(!paused)time+=dt;
  const elapsed=Math.max(0,time-oldTime);clocks.morph+=elapsed*live.morphRate;clocks.micro+=elapsed*live.motionRate;clocks.flow+=elapsed*live.flowRate;clocks.camera+=elapsed*live.cameraRate;
  if(!paused||cameraEditActive)cameraRig.step(targetCamera(),dt);
  if(cameraEditActive&&!cameraRig.moving&&Math.abs(orbitMix-(config.settings.orbit?1:0))<.0001&&Math.abs(flightMix-(config.settings.flight?1:0))<.0001)cameraEditActive=false;
  const changing=changedSettings.changed||contact.moving()||Math.abs(focus-focusTarget)>.0001||modeMix<1||seedMix<1||(!cameraOverride&&(!paused||cameraEditActive)&&cameraRig.moving);
  const working=!paused||changing||simTime<waveExpiry||pendingPointer||needsRender;
  if(working&&(config.settings.hud||config.settings.adaptive))profiler.begin(now);
  if(pointerDown&&live.holdRepeat&&lastPointerXY&&simTime-lastPointerPulse>live.repeatInterval){const hit=pick(lastPointerXY.x,lastPointerXY.y);if(hit&&lockedDepth!==null&&Math.abs(hit.depth-lockedDepth)<live.contactDepthTolerance){launch(hit.id,live.touchEnergy);lastHit=hit;}lastPointerPulse=simTime;}
  if(musicEnabled&&!paused&&!disableAudioImpulses&&!sourceChanging){
    for(const event of changedSettings.events)launchRegion(event.region,event.strength,event.source);
    for(const event of signal.events)if(event.source==='lowHit'){bassStarted=time;bassStrength=event.value;bassHits++;}
  }
  if(!paused||changing||needsRender||force[3]>.0001){updatePositions();integratePhysics(dt);}
  if(flightMix>.001&&now-lastFlightSample>120){flightAnchor=readPoints([34944+Math.min(layerCount-1,Math.floor(layerCount*.75))*65536])[0].slice(0,3);lastFlightSample=now;}
  if(autoFocus){if(focusId>=0&&now-lastFocusSample>120){focusWorld=readPoints([focusId])[0];lastFocusSample=now;}const contacted=focusWorld?viewDepth(focusWorld):-1;focusTarget=contacted>.15?contacted:(cameraAt().focusDistance||cameraAt().z+.02);}
  focus+=(focusTarget-focus)*(1-Math.exp(-dt/live.focusLag));
  const active=simTime<waveExpiry;
  if(!freezeSimulation){if(active){accumulator=Math.min(accumulator+dt,.1);const steps=Math.min(12,Math.floor(accumulator/FIXED));if(steps){simulate(steps);accumulator-=steps*FIXED;}}else{simTime+=dt;accumulator=0;}}
  if(!active&&waveExpiry>0){clearWaves();}
  if(!paused||changing||active||pendingPointer||force[3]>.0001||needsRender)render();needsRender=false;
  profiler.end(now,performance.now()-start,frames>beforeFrames);updateHud(now);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
})().catch(fail);
