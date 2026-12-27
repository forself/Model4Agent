// MIT · Model4Agent contributors. Module code, weights and shader are verified
// as bytes of the same local archive before the browser starts this worker.
const net=createModel();
const progress=(percent,stage)=>postMessage({percent,stage});
const directions=[[1,0],[0,1],[1,1],[1,-1]];
let gpu, lost=false, model, fallback='', mode;
async function gpuInit() {
  if(!navigator.gpu)throw Error('unsupported');
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if(!adapter||adapter.info?.isFallbackAdapter||adapter.isFallbackAdapter)throw Error('unsupported');
  const device=await adapter.requestDevice();
  device.lost.then(()=>{lost=true});
  const shader=device.createShaderModule({code:shaderSource});
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:shader,entryPoint:'repair'}});
  return {device,pipeline,vendor:adapter.info?.vendor||''};
}
async function runGPU(src,gap,w,h,first) {
  if(lost)throw Error('gpu-lost');
  const {device,pipeline}=gpu;
  const allocated=[];
  const make=(size,usage,initial)=>{
    const b=device.createBuffer({size,usage,mappedAtCreation:!!initial});
    allocated.push(b);
    if(initial){
      new Uint8Array(b.getMappedRange()).set(new Uint8Array(initial.buffer,initial.byteOffset,initial.byteLength));
      b.unmap();
    }
    return b;
  };
  const u=GPUBufferUsage,n=src.byteLength;
  if(n>device.limits.maxStorageBufferBindingSize||n>device.limits.maxBufferSize)throw Error('gpu-limit');
  device.pushErrorScope('validation');
  device.pushErrorScope('out-of-memory');
  try {
    const out=make(n,u.STORAGE|u.COPY_SRC);
    const read=make(n,u.COPY_DST|u.MAP_READ);
    const buffers=[make(n,u.STORAGE,src),make(gap.byteLength,u.STORAGE,gap),
      make(model.byteLength,u.STORAGE,model),out,make(16,u.UNIFORM,new Uint32Array([w,h,first,0]))];
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
      entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))});
    const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
    pass.setPipeline(pipeline);pass.setBindGroup(0,group);
    pass.dispatchWorkgroups(Math.ceil(w/8),Math.ceil(h/8));pass.end();
    encoder.copyBufferToBuffer(out,0,read,0,n);device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const result=new Uint8ClampedArray(read.getMappedRange().slice(0));
    read.unmap();
    if(lost)throw Error('gpu-lost');
    return result;
  }finally{
    for(const b of allocated)b.destroy();
    const errors=await Promise.all([device.popErrorScope(),device.popErrorScope()]);
    if(errors.some(Boolean))throw Error('gpu-run');
  }
}

// Chebyshev distance to the nearest visible pixel, so rays skip whole spans
// of missing data and never read a color from inside the removed object.
function distanceField(mask,w,h) {
  const gap=new Uint32Array(mask.length);
  let first=-1;
  for(let i=0;i<gap.length;i++){
    if(!mask[i]){first=i;continue;}
    const x=i%w;
    let d=x?gap[i-1]:w+h;
    if(i>=w){
      d=Math.min(d,gap[i-w]);
      if(x)d=Math.min(d,gap[i-w-1]);
      if(x+1<w)d=Math.min(d,gap[i-w+1]);
    }
    gap[i]=1+d;
  }
  if(first<0)throw Error('full-mask');
  for(let i=gap.length-1;i>=0;i--){
    if(!gap[i])continue;
    const x=i%w;
    let d=x+1<w?gap[i+1]:w+h;
    if(i+w<gap.length){
      d=Math.min(d,gap[i+w]);
      if(x)d=Math.min(d,gap[i+w-1]);
      if(x+1<w)d=Math.min(d,gap[i+w+1]);
    }
    gap[i]=Math.min(gap[i],1+d);
  }
  return {gap,first};
}
function runCPU(src,gap,w,h,first) {
  const out=src.slice(),c=new Float32Array(16),aux=new Float32Array(16);
  const x=new Float32Array(32),act=new Float32Array(48),p=new Float32Array(4);
  function ray(col,row,dx,dy){
    let k=1;
    for(;;){
      const u=col+dx*k,v=row+dy*k;
      if(u<0||v<0||u>=w||v>=h)return 0;
      const d=gap[v*w+u];
      if(!d)return k;
      k+=d;
    }
  }
  for(let i=0;i<gap.length;i++){
    if(i%Math.max(1,Math.floor(gap.length/25))===0)progress(15+Math.floor(60*i/gap.length),'repair');
    if(!gap[i])continue;
    const col=i%w,row=Math.floor(i/w);
    let donor=-1;
    for(let d=0;d<4;d++){
      const [dx,dy]=directions[d],k=d*4;
      let l=ray(col,row,-dx,-dy),r=ray(col,row,dx,dy);
      if(!l&&!r){aux[k+3]=2;continue;}
      let a=4*(i-l*(dy*w+dx)),b=4*(i+r*(dy*w+dx));
      aux[k+3]=+(!l||!r);
      if(!l){l=r;a=b}
      if(!r){r=l;b=a}
      let delta=0;
      for(let j=0;j<4;j++){
        c[k+j]=(src[a+j]*r+src[b+j]*l)/(255*(l+r));
        delta=Math.max(delta,Math.abs(src[a+j]-src[b+j]));
      }
      aux[k]=delta/255;aux[k+1]=Math.abs(l-r)/(l+r);aux[k+2]=(l+r)/(l+r+24);
      donor=k;
    }
    for(let k=0;k<16;k+=4)if(aux[k+3]===2){
      for(let j=0;j<4;j++)c[k+j]=donor<0?src[4*first+j]/255:c[donor+j];
      aux[k]=aux[k+1]=0;aux[k+2]=aux[k+3]=1;
    }
    net.features(c,aux,x);net.forward(x,model,act,p);
    for(let j=0;j<4;j++)out[4*i+j]=255*(p[0]*c[j]+p[1]*c[4+j]+p[2]*c[8+j]+p[3]*c[12+j]);
  }
  return out;
}

// Learn repeating structure from this image only. Score translations by the
// visible ring around the selection and coverage of the hole. A weak match
// cannot replace the neural estimate. Never feed painted pixels back in.
function texture(src,gap,w,h,out){
  let n=0,ring=0,x0=w,y0=h,x1=0,y1=0;
  for(let i=0;i<gap.length;i++)if(gap[i]){
    const x=i%w,y=Math.floor(i/w);
    x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
    n++;if(gap[i]===1)ring++;
  }
  if(n<12||ring<5)return;
  const anchors=[],inside=[];
  const skipA=Math.ceil(ring/160),skipI=Math.ceil(n/128);
  let a=0,b=0;
  for(let i=0;i<gap.length;i++)if(gap[i]){
    if(b++%skipI===0)inside.push([i%w,Math.floor(i/w)]);
    if(gap[i]!==1||a++%skipA!==0)continue;
    const x=i%w,y=Math.floor(i/w);
    for(const [dx,dy] of directions)for(const sign of [-1,1]){
      const u=x+sign*dx,v=y+sign*dy;
      if(u>=0&&u<w&&v>=0&&v<h&&!gap[v*w+u])anchors.push([u,v]);
    }
  }
  if(!anchors.length)return;
  let best=10,shiftX=0,shiftY=0;
  const test=(dx,dy)=>{
    let count=0,error=0;
    for(let k=0;k<inside.length;k++){
      const u=inside[k][0]+dx,v=inside[k][1]+dy;
      if(u>=0&&u<w&&v>=0&&v<h&&!gap[v*w+u])count++;
    }
    if(count<.7*inside.length)return;
    const coverage=count/inside.length;
    count=0;
    for(let k=0;k<anchors.length;k++){
      const x=anchors[k][0],y=anchors[k][1],u=x+dx,v=y+dy;
      if(u<0||v<0||u>=w||v>=h||gap[v*w+u])continue;
      const i=4*(y*w+x),j=4*(v*w+u);
      for(let c=0;c<4;c++)error+=Math.abs(src[i+c]-src[j+c]);
      count++;
      if(error>best*anchors.length*3)return;
    }
    if(count<.65*anchors.length)return;
    const score=error/(3*count)+5*(1-coverage)+2*(1-count/anchors.length);
    if(score<best){best=score;shiftX=dx;shiftY=dy}
  };
  const range=Math.min(Math.max(w,h)-1,Math.max(64,Math.ceil(1.4*Math.max(x1-x0+1,y1-y0+1))+24));
  for(let r=1;r<=range&&best>.001;r+=1+Math.floor(r/360)){
    for(const [dx,dy] of directions){test(dx*r,dy*r);test(-dx*r,-dy*r)}
  }
  if(best>=10)return;
  const weight=(1-best/10)**2;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const u=x+shiftX,v=y+shiftY,i=y*w+x,j=v*w+u;
    if(!gap[i]||u<0||u>=w||v<0||v>=h||gap[j])continue;
    const mix=weight*Math.min(1,gap[i]/(1+.4*best));
    for(let k=0;k<4;k++)out[4*i+k]+=mix*(src[4*j+k]-out[4*i+k]);
  }
}

function limit(p,ms){
  let timer;
  return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('gpu-timeout')),ms)})])
    .finally(()=>clearTimeout(timer));
}
function engine(){return {backend:gpu?'webgpu':'cpu',fallback,vendor:gpu?.vendor||''}}
function retry(error){
  fallback=['unsupported','gpu-limit','gpu-lost','gpu-timeout'].includes(error.message)?error.message:'gpu-error';
  gpu?.device.destroy();gpu=null;
}
self.onmessage=async({data})=>{
  try {
    if(data.init){
      mode=data.mode;
      model=new Float32Array(data.weights);
      if(model.length!==net.count||!model.every(Number.isFinite))throw Error('weights');
      if(mode!=='cpu'){
        progress(60,'webgpu');
        try{gpu=await limit(gpuInit(),12000)}catch(e){retry(e)}
      }
      return postMessage({ready:true,...engine()});
    }
    const {src,mask,w,h}=data;
    const {gap,first}=distanceField(mask,w,h);
    progress(10,'context');
    let pixels;
    if(gpu&&data.mode!=='cpu'){
      try{pixels=await limit(runGPU(src,gap,w,h,first),45000)}
      catch(e){retry(e);progress(14,'fallback')}
    }
    if(!pixels)pixels=runCPU(src,gap,w,h,first);
    progress(80,'texture');
    texture(src,gap,w,h,pixels);
    postMessage({pixels,...engine(),backend:data.mode==='cpu'?'cpu':engine().backend},[pixels.buffer]);
  }catch(e){postMessage({error:e.message==='full-mask'?'full-mask':'repair'})}
};
