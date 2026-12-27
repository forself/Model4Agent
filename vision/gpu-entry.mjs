let handler, device, failed=false, stage='gpu-init';
const send=self.postMessage.bind(self);
const fail=reason=>{if(!failed){failed=true;send({error:'WebGPU unavailable',reason})}};
self.postMessage=(message,transfers)=>{
 if(failed)return;
 if(message.error)return fail(stage);
 if(message.ready){
  const {vendor,architecture,isFallbackAdapter}=device.adapterInfo;
  if(isFallbackAdapter)return fail('gpu-device');
  message.gpu={vendor,architecture};
 }
 send(message,transfers);
};
self.onmessage=async e=>{
 try{
  if(e.data.parts){
   stage='gpu-adapter';
   const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
   if(!adapter||adapter.info?.isFallbackAdapter)return fail(stage);
   stage='gpu-device';
   const requiredFeatures=['shader-f16','subgroups'].filter(f=>adapter.features.has(f));
   const requiredLimits={};
   for(const k of ['maxBufferSize','maxStorageBufferBindingSize','maxComputeWorkgroupStorageSize','maxComputeWorkgroupsPerDimension','maxComputeInvocationsPerWorkgroup','maxStorageBuffersPerShaderStage','maxComputeWorkgroupSizeX','maxComputeWorkgroupSizeY','maxComputeWorkgroupSizeZ'])requiredLimits[k]=adapter.limits[k];
   device=await adapter.requestDevice({requiredFeatures,requiredLimits});
   device.lost.then(()=>fail('gpu-lost'));
   device.addEventListener('uncapturederror',()=>fail('gpu-validation'));
   stage='gpu-init';
   ort.env.webgpu.device=device;
   const keys=Object.keys(e.data.parts);
   const key='birefnet-lite-512.onnx';
   if(keys.includes(key))e.data.parts[key]=new Blob([await promote(new Uint8Array(await e.data.parts[key].arrayBuffer()),!device.features.has('shader-f16'))]);
   handler=(keys.includes('birefnet-lite-512.onnx')?init2:keys.some(k=>k.startsWith('ppmatting')||k.startsWith('photo-'))?init1:init0)();
  }
  stage=e.data.parts?'gpu-session':'gpu-run';
  await handler(e);
 }catch{fail(stage)}
};
