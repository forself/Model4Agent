/*! Model4Agent | MIT | Image model catalog and local ZIP control */
(()=>{
  'use strict';
  function mount(host,{ui=globalThis.ModelBricks,privateSession=false,onChange=()=>{},onState=()=>{}}={}){
    const api=globalThis.Model4AgentVision;
    const controls=[],buttons=[],links=[],rows=[];
    const loc=ui.Locale;
    loc.register('zh-TW','vision',{
      portrait:'人像去背',object:'物件去背',enhance:'放大與降噪',download:'下載 ZIP',load:'載入模型 ZIP',
      unload:'卸載',stop:'取消',verify:'核對與載入',process:'本機運算',title:'模型大小、授權與 SHA-256',
      ready:'已載入',done:'完成',cancelled:'已取消',error:'處理失敗',empty:'尚未載入模型',
      note:'下載進度請看瀏覽器。保留模型 ZIP，不必解壓。關閉分頁後需要重新選檔。',
      privacy:'敏感模式僅載入本機 ZIP。',pick:'使用本機檔案'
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
    const phases={verify:'核對檔案',init:'初始化',remove:'建立遮罩',upscale:'放大',denoise:'降噪'};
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
    const title=el(root,'div','vp-title');
    const summary=el(title,'span','vp-size');
    const desc=el(root,'details','vp-details');
    el(desc,'summary',null,t('title'));
    const facts=el(desc,'p');
    const sha=el(desc,'code');
    const actions=el(root,'div','vp-actions');
    const status=el(root,'div','vp-status');status.id='vpStatus';status.setAttribute('role','status');
    const bar=mountAt(root,'Progress',{controlOnly:true,max:100,value:0},'vpProgress');
    bar.element.setAttribute('aria-label',t('process'));
    el(root,'small',null,t(privateSession?'privacy':'note'));
    let selected=api.catalog[0],active=null,job=null,blocked=false,destroyed=false;
    const size=m=>(m.bytes/1048576).toFixed(1)+' MiB';
    for(const item of api.catalog){
      const b=action(catalog,'vp-'+item.kind,t(item.kind),()=>select(item));
      buttons.push(b);rows.push({b,item});
      if(!privateSession){
        const w=mountAt(title,'Link',{text:t('download'),scope:'external',href:item.url},'vp-download-'+item.kind);
        w.element.referrerPolicy='no-referrer';links.push({w,item});
      }
    }
    const picker=mountAt(actions,'FileInput',{accept:'.zip,application/zip',multiple:false,onChange:files=>{
      const f=files[0];picker.clear();if(f)load(f);
    }},'vpFile');
    picker.element.hidden=true;
    const open=action(actions,'vpLoad',t('load'),()=>picker.element.click(),'primary');
    const unload=action(actions,'vpUnload',t('unload'),()=>{api.unload();active=null;report(t('empty'));sync();onChange(selected,null);});
    const stop=action(actions,'vpStop',t('stop'),()=>job?.abort());
    function report(msg,error=false){
      status.textContent=msg;status.dataset.error=String(error);
    }
    function select(item){
      selected=item;sync();
      onChange(selected,active);
    }
    function sync(){
      const busy=!!job||blocked;
      for(const {b,item} of rows)b.element.setAttribute('aria-pressed',String(item===selected));
      for(const {w,item} of links)w.element.hidden=item!==selected;
      summary.textContent=selected.name+' · '+size(selected);
      facts.textContent=selected.archive+' · '+selected.license;
      sha.textContent=selected.sha256;
      for(const b of [...buttons,open,unload])b.setDisabled(busy);
      stop.element.hidden=!job;unload.element.hidden=!active;
      bar.element.hidden=!job;
      root.dataset.active=active?.kind||'';root.dataset.selected=selected.kind;
      root.setAttribute('aria-busy',String(busy));
      onState({selected,active,busy});
    }
    async function operate(title,fn){
      if(job||blocked)throw Error(t('process'));
      const control=job=new AbortController();
      bar.setValue(0);report(title+' 0%');sync();
      try{
        const value=await fn({signal:control.signal,onProgress:(p,stage)=>{
          if(job!==control||control.signal.aborted)return;
          const pct=Math.max(0,Math.min(Math.round(p),100));
          bar.setValue(pct);report((phases[stage]||title)+' '+pct+'%');
        }});
        control.signal.throwIfAborted();
        report((title===t('verify')?t('ready'):t('done'))+' · '+active.name);
        return value;
      }catch(e){
        if(control.signal.aborted||e.name==='AbortError'){
          api.unload();active=null;report(t('cancelled'));
        }else {
          active=api.current;
          report(errors[e.message]||e.message||t('error'),true);
        }
        throw e;
      }finally{job=null;if(!destroyed)sync();}
    }
    async function load(file){
      if(job||blocked)return;
      api.unload();active=null;
      try{
        await operate(t('verify'),async opt=>{
          const result=await api.load(file,opt);
          active=api.catalog.find(m=>m.id===result.id);
          if(!active)throw Error(t('error'));
          select(active);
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
    return {run,destroy,select:kind=>select(api.catalog.find(m=>m.kind===kind)||selected),
      get active(){return active},get selected(){return selected}, get busy(){return !!job},
      cancel:()=>job?.abort(),disable(value){blocked=value;sync()}};
  }
  globalThis.Model4AgentVisionPanel=Object.freeze({mount});
})();
