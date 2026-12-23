// Runs only in a disposable, isolated worker inside the verified model pack.
// A Blob is supplied directly to wllama. No download, model manager or persisted chat.
import {Wllama} from '@wllama/wllama';

// A nested module worker created from a blob can fail under file://. This
// pinned CPU runtime emits a self-contained script with no module imports.
// Restrict this adapter to the disposable worker and locally created blobs.
const NativeWorker=self.Worker;
self.Worker=class LocalCPUWorker extends NativeWorker {
  constructor(url,options){
    if (typeof url!=='string'||!url.startsWith('blob:')) throw Error('Local worker required');
    super(url,{...options,type:'classic'});
  }
};
let engine;
const quiet = () => {};
const logger={log:quiet,debug:quiet,info:quiet,warn:quiet,error:quiet};
const send=(type,data={})=>self.postMessage({type,...data});
self.onmessage=async ({data})=>{
  try{
    if(data.type==='load'){
      const url=URL.createObjectURL(data.wasm);
      try{
        engine=new Wllama({default:url},{logger,suppressNativeLog:true});
        await engine.loadModel([data.model],{
          n_ctx:2048, n_batch:256, n_threads:1, n_gpu_layers:0, rpc_workers:0,
          n_parallel:1, use_mmap:false
        });
        send('ready');
      }finally{URL.revokeObjectURL(url)}
      return;
    }
    if(data.type!=='generate'||!engine)throw Error('Model not initialized');
    // Keep untrusted source text out of ChatML control tokens.
    const clean=value=>value.replace(/<\|/gu,'＜｜').replace(/\|>/gu,'｜＞');
    const messages=[
      {role:'system',content:clean(data.system)},
      {role:'user',content:clean(data.prompt)}
    ];
    let answer='';
    const stream=await engine.createChatCompletion({
      messages,stream:true,max_tokens:160,temperature:0,seed:771,
      cache_prompt:false,repeat_penalty:1.08
    });
    for await (const chunk of stream){
      const token=chunk?.choices?.[0]?.delta?.content;
      if(token){
        answer+=token;
        send('text',{answer});
      }
    }
    if(!answer.trim())throw Error('No model output');
    send('done',{answer:answer.trim()});
  }catch(error){
    send('error',{phase:data.type});
  }
};
