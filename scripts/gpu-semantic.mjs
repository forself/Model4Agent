// Bundled into the semantic worker. Do not silently accept a software device.
import * as ort from 'onnxruntime-web/webgpu';
async function bindHardware(){
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if(!adapter||adapter.info?.isFallbackAdapter)throw Error('No hardware device');
  const requiredFeatures=['shader-f16','subgroups'].filter(f=>adapter.features.has(f));
  const requiredLimits={};
  for(const k of ['maxBufferSize','maxStorageBufferBindingSize','maxComputeWorkgroupStorageSize',
    'maxComputeWorkgroupsPerDimension','maxComputeInvocationsPerWorkgroup','maxStorageBuffersPerShaderStage',
    'maxComputeWorkgroupSizeX','maxComputeWorkgroupSizeY','maxComputeWorkgroupSizeZ'])requiredLimits[k]=adapter.limits[k];
  const device=await adapter.requestDevice({requiredFeatures,requiredLimits});
  const fail=()=>self.postMessage({type:'error'});
  device.lost.then(fail);
  device.addEventListener('uncapturederror',fail);
  ort.env.webgpu.device=device;
}
