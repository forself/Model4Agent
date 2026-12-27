/*! Model4Agent · MIT · Local image repair. The model ZIP is optional. */
(()=>{
  'use strict';
  const pin=/* BEGIN PIN */{
  "id": "inpaint",
  "kind": "inpaint",
  "name": "Model4Agent Inpaint",
  "version": "1.8.0",
  "archive": "Model4Agent-inpaint-1.8.0.zip",
  "url": "https://github.com/forself/Model4Agent/releases/download/v1.8.0/Model4Agent-inpaint-1.8.0.zip",
  "license": "MIT",
  "bytes": 18767,
  "sha256": "5941ec62997262d06d124d05af9d16a808ec120741dffdebedc58faf6ec2e67c",
  "regions": {
    "worker.js": [
      39,
      12806
    ],
    "model.json": [
      12846,
      14731
    ]
  }
}/* END PIN */;
  const {regions,...info}=pin;
  const entry=Object.freeze(info),catalog=Object.freeze([entry]);
  const message={
    'invalid':'模型 ZIP 不相符，請使用清單提供的原始檔案。',
    'hash':'模型 ZIP 的 SHA-256 不符，已拒絕載入。',
    'secure':'請使用 HTTPS 或直接開啟本機 index.html。',
    'empty':'請先載入影像修補模型 ZIP。',
    'busy':'模型正在處理影像，請稍候。',
    'mask':'請繪出要移除的區域，並保留部分背景。',
    'size':'畫布與遮罩須同尺寸，且不超過 1,600 萬像素。',
    'repair':'影像修補失敗，請縮小圖片或改用 CPU。',
    'worker':'無法啟動本機修補引擎，請確認瀏覽器允許 Worker。'
  };
  const fail=code=>Object.assign(Error(message[code]),{code});
  const abort=()=>new DOMException('Cancelled','AbortError');
  const modeOf=value=>{
    if(value==='gpu')return 'webgpu';
    if(!['auto','cpu','webgpu'].includes(value))throw TypeError('Invalid backend');
    return value;
  };
  let pending=null,job=null,engine=null,archive=null,current=null,backend=null,fallback='',vendor='',preference='auto';
  function stop(){
    pending?.reject(abort());
    engine?.terminate();engine=null;
    backend=null;fallback='';vendor='';
  }
  function unload(){
    stop();current=archive=null;
    if(job){const x=job;job=null;x.reject(abort())}
  }
  function perform(options,action){
    if(job)return Promise.reject(fail('busy'));
    const {signal,onProgress}=options;
    if(signal?.aborted)return Promise.reject(abort());
    return new Promise((resolve,reject)=>{
      const state={reject,last:0};
      job=state;
      const ensure=()=>{if(job!==state||signal?.aborted)throw abort()};
      const notify=(percent,phase)=>{
        ensure();
        state.last=Math.max(state.last,Math.min(100,Math.floor(percent)));
        onProgress?.(state.last,phase);ensure();
      };
      const cancel=()=>{if(job===state)unload()};
      signal?.addEventListener('abort',cancel,{once:true});
      function cleanup(){
        signal?.removeEventListener('abort',cancel);
        if(job===state)job=null;
      }
      Promise.resolve().then(()=>{ensure();return action(ensure,notify)}).then(value=>{
        cleanup();resolve(value);
      },error=>{cleanup();reject(error)});
    });
  }
  function exchange(payload,transfer,notify,ms){
    return new Promise((resolve,reject)=>{
      const worker=engine;
      let t;
      function done(fn,value){
        if(worker!==engine||!pending)return;
        clearTimeout(t);pending=null;
        worker.onmessage=worker.onerror=worker.onmessageerror=null;
        fn(value);
      }
      pending={reject:e=>done(reject,e)};
      worker.onerror=e=>{e.preventDefault();done(reject,fail('worker'))};
      worker.onmessageerror=()=>done(reject,fail('worker'));
      worker.onmessage=({data})=>{
        if(!data||data.error)return done(reject,fail('repair'));
        if(data.percent!=null){
          try{notify(data.percent,data.stage)}catch(e){done(reject,e)}
          return;
        }
        done(resolve,data);
      };
      t=setTimeout(()=>done(reject,fail('worker')),ms);
      try{worker.postMessage(payload,transfer)}catch(e){done(reject,fail('worker'))}
    });
  }
  async function start(mode,ensure,notify){
    stop();ensure();
    const url=URL.createObjectURL(archive.worker);
    try{engine=new Worker(url)}finally{URL.revokeObjectURL(url)}
    const result=await exchange({init:true,mode,weights:archive.weights},[],notify,20000);
    ensure();
    if(!result.ready)throw fail('worker');
    ({backend,fallback,vendor}=result);
  }
  async function boot(mode,ensure,notify){
    try{await start(mode,ensure,notify)}
    catch(e){
      ensure();
      if(mode==='cpu')throw e;
      await start('cpu',ensure,notify);
      fallback='gpu-worker';
    }
  }
  function load(file,options={}){
    return perform(options,async(ensure,notify)=>{
      stop();current=archive=null;
      notify(0,'verify');
      if(!(file instanceof Blob)||file.size!==entry.bytes)throw fail('invalid');
      if(!globalThis.crypto?.subtle)throw fail('secure');
      const bytes=await file.arrayBuffer();
      const digest=await crypto.subtle.digest('SHA-256',bytes);ensure();
      if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')!==entry.sha256)throw fail('hash');
      notify(40,'init');
      const part=k=>new Uint8Array(bytes,regions[k][0],regions[k][1]-regions[k][0]);
      const model=JSON.parse(new TextDecoder().decode(part('model.json')));
      preference=modeOf(options.backend??'auto');
      archive={worker:new Blob([part('worker.js')],{type:'text/javascript'}),weights:model.weights};
      try{await boot(preference,ensure,notify);ensure()}
      catch(e){if(e.name!=='AbortError'){stop();archive=null}throw e}
      current=entry;notify(100,'init');return entry;
    });
  }
  function region(input,maskCanvas,maskMode){
    const {width,height}=input;
    if(!width||!height||width*height>16000000||maskCanvas.width!==width||maskCanvas.height!==height)throw fail('size');
    const maskData=maskCanvas.getContext('2d').getImageData(0,0,width,height).data;
    let alpha=maskMode==='alpha';
    if(maskMode==='auto')for(let i=3;i<maskData.length;i+=4)if(maskData[i]!==255){alpha=true;break}
    let left=width,top=height,right=-1,bottom=-1,count=0;
    const selected=i=>alpha?maskData[4*i+3]>0:
      (maskData[4*i]*.299+maskData[4*i+1]*.587+maskData[4*i+2]*.114)>127;
    for(let i=0,n=width*height;i<n;i++)if(selected(i)){
      const x=i%width,y=Math.floor(i/width);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;
    }
    if(!count||count===width*height)throw fail('mask');
    const pad=Math.min(512,Math.max(64,right-left+24,bottom-top+24));
    left=Math.max(0,left-pad);top=Math.max(0,top-pad);
    const w=Math.min(width,right+pad+1)-left,h=Math.min(height,bottom+pad+1)-top;
    const mask=new Uint8Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)mask[y*w+x]=+selected((top+y)*width+left+x);
    return {left,top,w,h,mask,src:input.getContext('2d').getImageData(left,top,w,h).data};
  }
  function run(input,maskCanvas,options={}){
    return perform(options,async(ensure,notify)=>{
      if(!current)throw fail('empty');
      const mode=modeOf(options.backend??preference);
      notify(0,'context');
      const {left,top,w,h,src,mask}=region(input,maskCanvas,options.maskMode??'auto');
      if(mode!==preference||!engine){
        await boot(mode,ensure,(_,phase)=>notify(5,phase));ensure();preference=mode;
      }
      const infer=async()=>{
        const a=src.slice(),b=mask.slice();
        const result=await exchange({src:a,mask:b,w,h,mode},[a.buffer,b.buffer],notify,180000);
        ensure();
        if(!(result.pixels instanceof Uint8ClampedArray)||result.pixels.length!==src.length)throw fail('repair');
        return result;
      };
      let reply;
      try{reply=await infer()}catch(e){
        ensure();
        if(backend!=='webgpu'){stop();throw e}
        notify(10,'fallback');await start('cpu',ensure,()=>{});ensure();
        fallback='gpu-worker';reply=await infer();
      }
      ensure();backend=reply.backend;fallback=reply.fallback||fallback;vendor=reply.vendor||'';
      const output=document.createElement('canvas');output.width=input.width;output.height=input.height;
      const ctx=output.getContext('2d');
      ctx.drawImage(input,0,0);
      ctx.putImageData(new ImageData(reply.pixels,w,h),left,top);
      notify(100,'repair');return output;
    });
  }
  globalThis.Model4AgentInpaint=Object.freeze({catalog,load,run,unload,
    get current(){return current},get backend(){return backend},get fallback(){return fallback},
    get vendor(){return vendor},get busy(){return !!job}
  });
})();
