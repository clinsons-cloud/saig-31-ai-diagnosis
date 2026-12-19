'use strict';
const $=s=>document.querySelector(s);
const h=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const btn=(act,label,cls='',i='')=>'<button type="button" data-act="'+act+'" class="'+cls+'" data-i="'+i+'">'+label+'</button>';
const id=()=>crypto.randomUUID();
const title=r=>cleanClaim(r.name).slice(0,45)||industries[industryOf(r.a[1])].label+'访谈';
const duration=ms=>[Math.floor(ms/60000),Math.floor(ms%60000/1000)].map(v=>String(v).padStart(2,'0')).join(':');
const recap=r=>{
 if(r.flow!==3)return '原问答及资料';
 const p=permission(r.a);
 return r.a.length<8?'了解情况中':p.contactStatus+' · '+p.followStatus;
};
const age=r=>duration(Math.max(0,(r.finished||Date.now())-r.start));
const labels=['来电缘由','企业业务','来电人','最近的事','现有做法','想改善的事','核对理解','送份报告','接收方式','结束通话'];
let sending=false,saveSeq=0;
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
function storeCall(previous=null){
 if(!rec)return writing;
 const current=rec,seq=++saveSeq;
 current.updated=Date.now();lastSave=false;storage('正在保存…');
 writing=writing.catch(()=>{}).then(()=>new Promise((ok,no)=>{
  if(!db)return no(Error('存储不可用，请先备份'));
  const tx=db.transaction('calls','readwrite'),os=tx.objectStore('calls'),base=previous||current,check=os.get(base.id);
  let conflict=false;
  check.onsuccess=()=>{
    if((check.result?.rev||0)!==base.rev){conflict=true;tx.abort();return}
    // 旧版退出编辑与新版入档必须同时成功。中途关闭时旧草稿仍可恢复。
    if(previous){
      os.put({...previous,rev:previous.rev+1});
      os.add({...current,rev:1});
    }else os.put({...current,rev:current.rev+1});
  };
  tx.oncomplete=()=>{
    current.rev++;
    if(current===rec&&seq===saveSeq)markActive(current.flow===3?current:null);
    ok(true);
  };
  tx.onabort=()=>no(Error(conflict?'另一页已更新。请先备份，再刷新。':'未保存，请备份并检查浏览器可用空间'));
 })).then(()=>{if(seq!==saveSeq)return true;lastSave=true;storage('已保存到此浏览器 · '+new Date().toLocaleTimeString('zh-CN'));return true},
 e=>{if(seq===saveSeq){lastSave=false;storage(e.message,true)}return false});
 return writing;
}
async function leave(){await writing;return !reading&&!sending&&(lastSave||confirm('有未保存的修改，建议先备份。仍要切换吗？'))}
function empty(){return {id:id(),flow:3,cursor:0,drafts:{},editing:null,start:Date.now(),updated:Date.now(),rev:0,version:1,finished:null,name:'',draft:'',a:[],q:[],files:[],follow:{},done:false,example:false,source:''}}
function modal(t,inner){$('#drawerTitle').textContent=t;$('#drawerBody').innerHTML=inner;if(!$('#drawer').open)$('#drawer').showModal();$('#drawer').scrollTop=0}
const art=[
 '<path d="M4 29h26M7 29V14h20v15M4 14l4-9h18l4 9c0 4-6 4-6 0 0 4-7 4-7 0 0 4-7 4-7 0 0 4-6 4-6 0Zm10 15v-8h6v8M10 14l2-9M17 14V5m7 9-2-9"/>',
 '<rect x="4" y="6" width="26" height="22" rx="3"/><path d="M4 12h26M9 9h1m3 0h1m0 7-4 4 4 4m6-8 4 4-4 4m-2-8-2 8"/>',
 '<path d="M17 3v7m-5 2V9h10v3c0 4 6 4 7 11H5c1-7 7-7 7-11Zm1 11a4 4 0 0 0 8 0M6 28l-2 2m24-2 2 2m-13-1v3"/>'
];

const practiceNotes=[
 '我自己用 ChatGPT，也让员工学了。为什么续约的事还得我盯？',
 '我们有程序员，老板让我做 AI，但业务部门不肯接手。',
 '老导购会约量房，新人只带回来一张照片。下一步怎么办？'
];


function stepOf(r){
 return Number.isInteger(r.cursor)&&r.cursor>=0&&r.cursor<=r.a.length&&r.cursor<10?r.cursor:Math.min(9,r.a.length);
}
function currentIndex(){return rec.done?edit:stepOf(rec)}
function draftAt(r,n){
 if(Object.hasOwn(r.drafts||{},n))return r.drafts[n];
 if(n===r.a.length&&r.draft)return r.draft;
 return r.a[n]||'';
}
function setDraft(value){
 const n=currentIndex();
 if(n<0)return;
 if(!rec.drafts)rec.drafts={};
 rec.drafts[n]=value;
 if(n===rec.a.length)rec.draft=value;
}
function markActive(r){
 try{
   if(r&&(!r.done||r.editing!=null))localStorage.setItem('openCall31',r.id);
   else localStorage.removeItem('openCall31');
 }catch{}
}
function pendingText(r){
 if(r.flow!==3)return '旧版档案';
 return r.done&&r.editing==null?'报告 v'+r.version:r.done?'改答第 '+(r.editing+1)+' 问':'第 '+(stepOf(r)+1)+' 问 / 10';
}
function openRecord(saved,restore=false){
 rec=saved;
 edit=rec.done&&Number.isInteger(rec.editing)&&rec.editing>=0&&rec.editing<rec.a.length?rec.editing:-1;
 showRaw=false;
 markActive(rec.flow===3?rec:null);paint(true);storage('已从本机恢复');
 if(restore)say('已恢复上次访谈 · '+pendingText(rec));
}
function progressId(r){return 'C'+r.id.split('-')[0].toUpperCase()}
async function home(){
 if(!await leave())return;
 rec=null;edit=-1;markActive(null);
 const list=(await read()).sort((a,b)=>b.updated-a.updated);
 const draft=list.find(r=>r.flow===3&&(!r.done||r.editing!=null));
 const prev=draft||list[0];
 const resume=prev?'<div class="between resume"><div class="row">'+icon('timer')+'<span><b>'+h(title(prev))+'</b>　'+(prev.example?'练习 · ':'')+pendingText(prev)+'</span></div>'+btn('load',(draft?'继续上次访谈':'查看最近档案')+icon('right',16),'ghost',prev.id)+'</div>':'';
 const steps=[['00','听来意','先听听他为什么来电'],['03','问细节','聊一件最近没办顺的事'],['09','给建议','讲一个具体做法，请他纠正'],['15','送报告','征得同意，加微信，问是否愿意再聊']];
 $('#view').innerHTML=resume+
 '<section class="hero"><div><div class="eyebrow row"><span class="readyDot"></span>坐席就绪</div>'+
 '<h1>企业首次来电咨询</h1><p>先听懂客户的难处，给出一条他能用的建议。<br>用一份有针对性的诊断报告，<strong>争取加微信、再聊一次。</strong></p>'+
 '<div class="row">'+btn('new',icon('phone',21)+'开始接听','cta')+'<small>最多 10 问　·　20 分钟内出报告</small></div></div>'+
 '<ol class="track">'+steps.map(([min,l,t])=>'<li><time>'+min+'′</time><b>'+l+'</b><small>'+t+'</small></li>').join('')+'</ol></section>'+
 '<div class="heading between"><h2>来电练习</h2><small>虚构企业 · 从第一问开始，每题可参考示例或自己回答</small></div><div class="grid">'+samples.map((s,i)=>
 '<button type="button" class="example" data-act="sample" data-i="'+i+'"><span class="row"><span class="pic pic'+i+'"><svg width="32" height="32" viewBox="0 0 34 34" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+art[i]+'</svg></span><span><strong>'+s.short+'</strong><small>'+s.desc.split(' · ')[0]+'</small></span></span><span class="sub">“'+practiceNotes[i]+'”</span><span class="arrow">开始练习 '+icon('right')+'</span></button>').join('')+'</div>'+
 '<div class="intro between"><small>访谈保存在此浏览器，换设备或清理前请备份。练习与正式来电分开标记。</small>'+btn('import','导入本机备份','ghost')+'</div>';
 window.scrollTo(0,0);
}
async function historyView(){
 await writing;
 const list=(await read()).sort((a,b)=>b.updated-a.updated);
 const real=list.filter(s=>!s.example);
 modal('访谈档案','<p class="small">正式访谈 '+real.length+' 份 · 练习 '+(list.length-real.length)+' 份。只保存在这个浏览器，含联系信息的备份请妥善保管。</p>'+btn('import','导入完整备份','ghost')+
 (list.length?list.map(r=>'<div class="between entry"><div><b>'+h(title(r))+'</b> '+(r.example?'<span class="tag">虚构练习</span>':'')+'<br><small>'+new Date(r.updated).toLocaleString('zh-CN')+' · '+pendingText(r)+' · '+h(recap(r))+'</small></div>'+btn('load',r.flow!==3?'查看旧档':!r.done||r.editing!=null?'继续访谈':'查看报告','',r.id)+'</div>').join(''):'<p>暂时没有访谈记录</p>'))
}
async function start(i){
 if(!await leave())return;
 rec=empty();edit=-1;showRaw=false;
 if(i!==undefined){
   rec.practice=i;rec.example=true;rec.name=samples[i].short;
 }
 markActive(rec);await storeCall();paint(true);
}
function tick(){
 if(!rec||!$('#clock'))return;
 $('#clock').textContent=age(rec)+' / 20:00';
 $('#clock').classList.toggle('late',((rec.finished||Date.now())-rec.start)>1200000)
}
setInterval(tick,1000);
function archive(){
 const answered=rec.a.filter(v=>v&&v!=='待确认').length;
 if(!rec.a.length)return '';
 return '<details id="inputs"><summary>回看原始问答 · '+answered+' 条已记录'+(answered<rec.a.length?'，'+(rec.a.length-answered)+' 条待确认':'')+'</summary><div>'+
 '<div class="small">仅坐席可见。已生成的报告改答后另存为新版。</div>'+
 rec.a.map((v,i)=>'<div class="qa"><div><small>'+(i+1)+'　'+h(rec.q[i])+'</small><p>'+h((showRaw?v:cleanClaim(v))||'待确认')+'</p></div>'+btn('edit',v?'改答':'补填','ghost',i)+'</div>').join('')+
 btn('raw',showRaw?'隐藏原始措辞':'私下查看未过滤原答','ghost')+'</div></details>';
}

function fileBox(){
 return '<div class="panel"><div class="between"><b>本机材料 · '+rec.files.length+'</b>'+(rec.flow===3?btn('add','＋ Word / PDF','ghost'):'')+'</div><small>可多选，每份不超过 25 MB，共 50 MB。只按已确认的回答诊断。</small>'+
 rec.files.map((f,i)=>'<div class="between doc"><span class="small">'+h(cleanClaim(f.name))+'<br>'+fmtSize(f.size)+'</span>'+ (f.type==='doc'?'':btn('peek',f.type==='docx'?'摘录':'查看','ghost',i))+btn('file','下载','ghost',i)+'</div>').join('')+
 (rec.source?'<p class="small">摘录记录　'+h(cleanClaim(rec.source))+'</p>':'')+'</div>';
}

function topBar(){
 const editing=rec.done&&edit>=0;
 const titleBox=rec.done?'<strong>'+h(title(rec))+'</strong>':'<input class="company" data-key="name" maxlength="38" aria-label="企业简称或代号，显示在报告中" title="企业简称会显示在客户报告中，请勿填写个人联系方式" placeholder="企业简称（会写入报告）" value="'+h(rec.name)+'">';
 const info=rec.example?'虚构练习':rec.done?'报告 v'+rec.version:'来电访谈';
 return '<div class="between bar"><div class="row">'+btn('home',icon('left',16)+'工作台','ghost')+
 '<span class="tag">'+info+'</span>'+titleBox+'</div>'+
 '<div class="cluster"><span class="row clockWrap">'+icon('timer')+'<span id="clock" class="clock"></span></span>'+
 btn('backup','备份本次')+(rec.done&&!editing?btn('gotoLink',icon('link')+'客户报告','primary'):'')+'</div></div>';
}
function coach(a){
 const d=propose(a),p=permission(a);
 const [label,line,words]=a.length<3?
  ['先听来意','先让客户把事情说完。听到行业或岗位，直接记下，不用照着问题再问一遍。','您慢慢说，最近哪件事让您最费心？']:
  a.length<7?['回应他的处境',d.s[1],d.s[2]]:
  p.stop?['尊重客户选择','不再索要联系方式，不换渠道继续问。把刚才提到的办法讲清楚即可。',p.closeLine]:
  a.length===7?['给一个收报告的理由','先说明报告会写进哪个场景，再问微信。可以由对方主动添加。','我会把刚才的情况和具体做法写进去，您拿回去就能对照着看。']:
  !p.receipt?['先把做法讲清楚','没有明确同意，就不追问微信号，也不安排回访。','刚才说的做法，您想听哪一处细节？']:
  ['核对接收方式','只按客户同意的方式联系。收报告和愿意再聊分开记录。',p.recorded?p.closeLine:'我跟您核对一下，免得报告发错了。'];
 return '<aside class="coach"><div class="between"><b class="lime">'+label+'</b><span class="tag">'+d.role+'</span></div>'+
 '<p class="mt">'+line+'</p><p class="line"><b class="lime">可以这样说</b><br>'+words+'</p>'+
 (a.length>=3&&a.length<8?'<p class="line"><b class="lime">'+d.x.label+' · 举个例子</b><br>'+d.handoff.replace(/^演练样张 · /,'')+'</p>':'')+'</aside>';
}
function practiceAt(n){
 const sample=rec.example&&samples[rec.practice];
 if(!sample)return '';
 const p=permission(rec.a.slice(0,n));
 if(n===7&&p.priorDecline)return '我想听一个具体例子。';
 if(n===8){
  if(!p.receipt||p.prefix)return '我想听听具体怎么做。';
  if(p.viaSelf)return '已加微信';
  if(p.mode==='邮箱')return 'demo-cio@example.invalid';
  if(p.mode==='短信')return '';
  if(rec.practice===1)return '练习微信 · 电商 E08';
 }
 if(n===9&&(!p.recorded||p.onlyReport))return '已经清楚了，谢谢。';
 return sample.a[n];
}
function questionRail(n){
 return '<div class="rail" aria-label="问题进度">'+labels.map((name,i)=>{
   const state=i===n?'here':i>=rec.a.length?'later':rec.a[i]&&rec.a[i]!=='待确认'?'hit':'pending';
   const badge=state==='hit'?icon('check',13):String(i+1).padStart(2,'0');
   const reached=!rec.done&&i<=rec.a.length&&i!==n;
   if(i===7&&rec.a.length>6)name=question(rec.a.slice(0,7),7).title;
   if(i===8&&rec.a.length>7)name=question(rec.a.slice(0,8),8).title;
   const inner='<span>'+badge+'</span>'+name;
   return reached?'<button type="button" class="'+state+'" data-act="jump" data-i="'+i+'">'+inner+'</button>':'<div class="'+state+'"'+(i===n?' aria-current="step"':'')+'>'+inner+'</div>';
 }).join('')+'</div>'
}
function interview(){
 const n=currentIndex(),q=question(rec.a.slice(0,n),n);
 const guide=practiceAt(n);
 const pickup=n===8&&q.title==='接收方式';
 const placeholder=pickup?'仅记对方同意的接收方式，核对后再继续':'记录对方回答，或点上方常用说法';
 const reference=guide?'<aside class="sampleLine"><div class="between"><b>模拟客户 · '+h(samples[rec.practice].short)+'</b></div><p>“'+h(guide)+'”</p>'+btn('reference','填入参考回答','ghost')+'</aside>':'';
 const controls=rec.done?btn('cancel','取消修改')+btn('send',(n===7||n===8?'保存并核对后续回答':'保存并生成新版')+icon('right',16),'primary'):
   (n?btn('prev',icon('left',16)+'上一问'):'<span class="small">可留空，稍后再补</span>')+
   '<div class="row">'+(n>0?'<small>可留空</small>':'')+btn('send',(n===9?'生成诊断报告':'下一问')+icon('right',17),'primary')+'</div>';
 return questionRail(n)+'<div class="split"><div class="stack"><section class="panel ask">'+
 '<div class="between"><span class="eyebrow">'+(rec.done?'修改原答 · ':'')+'第 '+(n+1)+' 问 / 10　'+q.title+'</span><small>仅坐席可见</small></div>'+
 '<h2 id="query">'+h(q.q)+'</h2><p class="hint">'+h(q.tip)+'</p>'+
 ((n===7||n===8)&&rec.a.length>n+1?'<small>修改接收选择后，请重新核对后续联系意愿</small>':'')+
 '<div class="chips cluster">'+q.options.map((s,i)=>btn('option',s,'',i)).join('')+'</div>'+
 '<div class="inputBox"><div class="between"><label for="reply">客户回答</label>'+
 btn('mic',icon('mic',16)+'语音输入 <kbd>Fn</kbd>','speech')+'</div>'+
 '<textarea id="reply" maxlength="1600" aria-label="来电人回答" aria-describedby="voiceTip" placeholder="'+placeholder+'" autocomplete="off">'+h(draftAt(rec,n))+'</textarea>'+
 '<div class="row tipline"><span id="voiceTip">打开手机免提，征得同意后用 Fn 启动 Typeless 听写</span><span id="limit"></span></div></div>'+
 '<div class="between actions">'+controls+'</div></section>'+
 (!rec.done&&n>=2?'<div class="between finishLine">'+(n<7?btn('offer','时间紧，转到送报告','ghost'):'<small>没答的项目会保留为空</small>')+btn('finish','按现有回答生成报告','ghost')+'</div>':'')+
 archive()+'</div><div class="stack">'+reference+coach(rec.a.slice(0,n))+fileBox()+'</div></div>'
}
function focusReply(){
 const el=$('#reply');if(!el)return;
 el.focus({preventScroll:true});
 el.setSelectionRange(el.value.length,el.value.length);
}
function refreshCount(){
 if($('#limit'))$('#limit').textContent=$('#reply').value.length+' / 1600';
}
function putText(value){
 const field=$('#reply');
 field.value=value;
 field.dispatchEvent(new Event('input',{bubbles:true}));
 focusReply();
}
function typeWithTypeless(){
 focusReply();
 $('#voiceTip').textContent='光标已就位。请用本机 Typeless 的 Fn 快捷键听写，等文字填入后再点下一问。';
 $('#voiceTip').setAttribute('role','status');
 $('#reply').scrollIntoView({block:'nearest'});
}

function linkPanel(){
 const p=permission(rec.a),share=rec.share;
 const open=share&&share.expires>Date.now();
 const issued=open?'<div class="cluster">'+
 '<a href="'+h(share.url)+'" target="_blank" class="button primary" rel="noopener noreferrer" data-act="customer">'+icon('link')+'打开客户页 ↗</a>'+
 btn('copy','复制客户链接')+btn('revoke','撤销','ghost danger')+'</div>'+
 '<input readonly aria-label="客户链接" id="reportLink" value="'+h(share.url)+'">'+
 '<small>有效至 '+new Date(share.expires).toLocaleString('zh-CN')+' · 撤销后无法再次下载</small>':
 (share?'<small>旧链接已失效</small>':'')+
 (p.stop?'<p>对方不希望接收报告，保留本机记录即可。</p>':
 btn('issue',icon('link')+'生成客户链接','primary')+'<small>7 天有效，可随时撤销。生成链接不会发送消息。</small>');
 return '<section id="linkPanel" class="panel stack"><div class="between"><b>客户下载页</b><span class="tag">'+progressId(rec)+'</span></div>'+
 '<p>生成链接会把客户版 PDF 保存到服务端。请先校对，持链接者可下载。</p>'+issued+'</section>';
}
function contactPanel(){
 const p=permission(rec.a),f=rec.follow;
 const delivery=p.recorded?'<div><small>接收方式 · 发送前请人工核对</small><div class="address">'+h(p.detail)+'</div></div>':
   '<p>'+(!p.receipt?'没有明确接收许可，不主动发送。':'接收方式尚未核实，暂不发送。')+'</p>';
 return '<section class="panel stack private"><div class="between"><b>本次联系</b><small>仅坐席可见</small></div>'+
 '<div class="cluster"><span class="tag">'+p.contactStatus+'</span><span class="tag">'+p.followStatus+'</span></div>'+
 delivery+'<div class="box"><b>收尾时可以这样说</b><p>'+h(p.closeLine)+'</p></div>'+
 (p.again?'<label>双方确认的时间（可空）<input type="datetime-local" data-follow="time" value="'+h(f.time)+'"></label>':'')+
 '<label>内部备注<textarea maxlength="1500" data-follow="note" placeholder="只记录对方确认过的事">'+h(f.note)+'</textarea></label>'+
 (localCoach?'<div>'+btn('advise','查看跟进提示','ghost')+'<small id="advice">'+h(rec.advice||'手动查询，只用四项分类，不上传原话或联系方式。')+'</small></div>':'')+'</section>';
}
const reportSections=['业务现状','关键细节','希望改善'];
function reportDraft(r){
 const d=propose(r.a);
 if(r.summary)d.summary=d.summary.map((v,i)=>r.summary[i]?.trim()||v);
 return d;
}
function reviewSummary(){
 const locked=rec.share?.expires>Date.now();
 const defaults=propose(rec.a).summary;
 const fields=reportSections.map((section,i)=>'<label>'+section+
  '<textarea data-summary="'+i+'" maxlength="100" placeholder="'+h(defaults[i])+'">'+h(rec.summary?.[i]??defaults[i])+'</textarea></label>').join('');
 return '<details class="summaryEdit"><summary>校对客户版文字</summary><div class="stack">'+
  (locked?'<small>客户链接已生成，撤销后可以修改本版内容。</small>':
    '<small>每段最多 100 字，留空沿用建议文字。只写可转发的事实，不写联系方式和收益承诺。</small>'+fields)+'</div></details>';
}
function summarySafe(r){
 const defaults=propose(r.a).summary;
 return !r.summary||r.summary.every((entry,i)=>{
  const v=entry.trim();
  if(!v||v===defaults[i])return true;
  const result=cleanClaim(v);
  return !/^(联系方式已省略|含敏感信息，未引用|经营预期需结合记录核实)$/.test(result)&&!/[0-9０-９]{5,}|[％%]|[Vv][信Xx]|加我|wxid|[¥￥]|回报|稳赚|保底|翻倍|增长|利润|收益/.test(v);
 });
}
function proposal(){
 const d=reportDraft(rec),story=d.x.scenario+d.x.demo;
 return '<div class="split"><div class="stack"><article class="panel">'+
 '<div class="between"><span class="eyebrow">诊断报告 · '+d.x.label+' / '+d.role+'</span><span class="tag">'+(rec.example?'虚构练习 · ':'')+'v'+rec.version+'</span></div>'+
 '<h2 class="mt">'+(!d.facts?'参考方向':d.correction?'待核对的方向':'可以先看')+' · '+d.first.name+'</h2><p>'+h(d.reason)+'</p>'+
 '<div class="facts">'+reportSections.map((name,i)=>'<div><b>'+name+'</b><span id="summaryText'+i+'">'+h(d.summary[i])+'</span></div>').join('')+'</div>'+reviewSummary()+
 '<p class="mt"><b>可以对照　</b>'+h(d.scope)+'。</p>'+
 '<p class="mt"><b>建议观察　</b>'+d.x.metric+'。同类样本做前后对照，保留失败记录。</p><p class="mt"><b>'+d.s[3]+'　</b>'+d.s[4]+'</p></article>'+
 '<div class="box"><span class="eyebrow">同业看样　/　虚构示范，非真实客户业绩</span><h3>'+d.x.sheet+'</h3><p>'+story+'</p><div class="facts">'+d.example.map(([label,v])=>'<div><b>'+label+'</b><span>'+v+'</span></div>').join('')+'</div></div>'+
 '<div class="panel"><span class="eyebrow">公开实践　/　'+h(d.reference[0])+'</span><p class="mt">'+h(d.reference[1])+'</p><p class="small line">仅供方法对照，非我方客户案例。　<a target="_blank" rel="noreferrer noopener" href="'+h(d.reference[2])+'">查阅原文 ↗</a></p></div>'+
 '<div class="between"><h3>三个可选智能体</h3><small>独立估算，供比较</small></div>'+
 d.items.map((x,i)=>'<article class="panel item"><div class="between"><h3>0'+(i+1)+'　'+x.name+'</h3>'+(i===d.pick?'<span class="tag">参考方向</span>':'')+'</div><p class="mt"><b>交给谁　</b>'+x.owner+'</p><p><b>用什么　</b>'+x.input+'</p><p><b>怎么做　</b>'+x.action+'</p><p><b>怎样验　</b>'+x.test+'</p><div class="between line"><b class="price">'+x.price+'</b><span>'+x.days.join('–')+' 个工作日</span></div><small>'+x.task+' 人天</small></article>').join('')+
 '<div class="panel"><h3>先用一版，再按实际反馈改</h3><p class="mt">先拿通用样张给老板亲手改一条标准。获准后由现场实施工程师（FDE）根据第一次使用记录调整，再换一名同事复验。未获相关各方明确同意，不录音、不复用转写。报价和对外联系均由人确认。</p>'+
 '<p class="small">武汉实施参考费用按一名 FDE 全时投入，资料齐备后，人天 × 3,000 元。含税预算假设，低端按单一模板，上限含例外复测。参考典铭云赛 2026-11-28 标准实施费率 3,000–5,000 元/天的低端，非武汉成交均价。模型增量、差旅、接口与维护另核。</p><small>www.ding.cn/center/791351.html</small><p class="line"><b>下一步　</b>'+d.next+'</p>'+'</div>'+archive()+'</div>'+
 '<div class="stack">'+linkPanel()+contactPanel()+fileBox()+'</div></div>';
}
function oldArchive(){
 return '<div class="bar between">'+btn('home',icon('left')+'工作台','ghost')+btn('backup','备份旧档')+'</div>'+
 '<div class="split"><div class="stack"><section class="panel"><h2>'+h(title(rec))+'</h2>'+
 '<p>旧版档案 · 保留原始记录。旧问题与新版不同，联系方式需要重新征得同意。</p>'+
 rec.a.map((v,i)=>'<div class="qa"><div><small>'+h(rec.q[i])+'</small><p>'+h(v||'待确认')+'</p></div></div>').join('')+
 (rec.draft?'<div class="box">未确认的内容 · '+h(rec.draft)+'</div>':'')+
 (rec.follow?.note?'<div class="line">内部备注 · '+h(rec.follow.note)+'</div>':'')+'</section></div>'+
 '<div class="stack">'+btn('renew','保留旧档，按新版继续','primary')+fileBox()+'</div></div>';
}
function paint(scroll=false){
 $('#view').innerHTML=rec.flow!==3?oldArchive():topBar()+(rec.done&&edit<0?proposal():interview());
 tick();if(scroll)window.scrollTo(0,0);
 refreshCount();focusReply();
}
function commitAt(n,value){
 const changed=rec.a[n]!==value;
 // 接收意愿或接收方式改变，旧的后续许可不能自动沿用。
 if(changed&&(n===7||n===8)){
   rec.a.length=n;rec.q.length=n;
   for(const k of Object.keys(rec.drafts))if(+k>n)delete rec.drafts[k];
   rec.draft='';
   rec.follow={};
 }
 rec.q[n]=question(rec.a.slice(0,n),n).q;
 rec.a[n]=value;
 delete rec.drafts[n];
 if(n===rec.a.length-1)rec.draft='';
}
function navigate(n){
 if(rec.done||n<0||n>Math.min(9,rec.a.length))return;
 const here=stepOf(rec);
 if(here<rec.a.length&&Object.hasOwn(rec.drafts,here))commitAt(here,rec.drafts[here].trim());
 rec.cursor=Math.min(n,rec.a.length);
 markActive(rec);storeCall();paint(true);
}
async function answer(action='send'){
 const n=currentIndex(),v=$('#reply').value.trim();
 if(n<0||n>9||v.length>1600)return say('每问最多 1600 字');
 let old=null;
 if(rec.done){
   if(!await leave())return;
   const changed=rec.a[n]!==v;
   rec.editing=null;delete rec.drafts[n];edit=-1;
   if(!changed){storeCall();paint(true);return}
   old=rec;
   rec={...rec,a:old.a.slice(),q:old.q.slice(),id:id(),rev:0,version:rec.version+1,follow:{},advice:'',drafts:{},done:false,finished:null};
   delete rec.share;
   if(n<7)delete rec.summary;
   if(n!==7&&n!==8)action='finish';
 }
 commitAt(n,v);
 if(action==='offer'){
   while(rec.a.length<7)commitAt(rec.a.length,draftAt(rec,rec.a.length).trim());
   rec.cursor=7;
 }else if(action==='finish'||n===9){
   rec.done=true;rec.finished=Date.now();rec.draft='';rec.cursor=n;
 }else rec.cursor=n+1;
 const save=storeCall(old);
 if(old&&await save)say(old.share?'已保留上版。旧链接可在上版档案中撤销。':'已保留上版，另存新版本。');
 paint(true);
}
async function askCoach(){
 const d=propose(rec.a),p=permission(rec.a),idNow=rec.id,out=$('#advice');
 if(!localCoach||!out)return;
 out.textContent='正在核对本次联系意愿…';
 const payload={role:roles.indexOf(d.role),industry:d.industry,priority:d.pick,condition:p.stop?'stop':!p.recorded?'listen':p.again?'follow':'report'};
 try{
   const rsp=await fetch('./api/coach',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});
   const o=await rsp.json();if(!rsp.ok)throw Error('unavailable');
   if(rec?.id!==idNow)return;
   rec.advice=o.source+' · '+o.hint;out.textContent=rec.advice;storeCall();
 }catch{out.textContent='辅助未返回，请依据本次实际答复复核。'}
}

async function reportRequest(path,body,headers){
 const r=await fetch('./api/reports'+path,{method:'POST',headers,body,signal:AbortSignal.timeout(18000)});
 if(!r.ok)throw Error('报告服务未完成操作，请检查服务后重试');
 return r.json();
}
async function revokeLink(share){
 await reportRequest('/revoke',JSON.stringify({url:share.url,manage:share.manage}),{'Content-Type':'application/json'});
}
async function changeLink(issue){
 if(!rec.done||sending||!await leave()||!lastSave)return;
 if(!issue&&!confirm('撤销后，原链接将不能再下载。已下载的文件不受影响。确定撤销？'))return;
 sending=true;
 try{
   if(issue){
     if(permission(rec.a).stop||rec.share?.expires>Date.now())return;
     if(!summarySafe(rec)){
       $('.summaryEdit').open=true;
       $('.summaryEdit').scrollIntoView({block:'center'});
       return say('请去掉联系信息、敏感数据或收益表述，再生成客户链接');
     }
     const when=new Date(rec.finished).toLocaleDateString('zh-CN');
     const bytes=await makePdf(reportDraft(rec),(rec.example?'虚构企业练习':'首次咨询')+'    ·    '+when+'    ·    v'+rec.version,title(rec));
     const share=await reportRequest('',bytes,{'Content-Type':'application/pdf','X-Client-Code':progressId(rec)});
     rec.share=share;
     if(!await storeCall()){
       await revokeLink(share);delete rec.share;
       throw Error('本机档案未保存，已撤销本次链接。请先备份。');
     }
     say('已生成客户链接，未发送消息');
   }else{
     await revokeLink(rec.share);
     delete rec.share;
     if(!await storeCall())say('链接已撤销。档案未能更新，请备份后刷新');
     else say('客户链接已撤销');
   }
   $('#linkPanel').outerHTML=linkPanel();
   $('.summaryEdit').outerHTML=reviewSummary();
 }finally{sending=false}
}
async function renew(){
 if(!await leave())return;
 const old=rec;
 rec=empty();rec.example=old.example;rec.name=old.name;rec.files=old.files;rec.source=old.source||'';
 const map=[2,1,0,5,3];
 for(const index of map){
  const v=old.a[index];
  commitAt(rec.a.length,v&&v!=='待确认'?v:'');
 }
 const missing=rec.a.findIndex(v=>!v);
 rec.cursor=missing>=0?missing:rec.a.length;
 edit=-1;showRaw=false;markActive(rec);await storeCall();paint(true);say('已另存一份。请核对带入的业务描述，联系方式需重新确认。');
}
async function action(b){
 const act=b.dataset.act,i=Number(b.dataset.i);
 if(act==='theme')return;
 if(act==='home')return home();
 if(act==='new')return start();
 if(act==='sample')return start(i);
 if(act==='history')return historyView();
 if(act==='hide')return $('#drawer').close();
 if(act==='import')return $('#restore').click();
 if(act==='load'){
   if(!await leave())return;
   const saved=await read(b.dataset.i);if(!saved)return say('未找到这份记录');
   $('#drawer').close();openRecord(saved);return;
 }
 if(!rec)return;
 if(act==='renew')return renew();
 if(act==='mic')return typeWithTypeless();
 if(act==='reference')return putText(practiceAt(currentIndex()));
 if(act==='option')return putText(question(rec.a.slice(0,currentIndex()),currentIndex()).options[i]);
 if(act==='send'||act==='finish'||act==='offer')return answer(act);
 if(act==='prev')return navigate(currentIndex()-1);
 if(act==='jump')return navigate(i);
 if(act==='raw'){showRaw=!showRaw;$('#inputs').outerHTML=archive();$('#inputs').open=true;return}
 if(act==='edit'){
   if(!rec.done)return navigate(i);
   rec.editing=edit=i;markActive(rec);storeCall();paint(true);return;
 }
 if(act==='cancel'){
   delete rec.drafts[edit];edit=-1;rec.editing=null;markActive(null);storeCall();paint(true);return
 }
 if(act==='issue'||act==='revoke')return changeLink(act==='issue');
 if(act==='copy'){
   try{await navigator.clipboard.writeText(rec.share.url);say('客户链接已复制')}
   catch{$('#reportLink').select();say('已选中链接，请按 ⌘C 复制')}
   return;
 }
 if(act==='gotoLink')return $('#linkPanel').scrollIntoView({block:'start'});
 if(act==='advise')return askCoach();
 if(act==='add')return $('#upload').click();
 if(act==='file'){const f=rec.files[i];saveBlob(f.blob,f.name);return}
 if(act==='peek'){
   const f=rec.files[i];
   if(f.type==='pdf'){
     const url=URL.createObjectURL(f.blob);window.open(url,'_blank','noopener,noreferrer');setTimeout(()=>URL.revokeObjectURL(url),300000);return
   }
   const lines=await documentLines(f.blob);
   modal('Word 原文 · 仅本机','<small>核对后可摘入当前回答，上限 1600 字。内容不会自动进入报告。</small>'+lines.slice(0,300).map((s,n)=>'<div class="entry"><p>'+h(s)+'</p>'+(rec.flow===3&&(!rec.done||edit>=0)?btn('excerpt','摘录第 '+(n+1)+' 段','ghost',n):'')+'</div>').join('')+(lines.length>300?'仅预览前 300 段，请下载查看全部。':''));
   $('#drawer').dataset.file=i;return
 }
 if(act==='excerpt'){
   const v=$('#reply');v.value=(v.value+' '+b.parentElement.querySelector('p').textContent).trim().slice(0,1600);
   rec.source=rec.files[Number($('#drawer').dataset.file)].name+' · 第 '+(i+1)+' 段';v.dispatchEvent(new Event('input',{bubbles:true}));$('#drawer').close();v.focus();return
 }
 if(act==='backup'){
   if(!confirm('完整备份含未加密的原件、原答与内部记录，不含客户链接。仅保存在自己的安全位置。继续吗？'))return;
   await writing;return exportPack(rec);
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-act]');if(!b||b.disabled||b.dataset.act==='theme')return;
 if(reading||sending)return say('正在处理文件或链接，请稍等');
 b.disabled=true;
 try{await action(b)}catch(err){say('操作未完成。'+err.message)}finally{b.disabled=false}
});
document.addEventListener('keydown',e=>{
 if(e.target.id==='reply'&&e.key==='Enter'&&!e.isComposing&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   e.preventDefault();if(!e.repeat)document.querySelector('[data-act=send]')?.click();
 }
});
document.addEventListener('input',e=>{
 if(!rec||rec.flow!==3)return;
 const t=e.target;
 if(t.dataset.key==='name')rec.name=t.value;
 else if(t.id==='reply'){setDraft(t.value);refreshCount()}
 else if(t.dataset.summary!==undefined){
   if(sending||rec.share?.expires>Date.now())return;
   const idx=Number(t.dataset.summary);
   if(!rec.summary)rec.summary=propose(rec.a).summary;
   rec.summary[idx]=t.value;
   $('#summaryText'+idx).textContent=reportDraft(rec).summary[idx];
 }else if(t.dataset.follow)rec.follow[t.dataset.follow]=t.value;
 else return;
 storeCall();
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
  rec={...empty(),...item};openRecord(rec);
  if(await storeCall())say('已核对原件，另存为新档案。客户链接不随备份恢复。');
 }catch(err){say('导入失败。'+err.message)}finally{reading=false}
};
window.addEventListener('beforeunload',e=>{if(!lastSave||reading||sending){e.preventDefault();e.returnValue=''}});
(async()=>{
 try{db=await openDb();storage('本机档案已就绪')}catch{storage('浏览器存储不可用，请导出备份',true)}
 let active;
 try{active=localStorage.getItem('openCall31')}catch{}
 const saved=active&&await read(active);
 if(saved&&saved.flow===3&&(!saved.done||saved.editing!=null))openRecord(saved,true);
 else await home();
 try{
  const rsp=await fetch('./api/health',{signal:AbortSignal.timeout(2500)});
  if(!rsp.ok||(await rsp.json()).app!=='saig31')throw Error();
  localCoach=true;$('#mode').textContent='坐席已连接 · 档案保存在当前浏览器';
 }catch{$('#mode').textContent='后台未连接 · 客户链接暂不可用'}
})().catch(()=>storage('载入失败。请检查浏览器存储权限。',true));
