// Match the demo crop and project luminance onto a generic curved surface.
// The editor never needs an uploaded photograph or a fitted personal mesh.
export async function readPortrait(file, mother=false) {
  const img = new Image()
  img.src = file ? URL.createObjectURL(file) : '../samples/'+(mother?'mother':'pearl')+'.jpg'
  try { await img.decode() } finally { if(file) URL.revokeObjectURL(img.src) }
  const [cx,cy,scale] = file ? [.5,.5,1] : mother ? [.47,.29,.45] : [.46,.44,.53]
  const image=document.createElement('canvas')
  image.width=image.height=256
  const ctx=image.getContext('2d')
  const h=Math.min(img.height,img.width/.75)*scale,w=h*.75
  ctx.drawImage(img,img.width*cx-w/2,img.height*cy-h/2,w,h,0,0,256,256)
  const data=ctx.getImageData(0,0,256,256).data
  const geometryFloats=new Float32Array(data.length*2)
  for(let i=0;i<data.length;i+=4){
    const u=(i/4%256/255-.5)*1.5,v=1-Math.floor(i/1024)/255*2
    const l=(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])/255
    const z=.28-.5*(u*u+v*v)+.08*l
    const x=u*(3.2-z)/3.2,y=v*(3.2-z)/3.2
    const visible=data[i+3]>=8 && (u/.74)**2+(v/.99)**2<1 ? 1:0
    geometryFloats.set([x,y,z,visible],i)
    geometryFloats.set([x,y,z-.42,visible],data.length+i)
  }
  return {image,geometryFloats}
}
