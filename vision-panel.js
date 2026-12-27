/*! Model4Agent | MIT | Image model catalog and local ZIP control
 * Shared WebGPU and CPU controls for Model4Agent and Image4Agent. */
(()=>{
  'use strict';
  function mount(host,{ui=globalThis.ModelBricks,privateSession=false,onChange=()=>{},onState=()=>{}}={}){
    const api=globalThis.Model4AgentVision;
    const controls=[],buttons=[],links=[];
    const loc=ui.Locale;
    loc.register('zh-TW','vision',{
      portrait:'人像去背',object:'物件去背',enhance:'放大與降噪',download:'下載 ZIP',load:'載入模型 ZIP',
      unload:'卸載',stop:'取消',verify:'核對與載入',process:'本機運算',title:'模型大小、授權與 SHA-256',
      ready:'已載入',done:'完成',cancelled:'已取消',error:'處理失敗',empty:'尚未載入模型',
      note:'下載進度請看瀏覽器。保留模型 ZIP，不必解壓。關閉分頁後需要重新選檔。',
      privacy:'敏感模式僅載入本機 ZIP。',pick:'使用本機檔案',
      category:'選擇用途',model:'選擇影像模型',defaultModel:'使用預設模型',
      switchPack:'請載入所選 ZIP。目前已載入',
      mode:'運算模式',auto:'自動',gpu:'優先 WebGPU',cpu:'僅 CPU',seconds:' 秒',
      newMode:'已更換模式。請重新載入模型 ZIP。',loadedIn:'載入 ',ranIn:'推論 ',
      autoHint:'依模型與裝置選擇，無法使用 WebGPU 時改用 CPU。切換模式會卸載模型並清除預覽。',
      cpuHint:'使用本機 CPU。更換模式會卸載模型並清除預覽。',
      gpuHint:'顯示卡加速可能增加記憶體用量，失敗時改用 CPU。切換模式會卸載模型並清除預覽。',
      fallback:{
        unsupported:'瀏覽器或裝置無法使用 WebGPU',
        'gpu-adapter':'無法查詢顯示卡',
        'gpu-adapter-timeout':'查詢顯示卡逾時',
        'gpu-origin':'加速器來源與網頁不同',
        'gpu-resource':'無法載入本機加速器',
        'gpu-resource-timeout':'載入加速器逾時',
        'gpu-integrity':'加速器內容驗證失敗',
        'gpu-worker':'無法啟動或連接背景運算程序',
        'gpu-device':'無法建立顯示卡連線',
        'gpu-lost':'與顯示卡的連線中斷',
        'gpu-validation':'顯示卡運算驗證失敗',
        'gpu-session':'無法在顯示卡上載入模型',
        'gpu-init':'加速器初始化失敗',
        'gpu-init-timeout':'加速器初始化逾時',
        'gpu-timeout':'顯示卡推論逾時',
        'gpu-run':'顯示卡推論失敗',
        policy:'自動模式為此模型選用 CPU'
      },
      retried:'加速器已重試一次',
      use:{
        modnet:'輕量人像去背，適合自拍。帽子與手持物可能要手動修補。',
        'ppmatting-v2':'均衡型人像去背，兼顧速度與輪廓細節。建議先試這款。',
        ppmatting:'精細人像去背，適合髮絲和衣物邊緣。運算較久，建議使用電腦。',
        u2netp:'快速物件去背，適合手機或批次處理。複雜輪廓可試 BiRefNet Lite 512。',
        'birefnet-lite-512':'精細物件去背，採用 512 省記憶體版。比 U²-NetP 慢且需要更多記憶體，建議先試一張。',
        waifu2x:'適合插畫。三級降噪、2× 放大，4× 會連續放大兩次。',
        'swin-photo':'適合照片。三級降噪、原生 2× 和 4× 放大。大圖運算較久，建議使用電腦。'
      }
    });
    const t=k=>loc.t('vision.'+k);
    const errors={
      'Unknown model ZIP size':'無法辨識模型 ZIP。請使用清單內的原始檔案。',
      'Model ZIP SHA-256 mismatch':'模型 ZIP 的 SHA-256 不符，已拒絕載入。',
      'SHA-256 requires HTTPS or file://':'請使用 HTTPS 或直接開啟本機 index.html。',
      'Load a vision model first':'請先載入模型 ZIP。',
      'Vision worker failed':'推論失敗，請確認裝置支援 WebAssembly SIMD 並重新載入模型。',
      'Image too large':'圖片過大，請先縮小圖片。'
    };
    const phases={verify:'核對檔案',init:'初始化',remove:'建立遮罩',upscale:'放大',denoise:'降噪',fallback:'改用 CPU',webgpu:'啟動 WebGPU','resource-retry':'重新載入加速器'};
    function el(parent,tag,css,text){
      const item=document.createElement(tag);if(css)item.className=css;
      if(text)item.textContent=text;parent.append(item);return item;
    }
    function mountAt(parent,type,opt,id){
      const w=new ui[type](opt);w.mount(parent);controls.push(w);
      w.element.dataset.bricksMounted=type;if(id)w.element.id=id;return w;
    }
    function action(parent,id,customLabel,onClick,variant='text'){
      return mountAt(parent,'BasicButton',{type:'custom',showIcon:false,styleMode:'stylesheet',variant,customLabel,onClick},id);
    }
    const root=el(host,'div','vp');
    const catalog=el(root,'div','vp-options');
    catalog.setAttribute('role','group');catalog.setAttribute('aria-label',t('category'));
    const byId=new Map(api.catalog.map(m=>[m.id,m]));
    const groups=new Map(),choice=new Map();
    for(const item of api.catalog){
      if(!groups.has(item.kind))groups.set(item.kind,[]);
      groups.get(item.kind).push(item);
    }
    for(const [kind,models] of groups){
      choice.set(kind,models[0]);
      buttons.push(action(catalog,'vp-'+kind,t(kind),()=>select(choice.get(kind))));
    }
    const model=mountAt(root,'Dropdown',{size:'large',placeholder:t('defaultModel'),
      onChange:id=>select(byId.get(id)||groups.get(selected.kind)[0])},'vpModel');
    model.selector.setAttribute('aria-label',t('model'));
    const hint=el(root,'div','vp-hint');
    hint.id='vpHint';model.selector.setAttribute('aria-describedby',hint.id);
    const title=el(root,'div','vp-title');
    const summary=el(title,'span','vp-size');
    const desc=el(root,'details','vp-details');
    el(desc,'summary',null,t('title'));
    const facts=el(desc,'p');
    const sha=el(desc,'code');
    let mode='auto',initTime='',inferTime='';
    const modeField=el(root,'div','lab-field');
    el(modeField,'span',null,t('mode'));
    const engine=mountAt(modeField,'Dropdown',{
      items:['auto','gpu','cpu'].map(value=>({value,label:t(value)})),value:mode,
      size:'large',onChange:changeMode
    },'vpBackend');
    const modeHint=el(root,'div','vp-hint');
    modeHint.id='vpBackendHint';
    engine.selector.setAttribute('aria-label',t('mode'));
    engine.selector.setAttribute('aria-describedby',modeHint.id);
    const actions=el(root,'div','vp-actions');
    const status=el(root,'div','vp-status');status.id='vpStatus';status.setAttribute('role','status');
    const result=el(root,'div','vp-hint');result.id='vpBackendStatus';result.setAttribute('role','status');
    const bar=mountAt(root,'Progress',{controlOnly:true,max:100,value:0},'vpProgress');
    bar.element.setAttribute('aria-label',t('process'));
    el(root,'small',null,t(privateSession?'privacy':'note'));
    let selected=api.catalog[0],active=null,job=null,blocked=false,destroyed=false;
    const size=m=>(m.bytes/1048576).toFixed(1)+' MiB';
    if(!privateSession)for(const item of api.catalog){
      const w=mountAt(title,'Link',{text:t('download'),scope:'external',href:item.url},'vp-download-'+item.id);
      w.element.setAttribute('aria-label',t('download')+' · '+item.name);
      w.element.referrerPolicy='no-referrer';links.push({w,item});
    }
    const picker=mountAt(actions,'FileInput',{accept:'.zip,application/zip',multiple:false,onChange:files=>{
      const f=files[0];picker.clear();if(f)load(f);
    }},'vpFile');
    picker.element.hidden=true;
    const open=action(actions,'vpLoad',t('load'),()=>picker.element.click(),'primary');
    const unload=action(actions,'vpUnload',t('unload'),()=>{api.unload();active=null;select(selected);});
    const stop=action(actions,'vpStop',t('stop'),()=>job?.abort());
    function report(msg,error=false){
      status.textContent=msg;status.dataset.error=String(error);
    }
    function changeMode(next){
      if(destroyed||job||blocked||next===mode)return;
      mode=next;
      const loaded=!!active;
      api.unload();active=null;
      select(selected);
      if(loaded)report(t('newMode'));
    }
    const actual=()=>api.backend==='webgpu'?'WebGPU':api.backend==='cpu'?'CPU':'';
    function showBackend(){
      if(!active){initTime='';inferTime='';}
      const backend=active&&api.backend||'';
      const why=backend==='cpu'&&mode!=='cpu'?api.fallback||'':'';
      root.dataset.mode=mode;root.dataset.backend=backend;root.dataset.fallback=why;
      const retried=!!backend&&api.resourceRetried;
      root.dataset.resourceRetried=String(retried);
      result.hidden=!backend;
      result.textContent=backend?[actual(),initTime&&t('loadedIn')+initTime,
        inferTime&&t('ranIn')+inferTime,retried&&t('retried'),why&&t('fallback.'+why)].filter(Boolean).join(' · '):'';
    }
    function select(item){
      if(!item||destroyed||job||blocked)return;
      selected=item;
      choice.set(item.kind,item);
      report(!active?t('empty'):(active===selected?t('ready'):t('switchPack'))+' · '+active.name);
      sync();
      onChange(selected,active);
    }
    function sync(){
      const busy=!!job||blocked;
      const models=groups.get(selected.kind);
      for(const b of buttons)b.element.setAttribute('aria-pressed',String(b.element.id==='vp-'+selected.kind));
      if(root.dataset.selected!==selected.kind){
        model.setItems(models.map(m=>({value:m.id,label:m.name})));
        model.element.hidden=models.length===1;
      }
      if(model.getValue()!==selected.id)model.setValue(selected.id);
      model.setDisabled(busy);
      engine.setDisabled(busy);
      modeHint.textContent=t(mode+'Hint');
      showBackend();
      for(const {w,item} of links)w.element.hidden=item!==selected;
      hint.textContent=t('use.'+selected.id);
      summary.textContent=(models.length===1?selected.name+' · ':'')+size(selected)+' · '+selected.license;
      facts.textContent=selected.archive+' · '+selected.license;
      sha.textContent=selected.sha256;
      for(const b of [...buttons,open,unload])b.setDisabled(busy);
      stop.element.hidden=!job;unload.element.hidden=!active;
      bar.element.hidden=!job;
      root.dataset.active=active?.kind||'';root.dataset.selected=selected.kind;
      root.dataset.activeId=active?.id||'';root.dataset.selectedId=selected.id;
      root.setAttribute('aria-busy',String(busy));
      onState({selected,active,busy});
    }
    async function operate(title,fn){
      if(job||blocked)throw Error(t('process'));
      const control=job=new AbortController();
      const start=performance.now();
      inferTime='';
      bar.setValue(0);report(title+' 0%');sync();
      try{
        const value=await fn({signal:control.signal,onProgress:(p,stage)=>{
          if(job!==control||control.signal.aborted)return;
          const pct=Math.max(0,Math.min(Math.round(p),100));
          bar.setValue(pct);report((phases[stage]||title)+' '+pct+'%');
        }});
        control.signal.throwIfAborted();
        const elapsed=((performance.now()-start)/1000).toFixed(2)+t('seconds');
        if(title===t('verify'))initTime=elapsed;else inferTime=elapsed;
        report((title===t('verify')?t('ready'):t('done'))+' · '+active.name);
        return value;
      }catch(e){
        if(control.signal.aborted||e.name==='AbortError'){
          api.unload();active=null;report(t('cancelled'));
        }else {
          active=api.current;
          const memory = /bad_alloc|out of memory|memory allocation|Array buffer allocation failed/i.test(e.message);
          report(memory ? (selected.id==='birefnet-lite-512'
            ? '記憶體不足，請關閉其他分頁，或載入較輕量的 U²-NetP 模型包。'
            : '記憶體不足，請關閉其他分頁後重新載入模型。') : errors[e.message]||e.message||t('error'),true);
        }
        throw e;
      }finally{job=null;if(!destroyed)sync();}
    }
    async function load(file){
      if(job||blocked)return;
      api.unload();active=null;
      onChange(selected,null);
      try{
        await operate(t('verify'),async opt=>{
          const result=await api.load(file,{...opt,backend:mode});
          active=byId.get(result.id);
          if(!active)throw Error(t('error'));
          selected=active;
          choice.set(active.kind,active);
          onChange(selected,active);
        });
      }catch{ /* details are shown by operate() */ }
    }
    function run(pixels,options){
      if(!active||active!==selected)throw Error(t('empty'));
      return operate(t('process'),opts=>api.run(pixels,{...options,...opts}));
    }
    function destroy(){
      if(destroyed)return;
      destroyed=true;job?.abort();api.unload();
      for(const c of controls)c.destroy();
      root.remove();
    }
    report(t('empty'));sync();
    return {run,destroy,select:kind=>select(choice.get(kind)),selectId:id=>select(byId.get(id)),
      get active(){return active},get selected(){return selected}, get busy(){return !!job},
      get timing(){return active===selected&&active&&inferTime?actual()+' · '+inferTime:'';},
      cancel:()=>job?.abort(),disable(value){blocked=value;sync()}};
  }
  globalThis.Model4AgentVisionPanel=Object.freeze({mount});
})();
