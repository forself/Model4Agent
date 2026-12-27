/*! Model4Agent | MIT */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const api=globalThis.Model4Agent,ui=globalThis.ModelBricks;
  const privateSession=location.hash==='#private';
  if (!api||!ui||!globalThis.Model4AgentPanel)return;
  $('scope').textContent=privateSession?'敏感模式僅載入本機 ZIP，關閉分頁即清除模型與輸入。':
    '預設在瀏覽器執行，可切換到本機伺服器或雲端。每次傳送前都能核對內容。';
  $('external').hidden=privateSession;
  const report=$('advice');
  const memory=navigator.deviceMemory;
  const small=memory?memory<8:matchMedia('(max-width: 840px)').matches;
  report.textContent=small?'先試 0.5B，記憶體有限時建議一次載入一種模型。':
    '先試 0.5B。若需要較長的回答且能預留 4 GiB 記憶體，可選 1.5B。';
  if(!globalThis.WebAssembly||!globalThis.Worker||!globalThis.crypto?.subtle) {
    report.textContent='此瀏覽器缺少本機推論功能，請改用新版 Chrome 或 Edge。';
  }
  const expected=['vendor/bricks.js','startup.js'];
  if(document.scripts.length!==expected.length||Array.from(document.scripts).some((node,i)=>node.getAttribute('src')!==expected[i])){
    $('warning').hidden=false;
  }
  const components=[];
  function mount(slot,type,options) {
    const view=new ui[type](options);
    view.mount($(slot));
    view.element.dataset.bricksMounted=type;
    components.push(view);
    return view;
  }
  if(!privateSession)mount('privacy','BasicButton',{type:'custom',styleMode:'stylesheet',variant:'secondary',
    customLabel:'進入敏感模式',showIcon:false,onClick:()=>{location.hash='#private';}});
  else $('privacy').textContent='敏感模式 · 僅限本機';
  const list=globalThis.Model4AgentImagePacks;
  const catalog=$('pictureCatalog'),notice=$('pictureStatus');
  const addNode=(parent,tag,txt='')=>{const el=document.createElement(tag);el.textContent=txt;parent.append(el);return el};
  for(const pack of list){
    const item=addNode(catalog,'article');
    item.dataset.model=pack.id;
    addNode(item,'h3',pack.label);
    addNode(item,'p',pack.hint);
    const size=pack.bytes<1048576?Math.ceil(pack.bytes/1024)+' KiB':(pack.bytes/1048576).toFixed(1)+' MiB';
    const place=addNode(item,'div');place.id='pack-'+pack.id;
    if(privateSession)place.textContent=pack.archive+' · '+size;
    else mount(place.id,'Link',{text:'下載模型 · '+size,href:pack.url});
    const info=addNode(item,'details');addNode(info,'summary','授權與檔案驗證');
    addNode(info,'small',pack.license+' · '+pack.archive+' · SHA-256 '+pack.sha256);
  }
  const packFile=mount('pictureVerify','FileInput',{accept:'.zip',multiple:false,async onChange(files){
    const file=files[0];packFile.clear();if(!file)return;
    const record=list.find(m=>m.bytes===file.size);
    if(!record){notice.textContent='檔案大小不符，請選擇上方五款模型的原始 ZIP。';return}
    verify.setDisabled(true);notice.textContent='正在驗證 '+record.label+'…';
    try{
      const digest=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
      notice.textContent=hash===record.sha256?record.label+' · SHA-256 驗證通過，可於 Image4Agent 載入。':'檔案雜湊不符，請重新下載模型。';
    }catch{notice.textContent='此瀏覽器無法完成驗證，請檢查可用記憶體。'}finally{verify.setDisabled(false)}
  }});
  packFile.element.id='picturePackFile';packFile.element.hidden=true;
  const verify=mount('pictureVerify','BasicButton',{type:'custom',styleMode:'stylesheet',variant:'secondary',showIcon:false,customLabel:'驗證本機模型 ZIP',onClick:()=>packFile.element.click()});
  if(!privateSession)mount('pictureVerify','Link',{text:'開啟 Image4Agent',href:'https://bricks4agent.japaneast.cloudapp.azure.com/Image4Agent/'});
  const input=(slot,id,maxLength)=>{
    const view=mount(slot,'TextArea',{rows:3,maxLength,sizing:'fixed',sizingToggle:false});
    view.textarea.id=id;
    return view.textarea;
  };
  const query=input('querySlot','query',160), passages=input('passageSlot','passages',1400);
  query.value='申請退款的期限是多久？';
  passages.value='可在收到商品後七天內申請退款。\n週末與國定假日暫停出貨。';
  function button(id,label,variant,onClick) {
    const b=mount('runActions','BasicButton',{type:'custom',styleMode:'stylesheet',variant,customLabel:label,showIcon:false,onClick});
    b.element.id=id;
    return b;
  }
  let epoch=0,running=false;
  const run=button('run','開始試跑','primary',execute);
  const stop=button('stop','停止試跑','plain',()=>{
    ++epoch;
    if(link.remote)link.cancel();
    else api.unload(panel.selected.kind);
    end();
    clear();
    $('runtime').textContent=link.remote?'已停止等待，已傳送的內容無法撤回。':'已停止並卸載試跑模型。';
  });
  const hints={
    llm:'依據原文回答。請核對回答中的數字與日期。',
    embedding:'比較問題與每一段文字的向量，餘弦相似度越大，語意越接近。',
    reranker:'逐段評估問題與原文的相關程度。分數僅供同一次查詢排序。'
  };
  const link=Model4AgentConnection.mount($('connection'),{privateSession,onChange:refresh});
  const panel=Model4AgentPanel.mount($('manager'),{privateSession,onChange:refresh,onSelect:refresh});
  function clear(){
    $('result').hidden=true;
    $('result').textContent='';
    $('runtime').textContent='';
  }
  function refresh(){
    if (!running)clear();
    const m=panel.selected, ready=link.remote||api.active(m.kind)?.id===m.id;
    const optional=$('optional');
    if(optional.dataset.mode!==link.mode){
      optional.dataset.mode=link.mode;
      optional.open=link.mode==='device';
      optional.hidden=link.mode==='local'||link.mode==='cloud';
      optional.querySelector('summary').hidden=link.mode!=='hybrid';
    }
    $('tryTitle').textContent=link.remote?'試跑連線模型':'在本機試跑';
    $('trialModel').textContent=link.remote?link.label:m.name;
    $('trialHelp').textContent=link.remote?'直接輸入問題，或加入原文。混合模式會先在瀏覽器挑選最多兩段相關原文。':hints[m.kind];
    $('scope').textContent=privateSession?'敏感模式僅載入本機 ZIP，關閉分頁即清除模型與輸入。':
      link.remote?'回答將使用選定的服務。送出前請核對目的地與內容。':'預設在瀏覽器執行，可切換到本機伺服器或雲端。每次傳送前都能核對內容。';

    run.setDisabled(!ready||running||panel.busy);
    stop.element.hidden=!running;
    if(!running&&!ready)$('runtime').textContent='請先在上方載入選定的模型。';
  }
  function end(){
    running=false;
    panel.setDisabled(false);link.setDisabled(false);
    query.readOnly=passages.readOnly=false;
    refresh();
  }
  async function execute() {
    if(running||panel.busy)return;
    clear();
    const question=query.value.trim(),texts=passages.value.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
    if(!question||(!link.remote&&!texts.length)||texts.length>8){
      $('runtime').textContent=link.remote?'請輸入問題，原文最多 8 段。':'請輸入問題，以及 1 至 8 段原文。';return;
    }
    const m=panel.selected,ticket=++epoch, start=performance.now();
    running=true;
    panel.setDisabled(true);link.setDisabled(true);
    query.readOnly=passages.readOnly=true;
    refresh();
    $('runtime').textContent='正在本機執行…';
    let output='', status='';
    try {
      if(link.remote){
        let chosen=texts;
        if(texts.length&&link.mode==='hybrid'){
          const scores=texts.map(t=>[...new Set(question.toLowerCase())].filter(c=>t.toLowerCase().includes(c)).length);
          if(api.active('embedding')){
            const [q,...vs]=await api.embed([question,...texts]);
            if(epoch!==ticket)return;
            vs.forEach((v,i)=>scores[i]=v.reduce((s,x,k)=>s+x*q[k],0));
          }
          if(api.active('reranker')){
            const ranked=await api.rank(question,texts);
            if(epoch!==ticket)return;
            ranked.forEach((score,i)=>scores[i]=score);
          }
          chosen=texts.map((t,i)=>({t,score:scores[i]})).sort((a,b)=>b.score-a.score).slice(0,2).map(v=>v.t);
        }
        output=await link.generate(chosen.length?
          {system:'請依據原文簡短回答。',prompt:'原文：'+chosen.join('\n')+'\n問題：'+question}:
          {prompt:question},{onProgress:({phase})=>$('runtime').textContent=phase});
      }else if(m.kind==='llm'){
        output=await api.generate({system:'你是文件助理。只能依據原文簡短回答問題，不推測。',prompt:'原文：'+texts.join('\n')+'\n問題：'+question},
          {onToken:text=>{if(ticket===epoch){$('result').hidden=false;$('result').textContent=text;}}});
      }else{
        let scores;
        if(m.kind==='embedding') {
          const [q,...v]=await api.embed([question,...texts]);
          scores=v.map(vector=>vector.reduce((s,x,i)=>s+x*q[i],0));
        } else scores=await api.rank(question,texts);
        output=scores.map((score,i)=>({score,i})).sort((a,b)=>b.score-a.score)
          .map(({score,i})=>'第 '+(i+1)+' 段　'+score.toFixed(3)+'　'+texts[i]).join('\n');
      }
      status='完成 · '+((performance.now()-start)/1000).toFixed(2)+' 秒';
    } catch(e) {status=e.name==='AbortError'?'已取消。':e.safeMessage||e.message;output='';}
    if(epoch!==ticket)return;
    end();
    $('runtime').textContent=status;
    $('result').textContent=output;
    $('result').hidden=!output;
  }
  ui.Locale.setLang('zh-TW');
  const clearImage=()=>{const c=$('visionPreview');c.hidden=true;c.width=c.height=1;};
  let imageRequest=0,trialPicture;
  const vision=globalThis.Model4AgentVisionPanel.mount($('visionHost'),{ui,privateSession,onChange(){
    ++imageRequest;clearImage();
  },onState(s){
    if(s.active!==s.selected)clearImage();
    trialPicture?.setDisabled(s.busy||s.active!==s.selected);
  }});
  const sample=mount('visionTrial','FileInput',{accept:'image/jpeg,image/png,image/webp',multiple:false,async onChange(files){
    const file=files[0];sample.clear();if(!file||vision.active!==vision.selected||vision.busy)return;
    const canvas=$('visionPreview'),status=$('vpStatus');
    canvas.hidden=true;
    const request=++imageRequest;
    let source;
    try{
      if(file.size>64*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('請選 64 MiB 內的 JPG、PNG 或 WebP。');
      source=await createImageBitmap(file);
      if(request!==imageRequest)return;
      const ratio=Math.min(1,256/Math.max(source.width,source.height));
      canvas.width=Math.max(1,Math.round(source.width*ratio));
      canvas.height=Math.max(1,Math.round(source.height*ratio));
      const g=canvas.getContext('2d');g.drawImage(source,0,0,canvas.width,canvas.height);
      const enhance=vision.active.kind==='enhance';
      const image=await vision.run(g.getImageData(0,0,canvas.width,canvas.height),{task:enhance?'upscale':'remove',scale:enhance?2:1,level:2});
      if(request!==imageRequest)return;
      canvas.width=image.width;canvas.height=image.height;
      g.putImageData(image,0,0);canvas.hidden=false;
      status.textContent+=' · '+image.width+' × '+image.height+' px';
    }catch(e){
      if(request===imageRequest&&e.name!=='AbortError'){
        clearImage();
        if(status.dataset.error!=='true')status.textContent='試跑失敗，請選擇 64 MiB 內可讀取的 JPG、PNG 或 WebP 圖片。';
        status.dataset.error='true';
      }
    }
    finally{source?.close();}
  }});
  sample.element.hidden=true;
  trialPicture=mount('visionTrial','BasicButton',{type:'custom',styleMode:'stylesheet',variant:'secondary',
    customLabel:'選圖試跑',showIcon:false,onClick:()=>sample.element.click()});
  trialPicture.element.id='trialPicture';trialPicture.setDisabled(true);
  $('visionTrial').append('載入後以最長邊 256 px 的縮圖試算去背或 2 倍放大。');
  [query,passages].forEach(el=>el.addEventListener('input',clear));
  addEventListener('pagehide',e=>{
    if(!e.persisted)vision.destroy();
    ++epoch;
    panel.cancel();
    end();
    if(privateSession)query.value=passages.value='';
  });
  addEventListener('hashchange',()=>{if(location.hash==='#private'&&!privateSession){++epoch;api.unload();link.reset();location.reload();}});
  refresh();
})();
