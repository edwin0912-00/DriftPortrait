// Adapt the V7 damped wave to scattered samples: occupied 3D cells, six
// connected neighbors, no distance ring drawn into the framebuffer.
const W=76,H=96,D=44,plane=W*H,size=plane*D,scale=40
const clip=(v,n)=>Math.max(1,Math.min(n-2,Math.round(v*scale+n/2)))
const cell=(x,y,z)=>clip(x,W)+W*clip(y,H)+plane*clip(z,D)
export function resonance(points){
 const index=new Int32Array(points.length/4),occupied=new Uint8Array(size),active=[]
 const height=new Float32Array(size),velocity=new Float32Array(size),light=new Float32Array(size)
 for(let i=0;i<points.length;i+=4){
  const k=cell(points[i],points[i+1],points[i+2])
  index[i/4]=k
  if(!occupied[k]){occupied[k]=1;active.push(k)}
 }
 let remaining=0,carry=0
 function seed(x,y,power){
  const cx=clip(x,W),cy=clip(y,H)
  if(Math.abs(x)>.94||Math.abs(y)>1.17)return
  for(let z=1;z<D-1;z++)for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
   const k=cx+i+(cy+j)*W+z*plane
   if(occupied[k])velocity[k]+=power*.15*Math.max(0,1-(i*i+j*j)/5)**2
  }
  remaining=2.4
 }
 function clear(){height.fill(0);velocity.fill(0);light.fill(0);remaining=carry=0}
 function step(dt){
  if(remaining<=0)return
  remaining-=dt
  if(remaining<=0){clear();return}
  carry+=dt
  while(carry>=1/120){
   carry-=1/120
   for(let j=0;j<active.length;j++){
    const k=active[j],h=height[k]
    const lap=(height[k-1]-h)*occupied[k-1]+(height[k+1]-h)*occupied[k+1]
     +(height[k-W]-h)*occupied[k-W]+(height[k+W]-h)*occupied[k+W]
     +(height[k-plane]-h)*occupied[k-plane]+(height[k+plane]-h)*occupied[k+plane]
    velocity[k]=(velocity[k]+lap*.029)*.951
   }
   for(let j=0;j<active.length;j++){
    const k=active[j]
    height[k]=(height[k]+velocity[k])*.997
    light[k]=Math.max(Math.abs(velocity[k])*14,light[k]*.935)
   }
  }
 }
 return {seed,step,clear,index,light}
}
