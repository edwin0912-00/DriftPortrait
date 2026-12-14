const control=(key,label,group,min,max,step,value,unit='')=>({key,label,group,min,max,step,value,unit,type:'number'});
export const controlSchema=[
  {key:'mode',label:'Режим портрета',group:'Рух',type:'select',value:0,options:[[0,'Портрет · потік'],[1,'Портрет · зграя'],[2,'Портрет · спокій']]},
  control('density','Густина точок','Деталізація',.15,1,.01,1,'%'),
  control('renderScale','Роздільність','Деталізація',.5,1.5,.05,1,'×'),
  control('pointSize','Розмір частинки','Деталізація',.45,2.4,.05,1,'×'),
  {key:'simulationLayers',label:'Бюджет симуляції',group:'Деталізація',type:'select',value:16,options:[[4,'262k слотів · 4 шари'],[8,'524k слотів · 8 шарів'],[16,'1049k слотів · 16 шарів'],[32,'2097k слотів · 32 шари']]},
  {key:'simHz',label:'Частота фізики',group:'Продуктивність',type:'select',value:60,options:[[60,'60 кроків/s'],[120,'120 кроків/s']]},
  {key:'physicsMode',label:'Правила частинок',group:'Симуляція',type:'select',value:0,options:[[0,'Еластичний портрет'],[1,'В’язкий потік'],[2,'Зграя · локальні сусіди'],[3,'Вихор'],[4,'Магнітні групи'],[5,'Резонанс'],[6,'Відшарування'],[7,'Керований дрейф']]},
  control('homeStiffness','Пам’ять портрета','Симуляція',10,160,2,90),
  control('drag','Опір руху','Симуляція',2,30,.5,12),
  control('maxAcceleration','Ліміт прискорення','Симуляція',1,30,.5,10,'u/s²'),
  control('maxSpeed','Ліміт швидкості','Симуляція',.1,4,.05,1.6,'u/s'),
  control('ruleStrength','Вплив правил','Симуляція',0,3,.05,.6),
  control('neighborRadius','Радіус сусідства','Симуляція',.02,.3,.005,.1,'u'),
  control('alignment','Спільний напрям','Симуляція',0,3,.05,1),
  control('cohesion','Згуртованість','Симуляція',0,3,.05,.8),
  control('separation','Розштовхування','Симуляція',0,3,.05,.4),
  {key:'vortexAxis',label:'Вісь вихору',group:'Симуляція',type:'select',value:1,options:[[0,'X'],[1,'Y'],[2,'Z']]},
  control('fieldScale','Масштаб поля','Симуляція',.5,8,.1,2),
  control('fieldRate','Темп поля','Симуляція',.1,3,.05,.7),
  control('randomness','Варіативність','Симуляція',0,2,.05,.4),
  control('ruleSeed','Seed руху','Симуляція',0,10000,1,47),
  control('ruleTransition','Перетікання правил','Симуляція',.3,5,.1,1.4,'s'),
  control('motionX','Рух по X','Рух',0,2,.05,1,'×'),
  control('motionY','Рух по Y','Рух',0,2,.05,1,'×'),
  control('motionZ','Рух по Z','Рух',0,2,.05,1,'×'),
  control('depthScale','Глибина портрета','Рух',.4,2,.05,1,'×'),
  control('spread','Розсипання','Рух',0,1.3,.01,.72),
  control('sineAmp','Сила sine-руху','Рух',.2,3,.05,1,'×'),
  control('motionRate','Швидкість sine','Рух',.25,3,.05,1,'×'),
  control('flowStrength','Сила потоку','Рух',0,2,.02,1,'×'),
  control('flowRate','Швидкість потоку','Рух',.25,2,.05,1,'×'),
  control('foldStrength','Тонкі складки','Рух',0,2,.02,1,'×'),
  control('coherence','Узгодженість фаз','Рух',0,1,.02,0,'%'),
  control('morphRate','Темп 200 ключів','Рух',.25,2,.05,1,'×'),
  control('flockStrength','Сила зграї','Рух',0,1,.02,1,'%'),
  control('forceStrength','Сила дотику','Дотик і хвиля',0,3,.05,1,'×'),
  control('hoverStrength','Сила наведення','Дотик і хвиля',0,.5,.01,.12),
  control('contactLag','Інерція контакту','Дотик і хвиля',.06,.6,.01,.16,'s'),
  control('releaseTime','Згасання жесту','Дотик і хвиля',.15,1.5,.05,.5,'s'),
  control('contactDepthTolerance','Допуск глибини повторів','Дотик і хвиля',.005,.25,.005,.08,'u'),
  {key:'holdRepeat',label:'Хвилі при утриманні',group:'Дотик і хвиля',type:'boolean',value:false},
  control('forceRadius','Область сили','Дотик і хвиля',.04,.35,.005,Math.sqrt(.035),'u'),
  control('touchEnergy','Енергія імпульсу','Дотик і хвиля',.1,3,.05,1,'×'),
  control('sourceRadius','Розмір джерела','Дотик і хвиля',.012,.08,.001,.025,'u'),
  control('repeatInterval','Повтор утримання','Дотик і хвиля',.2,2,.05,.45,'s'),
  control('waveSpeed','Швидкість хвилі','Дотик і хвиля',.5,1.35,.05,1,'×'),
  control('waveLife','Тривалість хвилі','Дотик і хвиля',.25,4,.05,-1/120/Math.log(.994),'s'),
  control('afterglow','Післясвітіння','Дотик і хвиля',.04,.65,.01,-1/120/Math.log(.935),'s'),
  control('waveGain','Яскравість фронту','Світло',.1,5,.05,2,'×'),
  control('exposure','Експозиція','Світло',.5,8,.1,3.7),
  control('bloomAmount','Сила bloom','Світло',0,1.8,.05,.75),
  control('bloomRadius','Радіус bloom','Світло',.25,2.5,.05,1,'×'),
  control('background','Чорна точка','Світло',0,.055,.001,0),
  {key:'baseColor',label:'Колір пилу',group:'Світло',type:'color',value:'#82a6cf'},
  {key:'glowColor',label:'Колір фронту',group:'Світло',type:'color',value:'#a1d6ff'},
  control('aperture','Діафрагма / DOF','Оптика і камера',0,100,1,22),
  control('focus','Фокусна відстань','Оптика і камера',.15,5,.01,3.05,'u'),
  {key:'focusAuto',label:'Автофокус за дотиком',group:'Оптика і камера',type:'boolean',value:false},
  control('focusLag','Інерція фокусу','Оптика і камера',.05,2,.05,.2,'s'),
  {key:'orbit',label:'Легкий обліт',group:'Оптика і камера',type:'boolean',value:true},
  control('orbitAngle','Кут обльоту','Оптика і камера',0,.75,.01,.32,'rad'),
  control('cameraRate','Темп камери','Оптика і камера',.25,2,.05,1,'×'),
  {key:'flight',label:'Проліт усередину',group:'Оптика і камера',type:'boolean',value:false},
  control('flightDepth','Глибина прольоту','Оптика і камера',0,1,.02,1,'%'),
  control('volume','Гучність','Аудіоаналіз',0,1,.01,.55,'%'),
  control('audioGain','Чутливість аналізу','Аудіоаналіз',.1,4,.05,1,'×'),
  control('audioGate','Поріг тиші','Аудіоаналіз',.001,.08,.001,.008),
  control('audioThreshold','Поріг атак','Аудіоаналіз',.05,1.8,.05,.35),
  control('audioCooldown','Між атаками','Аудіоаналіз',.08,1.5,.02,.24,'s'),
  control('audioAttack','Attack огинаючої','Аудіоаналіз',.01,.3,.01,.04,'s'),
  control('audioRelease','Release огинаючої','Аудіоаналіз',.05,2,.05,.35,'s'),
  control('audioSmoothing','Згладжування FFT','Аудіоаналіз',0,.9,.05,.1),
  control('bassSwell','Роздування від баса','Аудіоаналіз',0,.2,.005,.065,'%'),
  control('bassAttack','Наростання роздування','Аудіоаналіз',.02,.3,.01,.06,'s'),
  control('bassRelease','Повернення після баса','Аудіоаналіз',.15,3,.05,.8,'s'),
  control('bassDepthDelay','Затримка між шарами','Аудіоаналіз',0,.4,.01,.08,'s'),
  {key:'fftSize',label:'Вікно FFT',group:'Аудіоаналіз',type:'select',value:4096,options:[[1024,'1024 · швидко'],[2048,'2048'],[4096,'4096 · баланс'],[8192,'8192 · низькі частоти']]},
  {key:'hud',label:'Монітор CPU / GPU',group:'Продуктивність',type:'boolean',value:true},
  {key:'adaptive',label:'Адаптивна роздільність',group:'Продуктивність',type:'boolean',value:false},
  {key:'targetFPS',label:'Ціль адаптації',group:'Продуктивність',type:'select',value:60,options:[[30,'30 FPS'],[60,'60 FPS']]}
];
export const controlsByKey=Object.fromEntries(controlSchema.map(s=>[s.key,s]));
export const defaultSettings=Object.fromEntries(controlSchema.map(s=>[s.key,s.value]));
export const quickKeys=['density','spread','sineAmp','waveGain','exposure','aperture','focus','volume'];
export const bandDefaults=[['sub','Саб',20,60],['bass','Бас',60,160],['body','Тіло',160,500],['mid','Середина',500,2000],['presence','Атаки',2000,6000],['treble','Верх',6000,12000],['air','Повітря',12000,20000]].map(([id,label,lo,hi])=>({id,label,lo,hi,gain:1}));
export const routeSources=[...bandDefaults.map(b=>[b.id,b.label]),['rms','Гучність / RMS'],['lowHit','Низ · атака'],['highHit','Верх · атака']];
export const routeTargets=[['wave','3D-хвиля'],['spread','Розсипання'],['sineAmp','Sine-амплітуда'],['flowStrength','Потік'],['flockStrength','Зграя'],['waveGain','Світіння фронту'],['exposure','Експозиція'],['pointSize','Розмір точки'],['ruleStrength','Вплив правил'],['randomness','Варіативність'],['motionZ','Рух по Z']];
export const waveRegions=[['contact','Контакт / центр'],['forehead','Чоло'],['left','Ліва скроня'],['right','Права скроня'],['beard','Борода']];
export const defaultRoutes=[
  {source:'lowHit',target:'wave',amount:1.1,region:'forehead',mode:'add',enabled:true},
  {source:'highHit',target:'wave',amount:.45,region:'beard',mode:'add',enabled:true},
  {source:'sub',target:'spread',amount:.10,region:'contact',mode:'add',enabled:true},
  {source:'mid',target:'flowStrength',amount:.10,region:'contact',mode:'add',enabled:true},
  {source:'treble',target:'waveGain',amount:.18,region:'contact',mode:'add',enabled:true}
];
export function validateSetting(key,value){if(!Object.hasOwn(controlsByKey,key))throw Error('Невідомий параметр: '+key);const s=controlsByKey[key];if(s.type==='boolean'){if(typeof value!=='boolean')throw Error(s.label+': потрібне true/false');}else if(s.type==='color'){if(typeof value!=='string'||!/^#[\da-f]{6}$/i.test(value))throw Error(s.label+': потрібен колір #RRGGBB');}else if(!Number.isFinite(value)||(s.type==='select'?!s.options.some(([v])=>v===value):value<s.min||value>s.max))throw Error('Недопустиме значення: '+s.label);return value;}
export function makeConfig(){return {app:'PartyCLIs',version:1,name:'Reference Dust',settings:{...defaultSettings},bands:bandDefaults.map(b=>({...b})),routes:defaultRoutes.map(r=>({...r}))};}
export function validateConfig(input){
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  if(!object(input)||input.version!==1||input.app!=='PartyCLIs')throw Error('Потрібен пресет PartyCLIs версії 1');
  if(Object.keys(input).some(k=>!['app','version','name','settings','bands','routes'].includes(k)))throw Error('Невідоме поле пресету');
  const out=makeConfig();if(typeof input.name!=='string'||input.name.length>80)throw Error('Назва пресету: до 80 символів');out.name=input.name;
  if(!object(input.settings))throw Error('Відсутні settings');for(const [k,v] of Object.entries(input.settings)){if(k==='scoreSync'&&typeof v==='boolean')continue;out.settings[k]=validateSetting(k,v);}
  if(!Array.isArray(input.bands)||input.bands.length!==7)throw Error('Потрібні 7 частотних смуг');
  out.bands=input.bands.map((b,i)=>{if(!object(b)||b.id!==bandDefaults[i].id||Object.keys(b).some(k=>!['id','label','lo','hi','gain'].includes(k))||!Number.isFinite(b.lo)||!Number.isFinite(b.hi)||b.lo<0||b.hi>24000||b.hi<=b.lo||!Number.isFinite(b.gain)||b.gain<0||b.gain>4)throw Error('Некоректна смуга '+(i+1));return {...bandDefaults[i],lo:b.lo,hi:b.hi,gain:b.gain};});
  if(!Array.isArray(input.routes)||input.routes.length>16)throw Error('Максимум 16 маршрутів');
  out.routes=input.routes.map((r,i)=>{if(!object(r)||Object.keys(r).some(k=>!['source','target','amount','region','mode','enabled'].includes(k)))throw Error('Некоректний маршрут '+(i+1));if(!routeSources.some(([id])=>id===r.source)&&r.source!=='scoreHit'||!routeTargets.some(([id])=>id===r.target)||!waveRegions.some(([id])=>id===r.region)||!['add','multiply'].includes(r.mode)||typeof r.enabled!=='boolean'||!Number.isFinite(r.amount)||Math.abs(r.amount)>2)throw Error('Некоректний маршрут '+(i+1));if(r.target==='wave'&&!r.source.endsWith('Hit'))throw Error('Для хвилі обери джерело «атака»');return {...r};}).filter(r=>r.source!=='scoreHit');
  return out;
}
export function parseConfig(text){if(typeof text!=='string'||text.length>131072)throw Error('Пресет перевищує 128 KiB');return validateConfig(JSON.parse(text));}
export function resolveRoutes(config,signal){
  const values={...config.settings},events=[];
  values.flockStrength=config.settings.mode===1?config.settings.flockStrength:0;
  if(config.settings.mode===2)values.spread*=.13;
  for(const r of config.routes){if(!r.enabled)continue;if(r.target==='wave'){for(const e of signal.events||[])if(e.source===r.source)events.push({region:r.region,strength:e.value*r.amount,source:r.source});continue;}const v=signal.sources?.[r.source]||0,s=controlsByKey[r.target];values[r.target]=r.mode==='multiply'?values[r.target]*(1+v*r.amount):values[r.target]+v*r.amount*(s.max-s.min);}
  for(const s of controlSchema)if(s.type==='number')values[s.key]=Math.max(s.min,Math.min(s.max,values[s.key]));return {values,events};
}
export const presetNames=['Reference Dust','Bass Sculpture','High-Frequency Silk','Touch Resonance','Portrait Murmuration','Macro Focus'];
export function presetConfig(name){if(!presetNames.includes(name))throw Error('Невідомий пресет');const c=makeConfig();c.name=name;const variants={
  'Bass Sculpture':{spread:.75,flowStrength:1.15,waveGain:3.1,waveLife:2.1,afterglow:.22,bassSwell:.12,bassRelease:1.1},
  'High-Frequency Silk':{spread:.40,pointSize:.7,foldStrength:1.7,sineAmp:1.6,waveGain:2.7,afterglow:.08},
  'Touch Resonance':{spread:.28,touchEnergy:1.8,sourceRadius:.037,waveLife:2.4,waveGain:3.0},
  'Portrait Murmuration':{mode:1,physicsMode:2,ruleStrength:1.4,spread:.7,flockStrength:1,flowStrength:1.2,sineAmp:1.4},
  'Macro Focus':{spread:.45,aperture:42,focusLag:.65,flight:true,flightDepth:.86,cameraRate:.6}
};Object.assign(c.settings,variants[name]||{});if(name==='Touch Resonance')c.routes=c.routes.filter(r=>r.target!=='wave');if(name==='Portrait Murmuration')c.routes.push({source:'body',target:'flockStrength',amount:.6,region:'contact',mode:'add',enabled:true});return c;}
export function drawParticleId(index,count=1048576){let x=index>>>0;x^=x>>>10;x=Math.imul(x,741103)&(count-1);x^=x>>>7;return x;}
export function validGpuMs(nanoseconds,disjoint=false){const value=nanoseconds/1e6;return !disjoint&&Number.isFinite(value)&&value>0&&value<2000?value:null;}
export function adaptiveRenderScale(scale,gpuMs,targetFPS){if(!Number.isFinite(gpuMs)||gpuMs<=0)return scale;const budget=1000/targetFPS;return gpuMs>budget*.88?Math.max(.5,scale-.1):gpuMs<budget*.55?Math.min(1,scale+.05):scale;}
