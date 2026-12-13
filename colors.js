const hex={
 silver:['#a8c6df','#00d9ff','#fe3089'],
 ice:['#b8d9ff','#449aff','#b5ffff'],
 amber:['#ffaf58','#fff0ad','#ff5828'],
 iris:['#b19bff','#22f1eb','#ac48ff'],
 jade:['#91dcca','#d9ff6c','#1cdcbf'],
 ember:['#ff8465','#ff3824','#ffc33d']
}
const rgb=s=>s.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
export const palettes=Object.fromEntries(Object.entries(hex).map(([k,v])=>[k,v.map(rgb)]))
export function chooser(params,visible){
 const key=Object.hasOwn(hex,params.get('palette'))?params.get('palette'):'silver'
 const names=['base','cold','hot']
 const pick=hex[key].map((c,i)=>/^[a-f0-9]{6}$/i.test(params.get(names[i])||'')?'#'+params.get(names[i]):c)
 const values=pick.map(rgb)
 if(!visible)return values
 const box=document.createElement('aside')
 box.id='swatches'
 const style=document.createElement('style')
 style.textContent=`
 #swatches{position:fixed;z-index:8;top:50%;right:2vw;transform:translateY(-50%);border:1px solid #fff2;background:#101014cf;padding:8px;display:grid;gap:7px;justify-items:center;border-radius:26px;backdrop-filter:blur(14px)}
 #swatches[hidden]{display:none}
 #swatches button,#swatches input{position:static;opacity:1;appearance:none;display:block;width:28px;height:28px;cursor:pointer;border:2px solid #121217;outline:none;border-radius:50%;padding:0}
 #swatches button[aria-pressed=true],#swatches :focus-visible{outline:1px solid white}
 #swatches input{border-radius:7px;background:transparent;border:0}
 #swatches input::-webkit-color-swatch-wrapper{padding:1px}
 #swatches input::-webkit-color-swatch{border:1px solid #fff5;border-radius:6px}
 #swatches hr{width:24px;border:0;border-top:1px solid #fff4;margin:2px}
 @media(max-width:720px){#swatches{top:auto;bottom:calc(16px + env(safe-area-inset-bottom));right:50%;transform:translateX(50%);display:flex;gap:5px}#swatches hr{height:20px;width:1px;background:#fff4}#swatches button,#swatches input{width:clamp(23px,7vw,29px);height:clamp(23px,7vw,29px)}form{bottom:83px!important}body:has(form) canvas{height:65%;top:5%}}
 `
 document.head.append(style);document.body.append(box)
 const fields=names.map((name,i)=>{
  const input=document.createElement('input')
  input.type='color';input.value=pick[i];input.title=['Portrait','Wave A','Wave B'][i]
  input.setAttribute('aria-label',input.title)
  input.oninput=()=>{values[i]=rgb(input.value);params.set(name,input.value.slice(1));save(null)}
  return input
 })
 function save(active){
  for(const button of box.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.title===active))
  history.replaceState(null,'','?'+params)
 }
 for(const [name,colors] of Object.entries(hex)){
  const button=document.createElement('button')
  button.title=name;button.setAttribute('aria-label',name)
  button.style.background='linear-gradient(140deg,'+colors.join(',')+')'
  button.onclick=()=>{
   colors.forEach((v,i)=>{values[i]=rgb(v);fields[i].value=v;params.delete(names[i])})
   params.set('palette',name);save(name)
  }
  box.append(button)
 }
 box.append(document.createElement('hr'),...fields)
 save(key)
 return values
}
