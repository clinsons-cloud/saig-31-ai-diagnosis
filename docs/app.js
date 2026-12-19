'use strict';
const $=s=>document.querySelector(s);
const h=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const btn=(act,label,cls='',i='')=>'<button type="button" data-act="'+act+'" class="'+cls+'" data-i="'+i+'">'+label+'</button>';
const id=()=>crypto.randomUUID();
const title=r=>cleanClaim(r.name).slice(0,45)||industries[industryOf(r.a[1])].label+'访谈';
const duration=ms=>[Math.floor(ms/60000),Math.floor(ms%60000/1000)].map(v=>String(v).padStart(2,'0')).join(':');
const stages=['待确认','已约演示','同意试用','待审批','待核凭证','已签订单','已暂缓'];
const recap=r=>won(r.follow)?'已签订单':r.follow.stage==='已签订单'?'待核凭证':r.follow.stage||'待确认';
const age=r=>duration(Math.max(0,(r.finished||Date.now())-r.start));
const labels=['来电身份','行业','经营目标','当前用法','老板支持','业务断点','资料授权','决策人','试点预算','争取订单'];
let db,rec=null,notice,edit=-1,localCoach=false,showRaw=false,writing=Promise.resolve(),lastSave=true,reading=false;
function say(t){clearTimeout(notice);$('#status').textContent=t;notice=setTimeout(()=>$('#status').textContent='',4600)}
function storage(t,error=false){$('#saveState').textContent=t;$('#saveState').classList.toggle('danger',error);if(error)say(t)}
function openDb(){return new Promise((ok,no)=>{
 const req=indexedDB.open('SAIG-31-Sales-v2',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('calls',{keyPath:'id'});
 req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);
})}
function read(key){return new Promise((ok,no)=>{
 if(!db)return ok(key?undefined:[]);
 const os=db.transaction('calls').objectStore('calls');
 const op=key?os.get(key):os.getAll();op.onsuccess=()=>ok(op.result);op.onerror=()=>no(op.error);
})}
function storeCall(){
 if(!rec)return writing;
 const current=rec;
 current.updated=Date.now();lastSave=false;storage('正在保存…');
 writing=writing.catch(()=>{}).then(()=>new Promise((ok,no)=>{
  if(!db)return no(Error('存储不可用，请先备份'));
  const tx=db.transaction('calls','readwrite'),os=tx.objectStore('calls'),check=os.get(current.id);
  let conflict=false;
  check.onsuccess=()=>{
    if((check.result?.rev||0)!==current.rev){conflict=true;tx.abort();return}
    os.put({...current,rev:current.rev+1});
  };
  tx.oncomplete=()=>{current.rev++;try{localStorage.setItem('last31',current.id)}catch{}ok(true)};
  tx.onabort=()=>no(Error(conflict?'另一页已更新。请先备份，再刷新。':'未保存，请备份并检查浏览器可用空间'));
 })).then(()=>{lastSave=true;storage('已保存到此浏览器 · '+new Date().toLocaleTimeString('zh-CN'));return true},
 e=>{lastSave=false;storage(e.message,true);return false});
 return writing;
}
async function leave(){await writing;return !reading&&(lastSave||confirm('有未保存的修改，建议先备份。仍要切换吗？'))}
function empty(){return {id:id(),start:Date.now(),updated:Date.now(),rev:0,version:1,finished:null,name:'',draft:'',a:[],q:[],files:[],follow:{},done:false,example:false,source:''}}
function modal(t,inner){$('#drawerTitle').textContent=t;$('#drawerBody').innerHTML=inner;if(!$('#drawer').open)$('#drawer').showModal();$('#drawer').scrollTop=0}
function switchTheme(dark){document.documentElement.dataset.mode=dark?'dark':'light';$('#theme').textContent=dark?'浅色':'深色';try{localStorage.setItem('theme31',dark?'dark':'light')}catch{}}
const art=[
 '<path d="M4 29h26M7 29V14h20v15M4 14l4-9h18l4 9c0 4-6 4-6 0 0 4-7 4-7 0 0 4-7 4-7 0 0 4-6 4-6 0Zm10 15v-8h6v8M10 14l2-9M17 14V5m7 9-2-9"/>',
 '<rect x="4" y="6" width="26" height="22" rx="3"/><path d="M4 12h26M9 9h1m3 0h1m0 7-4 4 4 4m6-8 4 4-4 4m-2-8-2 8"/>',
 '<path d="M17 3v7m-5 2V9h10v3c0 4 6 4 7 11H5c1-7 7-7 7-11Zm1 11a4 4 0 0 0 8 0M6 28l-2 2m24-2 2 2m-13-1v3"/>'
];
async function home(){
 if(!await leave())return;
 rec=null;edit=-1;
 const list=(await read()).sort((a,b)=>b.updated-a.updated);
 const prev=list[0];
 $('#view').innerHTML=(prev?'<div class="between resume"><span>最近一次　<b>'+h(title(prev))+'</b> · '+prev.a.length+' 问 · '+h(recap(prev))+'</span>'+btn('load','继续查看 →','ghost',prev.id)+'</div>':'')+
 '<div class="hero"><div><div class="eyebrow">专家销售工作台　 /　 来电诊断</div><h1>一通电话，谈清<br>第一项 AI 试点</h1><p>从来电人的经营难题出发，给他看一份同业样张，谈清试点范围、费用和签单条件。</p><div class="row">'+btn('new','开始接听　→','cta')+'<small>最多 10 问　·　20 分钟</small></div></div>'+
 '<ul class="track">'+[
 ['00:00','识别来电人','按职责选择开场，核实经营目标'],['03:00','听最近一笔业务','确认目前的用法、老板支持和授权'],['09:00','拿出同行样张','对照三种做法，先挑一项试用'],['17:00','争取试点订单','确认预算和决定，保留下一步凭据']].map(row=>'<li><time>'+row[0]+'</time><div><b>'+row[1]+'</b><small>'+row[2]+'</small></div></li>').join('')+'</ul></div>'+
 '<div class="heading between"><h2>用一通模拟来电练习</h2><small>三家企业均为虚构 · 可改答、看提案、下载 PDF</small></div><div class="grid">'+samples.map((s,i)=>'<button class="example" data-act="sample" data-i="'+i+'"><span class="row"><span class="pic pic'+i+'"><svg width="35" height="35" viewBox="0 0 34 34" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round" stroke-linecap="round">'+art[i]+'</svg></span><strong>'+s.short+'</strong></span><span class="sub">'+s.desc+'</span><span class="arrow">打开演练提案 <span>↗</span></span></button>').join('')+'</div>'+
 '<div class="intro between"><small>资料与问答留在本浏览器。清理站点数据前请备份。这里只辅助销售，不录音、不发消息、不代签。</small>'+btn('import','导入本机备份','ghost')+'</div>';
 window.scrollTo(0,0);
}
async function historyView(){
 await writing;
 const list=(await read()).sort((a,b)=>b.updated-a.updated);
 const real=list.filter(s=>!s.example);
 modal('访谈档案','<p class="small">本机非演练 '+real.length+' 份 · 人工核验签单 '+real.filter(x=>won(x.follow)).length+' 份。预约和同意试用不计为订单。</p>'+btn('import','导入完整备份','ghost')+
 (list.length?list.map(r=>'<div class="between entry"><div><b>'+h(title(r))+'</b> '+(r.example?'<span class="tag">虚构演练</span>':'')+'<br><small>'+new Date(r.updated).toLocaleString('zh-CN')+' · '+r.a.length+' 问 · '+(r.done?'提案 v'+r.version:'访谈中')+' · '+h(recap(r))+'</small></div>'+btn('load','打开','',r.id)+'</div>').join(''):'<p>暂时没有访谈记录</p>'))
}
async function start(i){
 if(!await leave())return;
 rec=empty();edit=-1;showRaw=false;
 if(i!==undefined){
  const s=samples[i];rec.example=true;rec.name=s.short;rec.a=s.a.slice();
  rec.q=rec.a.map((_,n)=>question(rec.a,n).q);rec.done=true;rec.finished=rec.start;
 }
 await storeCall();paint(true)
}
function tick(){
 if(!rec||!$('#clock'))return;
 $('#clock').textContent=rec.example?'模拟样例':age(rec)+' / 20:00';
 $('#clock').classList.toggle('late',!rec.example&&((rec.finished||Date.now())-rec.start)>1200000)
}
setInterval(tick,1000);
function archive(){
 return '<details id="inputs"><summary>回看原始问答 · '+rec.a.length+' 条（仅自己）</summary><div>'+
 '<div class="small">客户版不含这份原始记录。改答会保留已生成的上一版。</div>'+
 rec.a.map((v,i)=>'<div class="qa"><div><small>'+(i+1)+'　'+h(rec.q[i])+'</small><p>'+h(showRaw?v:cleanClaim(v))+'</p></div>'+btn('edit','改答','ghost',i)+'</div>').join('')+
 btn('raw',showRaw?'隐藏原始措辞':'私下查看未过滤原答','ghost')+'</div></details>';
}
function fileBox(){
 return '<div class="panel"><div class="between"><b>本机材料 · '+rec.files.length+'</b>'+btn('add','＋ Word / PDF','ghost')+'</div><small>可多选，每份不超过 25 MB，共 50 MB。只按已确认的回答诊断。</small>'+
 rec.files.map((f,i)=>'<div class="between doc"><span class="small">'+h(cleanClaim(f.name))+'<br>'+fmtSize(f.size)+'</span>'+ (f.type==='doc'?'':btn('peek',f.type==='docx'?'摘录':'查看','ghost',i))+btn('file','下载','ghost',i)+'</div>').join('')+
 (rec.source?'<p class="small">摘录记录　'+h(cleanClaim(rec.source))+'</p>':'')+'</div>';
}
function topBar(){
 return '<div class="between bar"><div class="row">'+btn('home','‹ 工作台','ghost')+'<strong>'+h(rec.name?title(rec):'新来电')+'</strong><span class="tag">'+(rec.example?'虚构样例':rec.done?'提案 v'+rec.version:'访谈中')+'</span></div>'+
 '<div class="cluster"><span class="clock" id="clock"></span>'+btn('backup','备份本次')+(rec.done?btn('pdf','下载客户 PDF','primary'):'')+'</div></div>';
}
function coach(a){
 const d=propose(a);
 return '<aside class="coach"><span class="tag">仅销售可见　/　'+d.role+'</span><h3>'+d.s[3]+'</h3><p>'+d.s[1]+'</p><p class="line"><b class="lime">可以这样说</b><br>'+(a.length===10?d.closeLine:d.s[2])+'</p>'+
 (a.length>1?'<p class="line"><b class="lime">'+d.x.label+' · 虚构看样</b><br>'+d.x.scenario+'</p><p>'+d.handoff+'</p>':'')+
 (a.length>=6?'<p class="line">优先谈 '+d.first.name+'<br>'+d.first.price+' · '+d.first.days.join('–')+' 个工作日</p><small>'+d.gate+'</small>':'')+'</aside>';
}
function interview(){
 const n=edit>=0?edit:rec.a.length,q=question(rec.a,n);
 return '<div class="split"><div class="stack"><div class="panel"><div class="between"><span class="eyebrow">'+(edit>=0?'修改原答':'第 '+(n+1)+' 问 / 10')+'　'+q.title+'</span><small>已回答 '+rec.a.length+' 问</small></div><div class="meter">'+labels.map((_,i)=>'<i class="'+(i===n?'here':i<rec.a.length?'hit':'')+'"></i>').join('')+'</div><h2 id="query">'+h(edit>=0?rec.q[n]:q.q)+'</h2><div class="chips cluster">'+q.options.map((s,i)=>btn('option',s,'',i)).join('')+'</div><textarea id="reply" maxlength="1600" aria-label="来电人回答" placeholder="选上面的常用回答，或记下对方的原话。回车确认。">'+h(edit>=0?rec.a[n]:rec.draft)+'</textarea><p class="small mt">'+q.tip+'</p><div class="between mt">'+
 (edit>=0?btn('cancel','取消修改'):btn('skip','暂不清楚','ghost'))+btn('send',edit>=0?'保存改答':n===9?'生成客户提案 →':'确认，下一问 →','primary')+'</div></div>'+
 (edit<0&&rec.a.length>=3?'<div class="between"><small>客户提前结束？未答内容将标为待核。</small>'+btn('finish','按现有回答出报告')+'</div>':'')+
 archive()+'</div><div class="stack">'+coach(rec.a)+fileBox()+
 '<label>本机档案名 / 可用企业代号<input data-key="name" maxlength="38" placeholder="不填则按行业保存" value="'+h(rec.name)+'"></label><small>原件和原始回答只存在本机。未获许可时请使用虚构样本。</small></div></div>'
}
function proposal(){
 const d=propose(rec.a),f=rec.follow;
 const field=(k,label,placeholder,type='text')=>'<label>'+label+'<input type="'+type+'" maxlength="180" data-follow="'+k+'" value="'+h(f[k])+'" placeholder="'+h(placeholder)+'"></label>';
 const story=d.x.scenario+d.x.demo;
 return '<div class="split"><div class="stack"><article class="panel"><span class="eyebrow">客户提案　/　'+d.x.label+'　·　'+d.role+'　·　'+rec.a.length+' 问</span>'+
 '<h2 class="mt">建议先试'+d.first.name+'</h2><p>'+h(d.reason)+'</p><div class="box mt"><div class="between"><strong>单项试点估算</strong><span class="price">'+d.first.price+'</span></div>'+d.first.days.join('–')+' 个工作日　·　'+h(d.gate)+'</div>'+
 '<p class="mt"><b>首项交付　</b>'+h(d.scope)+'。</p><h3 class="mt2">现状与依据</h3>'+[1,2,3,4,5].map(i=>'<p class="line"><span class="eyebrow">第 '+(i+1)+' 问　'+labels[i]+'　</span>'+h(d.evidence[i]||'待核实')+'</p>').join('')+
 '<p class="mt"><b>建议观察　</b>'+d.x.metric+'。同类样本做前后对照，保留失败记录。</p><p class="mt"><b>'+d.s[3]+'　</b>'+d.s[4]+'</p></article>'+
 '<div class="box"><span class="eyebrow">同业看样　/　虚构示范，非真实客户业绩</span><h3>'+d.x.sheet+'</h3><p>'+story+'</p><p class="line"><b>'+d.handoff+'</b></p></div>'+
 '<div class="panel"><span class="eyebrow">公开实践　/　'+h(d.reference[0])+'</span><p class="mt">'+h(d.reference[1])+'</p><p class="small line">仅供方法对照，非我方客户案例。　<a target="_blank" rel="noreferrer noopener" href="'+h(d.reference[2])+'">查阅原文 ↗</a></p></div>'+
 '<div class="between"><h3>三个可选智能体</h3><small>按项试用，先选一项</small></div>'+
 d.items.map((x,i)=>'<article class="panel item"><div class="between"><h3>0'+(i+1)+'　'+x.name+'</h3>'+(i===d.pick?'<span class="tag">建议首项</span>':'')+'</div><p class="mt"><b>交给谁　</b>'+x.owner+'</p><p><b>用什么　</b>'+x.input+'</p><p><b>怎么做　</b>'+x.action+'</p><p><b>怎样验　</b>'+x.test+'</p><div class="between line"><b class="price">'+x.price+'</b><span>'+x.days.join('–')+' 个工作日</span></div><small>'+x.task+' 人天</small></article>').join('')+
 '<div class="panel"><h3>先用一版，再按实际反馈改</h3><p class="mt">先拿通用样张给老板亲手改一条标准。获准后由现场实施工程师（FDE）根据第一次使用记录调整，再换一名同事复验。未获相关各方明确同意，不录音、不复用转写。签约、报价和对外联系均由人确认。</p>'+
 '<p class="small">武汉试点预算按一名 FDE 全时投入，资料齐备后，人天 × 3,000 元。含税预算假设，低端按单一模板，上限含例外复测。参考典铭云赛 2026-11-28 标准实施费率 3,000–5,000 元/天的低端，非武汉成交均价。模型增量、差旅、接口与维护另核。</p><small>www.ding.cn/center/791351.html</small><p class="line"><b>下一步　</b>'+d.next+'</p>'+btn('pdf','下载客户版 PDF','primary mt')+'</div>'+archive()+'</div>'+
 '<div class="stack">'+coach(rec.a)+
 '<div class="panel stack"><div class="between"><b>销售跟进</b><span class="tag warn">不进入客户提案</span></div>'+
 '<div class="box"><b>'+(d.noGo?'客户暂缓':d.ready?'可以争取首单':'下一步先确认')+'</b><p class="mt" id="conclusion">'+h(d.closeLine)+'</p></div>'+
 (localCoach?'<div>'+btn('advise','请本机后台辅助判断')+'<p class="small">仅发送角色、行业、首项和决策条件枚举。后台调用赛事模型，不发原文或附件。</p><p id="advice" class="small" role="status">'+h(rec.advice||'')+'</p></div>':'')+
 '<label>本次结果<select data-follow="stage">'+stages.map(x=>'<option'+(x===f.stage?' selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
 field('proof','订单凭据摘要（仅本机）','仅记可核对的编号或别名')+
 '<label><input type="checkbox" data-follow="checked" '+(f.checked?'checked':'')+'>我已核验实际订单或合同</label>'+
 '<div class="box" id="wonStatus">'+h(recap(rec))+'</div>'+
 field('owner','下一步负责人','填写岗位即可')+field('time','再次联系时间','', 'datetime-local')+
 field('next','已约定的动作','如线下看样或三方评审')+
 '<label>异议与跟进备注<textarea maxlength="1500" data-follow="note" placeholder="仅销售自己可见">'+h(f.note)+'</textarea></label>'+
 '<small>只有人工核验且填入凭据的已签订单才计入成交。演练不计。没有自动发信、签约或日历操作。</small></div>'+
 '<div class="panel"><h3>常见异议怎么接</h3><details class="mt"><summary>我们已经在用聊天工具</summary><div>可以请您挑一件上次还要亲自盯的事。我们演示怎样让同事接手这条判断，第二次还找得到依据。</div></details><details class="mt"><summary>先给个总价</summary><div>先看一张同业样例，按一项真实流程定边界。三项独立估算，共用工作只计一次，先试后改。</div></details><details class="mt"><summary>能保证回本吗？</summary><div>我可以把投入、验收样本和前后记录方法写清楚。实际效果以您的试点数据为准。</div></details></div>'+fileBox()+
 '<div class="panel"><b>可转交的沟通草稿</b><p class="mt" id="draftMsg">'+(d.noGo?'按您的意愿暂缓，不再主动跟进。':'感谢您说明情况。建议从一个小试点开始。'+d.pilot+d.next+'试点范围与费用以双方书面确认为准。')+'</p>'+btn('copy','复制草稿','ghost')+'</div></div></div>'
}
function paint(scroll=false){
 $('#view').innerHTML=topBar()+(rec.done&&edit<0?proposal():interview());
 tick();updateStatus();if(scroll)window.scrollTo(0,0)
}
function updateStatus(){
 if(!$('#wonStatus'))return;
 $('#wonStatus').textContent=(rec.example?'演练 · ':'')+recap(rec)+(recap(rec)==='待核凭证'?'，尚未计入订单':'');
}
function finish(){
 rec.done=true;rec.finished=Date.now();rec.draft='';
 rec.follow.stage=propose(rec.a).noGo?'已暂缓':'待确认'
}
async function answer(v){
 v=v.trim();if(!v||v.length>1600){say('请填入回答，或选择暂不清楚。每问最多 1600 字。');return}
 if(edit>=0){
   const n=edit;
   if(rec.done){
    if(!await leave())return;
    rec={...rec,id:id(),rev:0,version:rec.version+1,follow:{},advice:'',updated:Date.now()};
    say('原提案已保留。新版本请重新确认跟进结果。');
   }
   rec.a[n]=v;edit=-1;
   if(rec.done){rec.finished=Date.now();if(propose(rec.a).noGo)rec.follow.stage='已暂缓'}
 }else{
   if(rec.done||rec.a.length>=10)return;
   rec.q.push(question(rec.a,rec.a.length).q);
   rec.a.push(v);rec.draft='';
   if(rec.a.length===10)finish();
 }
 storeCall();paint(true);
}
async function askCoach(){
 const d=propose(rec.a),idNow=rec.id,out=$('#advice');
 if(!localCoach||!out)return;
 out.textContent='正在请后台核对试点条件…';
 const payload={role:roles.indexOf(d.role),industry:d.industry,priority:d.pick,condition:d.noGo?'stop':d.blocked?'noData':d.low?'budget':d.ready?'authorized':'review'};
 try{
  const rsp=await fetch('./api/coach',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)});
  const o=await rsp.json();if(!rsp.ok)throw Error('unavailable');
  if(rec?.id!==idNow)return;
  rec.advice=o.source+' · '+o.hint;out.textContent=rec.advice;storeCall()
 }catch{out.textContent='辅助未返回，保留规则建议。请销售人工复核。'}
}
async function action(b){
 const act=b.dataset.act,i=Number(b.dataset.i);
 if(act==='theme')return switchTheme(document.documentElement.dataset.mode!=='dark');
 if(act==='home')return home();
 if(act==='new')return start();
 if(act==='sample')return start(i);
 if(act==='history')return historyView();
 if(act==='hide')return $('#drawer').close();
 if(act==='import')return $('#restore').click();
 if(act==='load'){
   if(!await leave())return;
   const saved=await read(b.dataset.i);if(!saved)return say('未找到这份记录');
   $('#drawer').close();rec=saved;edit=-1;showRaw=false;paint(true);storage('已从本机读回');return
 }
 if(!rec)return;
 if(act==='option'){
   const q=question(rec.a,edit>=0?edit:rec.a.length);
   $('#reply').value=q.options[i];$('#reply').dispatchEvent(new Event('input',{bubbles:true}));$('#reply').focus();return;
 }
 if(act==='send')return answer($('#reply').value);
 if(act==='skip')return answer('待确认');
 if(act==='finish'){finish();storeCall();paint(true);return}
 if(act==='raw'){showRaw=!showRaw;$('#inputs').outerHTML=archive();$('#inputs').open=true;return}
 if(act==='edit'){edit=i;paint(true);$('#reply').focus();return}
 if(act==='cancel'){edit=-1;paint(true);return}
 if(act==='add')return $('#upload').click();
 if(act==='file'){const f=rec.files[i];saveBlob(f.blob,f.name);return}
 if(act==='peek'){
   const f=rec.files[i];
   if(f.type==='pdf'){
     const url=URL.createObjectURL(f.blob);window.open(url,'_blank','noopener,noreferrer');setTimeout(()=>URL.revokeObjectURL(url),300000);return
   }
   const lines=await documentLines(f.blob);
   modal('Word 原文 · 仅本机','<small>核对后可摘入当前回答，上限 1600 字。内容不会自动进入提案。</small>'+lines.slice(0,300).map((s,n)=>'<div class="entry"><p>'+h(s)+'</p>'+(!rec.done||edit>=0?btn('excerpt','摘录第 '+(n+1)+' 段','ghost',n):'')+'</div>').join('')+(lines.length>300?'仅预览前 300 段，请下载查看全部。':''));
   $('#drawer').dataset.file=i;return
 }
 if(act==='excerpt'){
   const v=$('#reply');v.value=(v.value+' '+b.parentElement.querySelector('p').textContent).trim().slice(0,1600);
   rec.source=rec.files[Number($('#drawer').dataset.file)].name+' · 第 '+(i+1)+' 段';v.dispatchEvent(new Event('input',{bubbles:true}));$('#drawer').close();v.focus();return
 }
 if(act==='backup'){
   if(!confirm('完整备份含未加密的原件、原答与内部记录。仅保存在自己的安全位置。继续吗？'))return;
   await writing;return exportPack(rec);
 }
 if(act==='pdf'){
   const snapshot=rec,d=propose(snapshot.a);
   const bytes=await makePdf(d,(snapshot.example?'虚构样例':'访谈提案')+'    ·    '+snapshot.a.length+' 问    ·    v'+snapshot.version,title(snapshot));
   saveBlob(new Blob([bytes],{type:'application/pdf'}),title(snapshot)+'_试点提案_v'+snapshot.version+'.pdf');say('已生成三页客户提案，请打开核对');return
 }
 if(act==='copy'){await navigator.clipboard.writeText($('#draftMsg').textContent);say('已复制，请复核后自行使用');return}
 if(act==='advise')return askCoach();
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-act]');if(!b||b.disabled)return;
 if(reading&&b.dataset.act!=='theme')return say('正在校验原件，请稍等');
 b.disabled=true;
 try{await action(b)}catch(err){say('操作未完成。'+err.message)}finally{b.disabled=false}
});
document.addEventListener('keydown',e=>{
 if(e.target.id==='reply'&&e.key==='Enter'&&!e.isComposing&&!e.shiftKey){
   e.preventDefault();if(!e.repeat)document.querySelector('[data-act="send"]').click()
 }
});
document.addEventListener('input',e=>{
 if(!rec)return;
 const t=e.target;
 if(t.dataset.key==='name')rec.name=t.value;
 else if(t.id==='reply'&&edit<0)rec.draft=t.value;
 else if(t.dataset.follow){
   const key=t.dataset.follow;
   rec.follow[key]=t.type==='checkbox'?t.checked:t.value;
   if(key==='proof'&&rec.follow.checked){rec.follow.checked=false;$('[data-follow="checked"]').checked=false}
   updateStatus()
 }else return;
 storeCall()
});
$('#upload').onchange=async e=>{
 const arr=[...e.target.files];e.target.value='';if(!rec||!arr.length)return;
 try{
   reading=true;
   const files=rec.files.slice();
   if(files.length+arr.length>20)throw Error('最多 20 份原件');
   if([...arr,...files].reduce((s,x)=>s+x.size,0)>maxCase)throw Error('附件合计不得超过 50 MB');
   for(const f of arr){
    const x=await prepare(f);
    if(files.some(o=>o.sha===x.sha))throw Error('资料重复，请勿重复选择');
    files.push(x);
   }
   rec.files=files;
   if(await storeCall())say('已保存 '+arr.length+' 份原件到本机');
   const oldDraft=$('#reply')?.value;paint();
   if(oldDraft&&$('#reply'))$('#reply').value=oldDraft
 }catch(err){say('未导入。'+err.message)}finally{reading=false}
};
$('#restore').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||!await leave())return;
 $('#drawer').close();reading=true;
 try{
  const item=await unpack(f);
  rec={...empty(),...item};edit=-1;showRaw=false;
  if(await storeCall())say('已核对原件，另存为新档案。订单凭据需重新核实。');
  paint(true);
 }catch{say('导入失败。请使用本版的完整备份，旧档在原版打开。')}finally{reading=false}
};
window.addEventListener('beforeunload',e=>{if(!lastSave||reading){e.preventDefault();e.returnValue=true}});
(async()=>{
 let theme;try{theme=localStorage.getItem('theme31')}catch{}
 switchTheme(theme?theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches);
 try{db=await openDb();storage('本机档案已就绪 · IndexedDB')}catch{storage('本机保存不可用，请导出备份',true)}
 await home();
 if(location.hostname==='127.0.0.1'||location.hostname==='localhost'){
  try{
    const rsp=await fetch('./api/health',{signal:AbortSignal.timeout(2200)});
    if(rsp.ok&&(await rsp.json()).app==='saig31'){localCoach=true;$('#mode').textContent='本机后台已连接'}
  }catch{$('#mode').textContent='静态规则 · 无后台'}
 }
})().catch(e=>storage('载入失败。请检查浏览器存储权限。',true));
