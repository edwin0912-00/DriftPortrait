// World-space input smoothing, independent of GPU picking, light and camera focus.
export class ContactField {
  constructor() { this.point=[0,0,0];this.velocity=[0,0,0];this.target=[0,0,0];this.amount=0;this.amountVelocity=0;this.targetAmount=0;this.initialized=false; }
  aim(point,amount) {
    if(!Array.isArray(point)||point.length<3||!point.slice(0,3).every(Number.isFinite)||!Number.isFinite(amount))return false;
    if(!this.initialized){this.point=point.slice(0,3);this.initialized=true;}
    this.target=point.slice(0,3);this.targetAmount=Math.max(0,Math.min(1.5,amount));return true;
  }
  release(amount=0){this.targetAmount=Math.max(0,Math.min(1.5,amount));}
  step(dt,lag=.12,release=.4) {
    dt=Math.min(.05,Math.max(0,dt));if(!dt)return this.value();
    // Exact critically damped spring; changing targets never replaces position or velocity.
    const spring=(x,v,target,tau)=>{const w=2/Math.max(.035,tau),d=x-target,c=v+w*d,e=Math.exp(-w*dt);return [target+(d+c*dt)*e,(v-w*c*dt)*e];};
    for(let i=0;i<3;i++)[this.point[i],this.velocity[i]]=spring(this.point[i],this.velocity[i],this.target[i],lag);
    [this.amount,this.amountVelocity]=spring(this.amount,this.amountVelocity,this.targetAmount,this.targetAmount<this.amount?release:lag);
    return this.value();
  }
  value(){return [...this.point,Math.max(0,Math.min(1.5,this.amount))];}
  moving(){return Math.abs(this.amount-this.targetAmount)>1e-5||Math.abs(this.amountVelocity)>1e-5||this.point.some((v,i)=>Math.abs(v-this.target[i])>1e-5||Math.abs(this.velocity[i])>1e-5);}
}

export function pointOnContactPlane(x,y,rect,camera,focal,depth){
  if(![x,y,rect.width,rect.height,focal,depth].every(Number.isFinite)||rect.width<=0||rect.height<=0||focal<=0||depth<=.035)return null;
  const vx=((x-rect.left)/rect.width*2-1)*(rect.width/rect.height)*depth/focal+(camera.x||0);
  const vy=(1-(y-rect.top)/rect.height*2)*depth/focal+(camera.y||0),vz=camera.z-depth;
  const cy=Math.cos(camera.yaw),sy=Math.sin(camera.yaw),cp=Math.cos(camera.pitch),sp=Math.sin(camera.pitch),z=-sp*vy+cp*vz;
  return [cy*vx-sy*z,cp*vy+sp*vz,sy*vx+cy*z-.2];
}
