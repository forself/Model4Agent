// Bundled into the semantic worker. Do not silently accept a software device.
import * as ort from 'onnxruntime-web/webgpu';
let gpuStage='gpu-device';
async function bindHardware(){
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if(!adapter||adapter.info?.isFallbackAdapter)throw Error('No hardware device');
  const requiredFeatures=['shader-f16','subgroups'].filter(f=>adapter.features.has(f));
  const requiredLimits={};
  for(const k of ['maxBufferSize','maxStorageBufferBindingSize','maxComputeWorkgroupStorageSize',
    'maxComputeWorkgroupsPerDimension','maxComputeInvocationsPerWorkgroup','maxStorageBuffersPerShaderStage',
    'maxComputeWorkgroupSizeX','maxComputeWorkgroupSizeY','maxComputeWorkgroupSizeZ'])requiredLimits[k]=adapter.limits[k];
  const device=await adapter.requestDevice({requiredFeatures,requiredLimits});
  // Report only fixed stage codes. No document data or GPU error text.
  device.lost.then(()=>self.postMessage({type:'error',reason:'gpu-lost'}));
  device.addEventListener('uncapturederror',()=>self.postMessage({type:'error',reason:'gpu-validation'}));
  gpuStage='gpu-session';
  ort.env.webgpu.device=device;
}
