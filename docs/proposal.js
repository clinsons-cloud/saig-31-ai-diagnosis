'use strict';
async function makePdf(d,kicker,companyName){
 await document.fonts.ready
 const W=820,H=1160,cv=document.createElement('canvas');cv.width=W*2;cv.height=H*2
 const ctx=cv.getContext('2d');ctx.scale(2,2)
 const deep='#103e39',ink='#173831',muted='#496661',teal='#006955',mint='#e4f4eb',white='#ffffff'
 const pages=[];let text='',y=0
 function rect(x,t,w,h,fill){ctx.fillStyle=fill;ctx.fillRect(x,t,w,h)}
 function font(size,b){ctx.font=(b?650:400)+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif'}
 function line(s,x,t,z=16,color=ink,b=false){
 font(z,b);ctx.fillStyle=color;ctx.fillText(s,x,t)
 const hex=Array.from(s).map(c=>(c.codePointAt(0)>65535?0xfffd:c.codePointAt(0)).toString(16).padStart(4,'0')).join('')
 text+='BT /F '+z+' Tf 3 Tr '+x+' '+(H-t)+' Td <'+hex+'> Tj ET\n'
 }
 function para(s,x,t,w,z=16,step=24,color=ink,b=false,lim=3){
 font(z,b);let buf='',n=1
 for(const ch of String(s)){
 if(ctx.measureText(buf+ch).width>w-10&&!/^[。，、；：！？）》”）]$/.test(ch)){
 if(n===lim){buf=buf.slice(0,-1)+'…';break}
 line(buf,x,t,z,color,b);buf='';t+=step;n++
 }buf+=ch
 }
 if(buf)line(buf,x,t,z,color,b)
 return t+step
 }
 function page(i,title){
 text='';rect(0,0,W,H,white);rect(0,0,W,126,deep)
 line('企业 AI 诊断官     /     '+companyName.slice(0,20),44,42,17,'#bbefd7',true)
 line('0'+i+'    /    03',685,42,15,'#bbefd7',true)
 line(title,44,95,31,white,true)
 line(kicker,44,155,15,muted);line('武汉实施参考   ·   2026.12',580,155,15,muted)
 rect(44,1095,732,1,'#b7ccc4');line('初步建议     /     具体做法请结合实际记录核对，不作收益承诺',44,1126,14,muted)
 line('SAIG    31',693,1126,14,teal,true)
 }
 function finish(){const jpg=atob(cv.toDataURL('image/jpeg',.94).split(',')[1]);pages.push({jpg,text})}
 const section=(n,label,body)=>{line(label,46,n,18,teal,true);para(body,46,n+30,717,17,27,ink,false,3)};
 page(1,'您关心的问题与我们的建议');
 rect(44,179,732,158,mint);
 line((d.correction?'待核对的方向':d.facts?'可以先看':'参考方向')+'   /   '+d.first.name,62,215,22,deep,true);

 para(d.reason,62,250,690,17,25,ink,false,2);
 line(d.x.label+'    ·    '+d.s[3]+'    /    详见第 3 页样张',62,313,16,teal,true);
 section(373,'目前的业务和做法',d.summary[0]);
 section(493,'这次值得关注的细节',d.summary[1]);
 section(613,'您希望解决的问题'+(d.correction?'  ·  需要进一步核对':''),d.summary[2]);
 section(733,'同行情境示例   ·   虚构材料',d.x.scenario+d.x.demo);
 section(853,'公开实践   /   '+d.reference[0]+'   ·   非我方客户案例',d.reference[1]);
 line(d.reference[2],46,949,14,teal);
 section(993,'建议先看这些经营记录',d.x.metric+'。试用前后按同类业务核对，不预设结果。');
 finish();
 page(2,'三项可独立选择的智能体建议');
 d.items.forEach((t,i)=>{
  const y=186+i*292;
  rect(44,y,732,51,i===d.pick?mint:'#f1f5f4');
  line('0'+(i+1)+'   '+t.name+(i===d.pick?'   ·  参考方向':''),58,y+33,19,deep,true);
  line(t.days.join('–')+' 个工作日    '+t.price,484,y+33,16,teal,true);
  para('资料  '+t.input+'    /    '+t.owner,48,y+81,718,16,23,muted,false,2);
  para('使用  '+t.action,48,y+136,718,16,24,ink,false,3);
  para('验收  '+t.test,48,y+216,718,16,24,ink,false,2);
  line('工作量    '+t.task+' 人天',48,y+270,15,teal);
 });
 finish();
 page(3,'怎么用起来，费用怎么算');
 section(207,'从通用样张开始',d.s[4]+' 先用通用模板核一件事，再按实际使用中的改动安排现场实施工程师（FDE）调整，换一个人复验。');
 line(d.x.sheet+'  ·  虚构样张',46,323,18,teal,true);
 d.example.forEach(([name,value],i)=>{
  const x=46+(i%2)*365,t=338+Math.floor(i/2)*45;
  rect(x,t,361,42,i%2?'#f1f5f4':mint);
  line(name,x+12,t+27,15,teal,true);line(value,x+100,t+27,15,ink);
 });
 section(471,'哪些地方需要人来核对','可以先用虚构记录。经许可才使用脱敏业务资料。录音前征得各方同意，报价和对外沟通均由人确认，有疑问的内容单独标注。');
 section(606,'费用参考   ·   武汉单项实施', '按一名 FDE 全时投入，资料与授权齐备后每人天按含税预算 3,000 元计算。每项独立估算，低端为单模板，上限含例外复测。审批等待另排。');
 section(746,'价格参照与不含项','典铭云赛《中小企业 FDE 服务商报价》2026-11-28，标准实施 3,000–5,000 元/天，取低端。非武汉成交均价。额外用量、差旅、集成和长期维护另估。');
 line('www.ding.cn/center/791351.html',46,857,14,teal);
 section(910,'想继续了解时，可以从这里开始',d.scope+'。'+d.next);
 finish()

 // 图层保留原样排版，Unicode 文字层供离线检索和复制
 let objects=['','<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 3 /Kids [6 0 R 9 0 R 12 0 R] >>',
 '<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [4 0 R] /ToUnicode 5 0 R >>',
 '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> >>']
 function stream(s,meta=''){return '<< '+meta+' /Length '+s.length+' >>\nstream\n'+s+'\nendstream'}
 objects.push(stream('/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n1 beginbfrange\n<0000> <FFFF> <0000>\nendbfrange\nendcmap\nCMapName currentdict /CMap defineresource pop\nend end'))
 pages.forEach(({jpg,text})=>{
 const n=objects.length
 objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.32 842] /Resources << /Font << /F 3 0 R >> /XObject << /Im '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>')
 objects.push(stream(jpg,'/Type /XObject /Subtype /Image /Width 1640 /Height 2320 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'))
 objects.push(stream('q 595.32 0 0 842 0 0 cm /Im Do Q\nq 0.726 0 0 0.725862 0 0 cm\n'+text+'Q'))
 })
 let file='%PDF-1.4\n',idx='0000000000 65535 f \n'
 for(let i=1;i<objects.length;i++){idx+=String(file.length).padStart(10,'0')+' 00000 n \n';file+=i+' 0 obj\n'+objects[i]+'\nendobj\n'}
 file+='xref\n0 '+objects.length+'\n'+idx+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+file.length+'\n%%EOF\n'
 const bytes=new Uint8Array(file.length);for(let i=0;i<file.length;i++)bytes[i]=file.charCodeAt(i)
 return bytes
}
