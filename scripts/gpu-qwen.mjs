// Adapt the pinned Wllama 4.1.0 bundle for its nested, offline classic worker.
// build-text-gpu checks both original CPU archives' code and runtime digests.
// Reject mismatched transforms. Require a real device AND submitted work
// before announcing ready, then check for new work on every answer.
function telemetry(){
 const send=self.postMessage.bind(self);
 const stats={dispatch:0,submit:0,device:0,adapter:0,f16:false};
 let sent='';
 const update=()=>{
   const v=JSON.stringify(stats);
   if(v!==sent){sent=v;send({m4aWebGPU:stats});}
 };
 self.postMessage=function(...args){update();return send(...args);};
 function hook(proto,key,action){
   if(!proto)return;
   const orig=proto[key]; if(!orig)return;
   proto[key]=function(...args){
     const result=orig.apply(this,args);
     action(result);
     return result;
   };
 }
 hook(self.GPU?.prototype,'requestAdapter',p=>p.then(a=>{if(a){stats.adapter++;stats.f16=a.features.has('shader-f16');stats.software=!!a.info?.isFallbackAdapter;}else stats.noAdapter=true;update();},()=>{stats.noAdapter=true;update()}));
 hook(self.GPUAdapter?.prototype,'requestDevice',p=>p.then(d=>{
   stats.device++;update();
   d.addEventListener('uncapturederror',()=>{stats.validation=true;update()});
   d.lost.then(()=>{stats.lost=true;update()});
 },()=>{stats.failed=true;update()}));
 for(const key of ['dispatchWorkgroups','dispatchWorkgroupsIndirect'])hook(self.GPUComputePassEncoder?.prototype,key,()=>{stats.dispatch++;});
 hook(self.GPUQueue?.prototype,'submit',()=>{stats.submit++;if(stats.submit===1)update();});
}
function adapter(){
 const WorkerCtor = self.Worker;
 let stats={dispatch:0,submit:0,device:0}, lastDispatch=0, lastSubmit=0, failed=false;
 const send=self.postMessage.bind(self);
 self.Worker=class extends WorkerCtor{
  constructor(...args){
    super(...args);
    this.addEventListener('message',e=>{
     if(!e.data?.m4aWebGPU)return;
     e.stopImmediatePropagation();
     stats=e.data.m4aWebGPU;
     if(stats.noAdapter)fail('gpu-adapter');
     if(stats.failed)fail('gpu-device');
     if(stats.lost)fail('gpu-lost');
     if(stats.validation)fail('gpu-validation');
     if(stats.adapter&&(!stats.f16||stats.software))fail('unsupported');
    },true);
    this.addEventListener('error',()=>fail('gpu-worker'));
  }
 };
 function fail(reason){
  if(!failed)send({type:'error',phase:'webgpu',reason,gpu:stats});
  failed=true;
 }
 self.postMessage=(m,...rest)=>{
  if(failed)return;
  if(m.type==='error')return fail(m.phase==='load'?'gpu-session':'gpu-run');
  if(m.type==='ready'&&stats.device===0)return fail('gpu-device');
  if(m.type==='done'||m.type==='ready'){
    if(stats.dispatch<=lastDispatch||stats.submit<=lastSubmit)return fail('gpu-no-dispatch');
    lastDispatch=stats.dispatch;
    lastSubmit=stats.submit;
  }
  return send({...m,gpu:stats},...rest);
 };
}
export function makeGPUWorker(source){
 const patch=(original,replacement)=>{
  if(source.split(original).length!==2)throw Error('unexpected native worker');
  source=source.replace(original,()=>replacement);
 };
 patch('n_gpu_layers:0','n_gpu_layers:99999');
 patch('he("ready")','await ue.createChatCompletion({messages:[{role:"user",content:"."}],stream:!1,max_tokens:1,temperature:0,seed:771,cache_prompt:!1}),he("ready")');
 patch('de(t)?new Blob([t],{type:"text/javascript"})','de(t)?new Blob(['+JSON.stringify('('+telemetry.toString()+')();\n')+',t],{type:"text/javascript"})');
 return '('+adapter.toString()+')();\n'+source;
}
