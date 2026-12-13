// The source grid is 256 x 256. Measure distance before displacing any points.
const N=256
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
function cell(x,y){
 const u=Math.round((x/1.5+.5)*255),v=Math.round((1-y)*127.5)
 return Math.max(0,Math.min(255,u))+N*Math.max(0,Math.min(255,v))
}
function envelopes(points,gaussian){
 const d=new Float32Array(N*N)
 for(let i=0;i<points.length;i+=4)d[cell(points[i],points[i+1])]=N
 for(let j=0;j<N;j++)d[j]=d[N*N-1-j]=d[j*N]=d[j*N+255]=0
 for(const step of [1,-1]){
  for(let i=step===1?257:N*N-258;i>=257&&i<N*N-257;i+=step){
   if(d[i])d[i]=Math.min(d[i],1+d[i-step],1+d[i-step*N],Math.SQRT2+d[i-step*(N+1)],Math.SQRT2+d[i-step*(N-1)])
  }
 }
 const a=d.map(x=>gaussian?+(x>29):smooth((x-3)/47))
 if(!gaussian)return a
 // Separable Gaussian on an eroded matte prevents light leaking at the photo boundary.
 const kernel=Array.from({length:73},(_,i)=>Math.exp(-.5*((i-36)/12)**2))
 const total=kernel.reduce((a,b)=>a+b)
 let src=a
 for(const stride of [1,N]){
  const dst=new Float32Array(N*N)
  for(let i=0;i<src.length;i++){
   const x=stride===1?i%N:Math.floor(i/N)
   for(let j=Math.max(-36,-x);j<=Math.min(36,255-x);j++)dst[i]+=src[i+j*stride]*kernel[j+36]/total
  }
  src=dst
 }
 return src.map((v,i)=>v*smooth(d[i]/12))
}
export function particles(points,count,edge='mist'){
 if(!points.length||points.length%4)throw Error('Missing portrait samples')
 const mask=envelopes(points,edge==='gaussian')
 const result=new Float32Array(count*4)
 let seed=4141,n=0
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<count;i++){
  const j=Math.floor(random()*points.length/4)*4
  const x=points[j],y=points[j+1],z=points[j+2],l=points[j+3]
  const r=Math.hypot((x+.036)/.695,(y-.015)/.91)
  const m=mask[cell(x,y)]*smooth((1.04-r)/.55)
  const mist=edge==='mist',thin=edge==='thin'
  const probability=mist?.28*m**.68:thin?.51*m:.68
  if(m<.002||random()>probability)continue
  const stray=random()<(mist?.18:.04)
  const spread=.009+(mist?.155:.055)*(1-m)**2+(stray?.32:0)
  const variance=()=>random()+random()+random()-1.5
  const shade=(thin?1:mist?m**.24:Math.sqrt(m))*(stray?.65:1)
  result[n++]=x+variance()*spread
  result[n++]=y+variance()*spread
  result[n++]=z+variance()*spread
  result[n++]=Math.min(1,(.045+.95*l)*shade*(.87+.26*random()))
 }
 if(!n)throw Error('No visible samples in the portrait')
 return result.slice(0,n)
}
