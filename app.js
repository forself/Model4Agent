/*! Model4Agent | MIT */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const api=globalThis.Model4Agent,ui=globalThis.ModelBricks;
  const privateSession=location.hash==='#private';
  if (!api||!ui||!globalThis.Model4AgentPanel)return;
  $('scope').textContent=privateSession?'敏感模式僅載入本機 ZIP，關閉分頁即清除模型與輸入。':
    '只下載需要的模型。文件問答、語意比對和段落重排都在這台裝置執行。';
  $('external').hidden=privateSession;
  const report=$('advice');
  const memory=navigator.deviceMemory;
  const small=memory?memory<8:matchMedia('(max-width: 840px)').matches;
  report.textContent=small?'先試 0.5B，記憶體有限時建議一次載入一種模型。':
    '先試 0.5B。若需要較長的回答且能預留 4 GiB 記憶體，可選 1.5B。';
  if(!globalThis.WebAssembly||!globalThis.Worker||!globalThis.crypto?.subtle) {
    report.textContent='此瀏覽器缺少本機推論功能，請改用新版 Chrome 或 Edge。';
  }
  if(Array.from(document.scripts).some(node=>!['vendor/bricks.js','catalog.js','manager.js','panel.js','app.js'].includes(node.getAttribute('src')))){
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
  const stop=button('stop','停止並卸載','plain',()=>{
    ++epoch;
    api.unload(panel.selected.kind);
    end();
    clear();
    $('runtime').textContent='已停止並卸載試跑模型。';
  });
  const hints={
    llm:'依據原文回答。請核對回答中的數字與日期。',
    embedding:'比較問題與每一段文字的向量，餘弦相似度越大，語意越接近。',
    reranker:'逐段評估問題與原文的相關程度。分數僅供同一次查詢排序。'
  };
  const panel=Model4AgentPanel.mount($('manager'),{privateSession,onChange:refresh,onSelect:refresh});
  function clear(){
    $('result').hidden=true;
    $('result').textContent='';
    $('runtime').textContent='';
  }
  function refresh(){
    if (!running)clear();
    const m=panel.selected, ready=api.active(m.kind)?.id===m.id;
    $('trialModel').textContent=m.name;
    $('trialHelp').textContent=hints[m.kind];
    run.setDisabled(!ready||running||panel.busy);
    stop.element.hidden=!running;
    if(!running&&!ready)$('runtime').textContent='請先在上方載入選定的模型。';
  }
  function end(){
    running=false;
    panel.setDisabled(false);
    query.readOnly=passages.readOnly=false;
    refresh();
  }
  async function execute() {
    if(running||panel.busy)return;
    clear();
    const question=query.value.trim(),texts=passages.value.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
    if(!question||!texts.length||texts.length>8){
      $('runtime').textContent='請輸入問題，以及 1 至 8 段原文。';return;
    }
    const m=panel.selected,ticket=++epoch, start=performance.now();
    running=true;
    panel.setDisabled(true);
    query.readOnly=passages.readOnly=true;
    refresh();
    $('runtime').textContent='正在本機執行…';
    let output='', status='';
    try {
      if(m.kind==='llm'){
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
    } catch(e) {status=e.message;output='';}
    if(epoch!==ticket)return;
    end();
    $('runtime').textContent=status;
    $('result').textContent=output;
    $('result').hidden=!output;
  }
  [query,passages].forEach(el=>el.addEventListener('input',clear));
  addEventListener('pagehide',()=>{
    ++epoch;
    panel.cancel();
    end();
    if(privateSession)query.value=passages.value='';
  });
  refresh();
})();
